import { NextRequest, NextResponse } from "next/server";
import { buildRefinePrompt } from "@/lib/parse-response";
import { buildRefineNotesPrompt } from "@/lib/prompts";
import {
  editImage,
  generateDesignNotes,
} from "@/lib/openai-images";
import { formatOpenAIError } from "@/lib/openai-errors";
import type { RefineRequest, TextHistoryEntry } from "@/lib/types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  addProjectIteration,
  downloadDesignImage,
  getProjectById,
} from "@/lib/supabase/projects";

const MAX_BASE64_LENGTH = 15 * 1024 * 1024;

function stripBase64Prefix(data: string): string {
  const commaIndex = data.indexOf(",");
  if (data.startsWith("data:") && commaIndex !== -1) {
    return data.slice(commaIndex + 1);
  }
  return data;
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        {
          error:
            "OPENAI_API_KEY is not configured. Add it to .env.local from platform.openai.com/api-keys",
        },
        { status: 500 }
      );
    }

    const body = (await request.json()) as RefineRequest;

    if (!body.followUp?.trim()) {
      return NextResponse.json(
        { error: "Follow-up message is required" },
        { status: 400 }
      );
    }

    const textHistory = body.textHistory ?? [];
    let imageBase64: string;
    let mimeType: string;

    if (body.currentImageBase64) {
      imageBase64 = stripBase64Prefix(body.currentImageBase64);
      if (imageBase64.length > MAX_BASE64_LENGTH) {
        return NextResponse.json({ error: "Image is too large." }, { status: 400 });
      }
      mimeType = body.mimeType ?? "image/png";
    } else if (body.projectId && body.iterationId && isSupabaseConfigured()) {
      const project = await getProjectById(body.projectId);
      if (!project) {
        return NextResponse.json({ error: "Project not found" }, { status: 404 });
      }
      const iteration = project.iterations.find((i) => i.id === body.iterationId);
      if (!iteration) {
        return NextResponse.json({ error: "Iteration not found" }, { status: 404 });
      }

      const supabase = getSupabaseAdmin();
      const { data: row } = await supabase
        .from("iterations")
        .select("storage_path, mime_type")
        .eq("id", body.iterationId)
        .single();

      if (!row?.storage_path) {
        return NextResponse.json({ error: "Image not found" }, { status: 404 });
      }

      const downloaded = await downloadDesignImage(row.storage_path as string);
      imageBase64 = downloaded.base64;
      mimeType = downloaded.mimeType;
    } else {
      return NextResponse.json(
        { error: "Provide projectId + iterationId or currentImageBase64." },
        { status: 400 }
      );
    }

    const followUp = body.followUp.trim();
    const sourceImageBase64 = imageBase64;

    async function runRefine(retry: boolean) {
      return editImage({
        prompt: buildRefinePrompt(followUp, textHistory, retry),
        images: [
          {
            base64: sourceImageBase64,
            mimeType,
            label: "current_design",
          },
        ],
      });
    }

    let result = await runRefine(false);

    if (result.imageBase64 === sourceImageBase64) {
      console.warn("Refine returned unchanged image, retrying with stronger prompt");
      result = await runRefine(true);
    }

    const assistantMessage =
      result.imageBase64 === sourceImageBase64
        ? "The model did not apply visible changes. Try a more specific instruction (e.g. \"paint the door navy blue\" or \"add a stainless steel gas stove on the left counter\")."
        : await generateDesignNotes({
            prompt: buildRefineNotesPrompt(followUp),
            imageBase64: result.imageBase64,
            mimeType: result.mimeType,
          });

    const updatedHistory: TextHistoryEntry[] = [
      ...textHistory,
      { role: "user", text: followUp },
      { role: "model", text: assistantMessage },
    ];

    const baseResponse = {
      imageBase64: result.imageBase64,
      mimeType: result.mimeType,
      assistantMessage,
      textHistory: updatedHistory,
    };

    if (body.projectId && isSupabaseConfigured()) {
      try {
        const saved = await addProjectIteration({
          projectId: body.projectId,
          label: "Refined design",
          designNotes: assistantMessage,
          textHistory: updatedHistory,
          imageBase64: result.imageBase64,
          mimeType: result.mimeType,
        });

        return NextResponse.json({
          ...baseResponse,
          projectId: body.projectId,
          iterationId: saved.id,
          imageUrl: saved.imageUrl,
        });
      } catch (dbError) {
        console.error("Supabase save error:", dbError);
        return NextResponse.json(baseResponse);
      }
    }

    return NextResponse.json(baseResponse);
  } catch (error) {
    console.error("Refine error:", error);
    const { message, isBillingError } = formatOpenAIError(error);
    return NextResponse.json(
      { error: message, billingRequired: isBillingError },
      { status: isBillingError ? 402 : 500 }
    );
  }
}
