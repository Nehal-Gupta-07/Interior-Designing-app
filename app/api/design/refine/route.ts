import { NextRequest, NextResponse } from "next/server";
import {
  getGeminiClient,
  IMAGE_MODEL,
  imageEditConfig,
} from "@/lib/gemini";
import {
  buildRefineContents,
  mapRefineContentsToApi,
  parseDesignResponse,
} from "@/lib/parse-response";
import type { RefineRequest, TextHistoryEntry } from "@/lib/types";
import { formatGeminiError } from "@/lib/gemini-errors";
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
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured. Add it to .env.local" },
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
    } else if (body.currentImageBase64) {
      imageBase64 = stripBase64Prefix(body.currentImageBase64);
      if (imageBase64.length > MAX_BASE64_LENGTH) {
        return NextResponse.json({ error: "Image is too large." }, { status: 400 });
      }
      mimeType = body.mimeType ?? "image/png";
    } else {
      return NextResponse.json(
        { error: "Provide projectId + iterationId or currentImageBase64." },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const followUp = body.followUp.trim();
    const sourceImage = { mimeType, data: imageBase64 };

    async function runRefine(retry: boolean) {
      return ai.models.generateContent({
        model: IMAGE_MODEL,
        contents: mapRefineContentsToApi(
          buildRefineContents(followUp, textHistory, sourceImage, retry)
        ),
        config: imageEditConfig,
      });
    }

    let response = await runRefine(false);
    let parsed = parseDesignResponse(response);

    if (parsed.imageBase64 === imageBase64) {
      console.warn("Refine returned unchanged image, retrying with stronger prompt");
      response = await runRefine(true);
      parsed = parseDesignResponse(response);
    }
    const assistantMessage =
      parsed.designNotes ||
      (parsed.imageBase64 === imageBase64
        ? "The model did not apply visible changes. Try a more specific instruction (e.g. \"paint the door navy blue\" or \"add a stainless steel gas stove on the left counter\")."
        : "Design updated.");

    const updatedHistory: TextHistoryEntry[] = [
      ...textHistory,
      { role: "user", text: body.followUp.trim() },
      { role: "model", text: assistantMessage },
    ];

    const baseResponse = {
      imageBase64: parsed.imageBase64,
      mimeType: parsed.mimeType,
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
          imageBase64: parsed.imageBase64,
          mimeType: parsed.mimeType,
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
    const { message, isQuotaError } = formatGeminiError(error);
    return NextResponse.json(
      {
        error: message,
        billingRequired: isQuotaError && message.includes("free tier"),
      },
      { status: isQuotaError ? 429 : 500 }
    );
  }
}
