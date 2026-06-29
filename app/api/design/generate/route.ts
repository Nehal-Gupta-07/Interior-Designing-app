import { NextRequest, NextResponse } from "next/server";
import {
  buildDimensionsPrompt,
  buildPhotoPrompt,
  buildSketchPrompt,
} from "@/lib/prompts";
import {
  getGeminiClient,
  IMAGE_MODEL,
  imageGenerationConfig,
} from "@/lib/gemini";
import {
  buildUserParts,
  parseDesignResponse,
} from "@/lib/parse-response";
import type { GenerateRequest } from "@/lib/types";
import { formatGeminiError } from "@/lib/gemini-errors";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createProjectWithIteration } from "@/lib/supabase/projects";

const MAX_BASE64_LENGTH = 15 * 1024 * 1024;
const MAX_ROOM_PHOTOS = 3;

function stripBase64Prefix(data: string): string {
  const commaIndex = data.indexOf(",");
  if (data.startsWith("data:") && commaIndex !== -1) {
    return data.slice(commaIndex + 1);
  }
  return data;
}

function validateImageSize(data: string, label: string): string | null {
  if (data.length > MAX_BASE64_LENGTH) {
    return `${label} is too large. Please use images under 10MB each.`;
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured. Add it to .env.local" },
        { status: 500 }
      );
    }

    const body = (await request.json()) as GenerateRequest;

    if (!body.instructions?.trim()) {
      return NextResponse.json(
        { error: "Design instructions are required" },
        { status: 400 }
      );
    }

    if (body.mode === "photo") {
      const photos = body.photos ?? [];
      if (photos.length === 0) {
        return NextResponse.json(
          { error: "At least one room photo is required in photo mode" },
          { status: 400 }
        );
      }
      if (photos.length > MAX_ROOM_PHOTOS) {
        return NextResponse.json(
          { error: `Photo mode supports up to ${MAX_ROOM_PHOTOS} images` },
          { status: 400 }
        );
      }
      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i];
        if (!photo.base64?.trim()) {
          return NextResponse.json(
            { error: `Room photo ${i + 1} is missing image data` },
            { status: 400 }
          );
        }
        const photoData = stripBase64Prefix(photo.base64);
        const sizeError = validateImageSize(photoData, `Photo ${i + 1}`);
        if (sizeError) {
          return NextResponse.json({ error: sizeError }, { status: 400 });
        }
      }
    }

    if (body.mode === "sketch") {
      if (!body.photoBase64) {
        return NextResponse.json(
          { error: "A room sketch is required in sketch mode" },
          { status: 400 }
        );
      }
      const photoData = stripBase64Prefix(body.photoBase64);
      const sizeError = validateImageSize(photoData, "Sketch");
      if (sizeError) {
        return NextResponse.json({ error: sizeError }, { status: 400 });
      }
    }

    if (body.mode === "dimensions") {
      if (!body.dimensions) {
        return NextResponse.json(
          { error: "Room dimensions are required in dimensions mode" },
          { status: 400 }
        );
      }
    }

    const ai = getGeminiClient();
    const prompt =
      body.mode === "photo"
        ? buildPhotoPrompt(
            body.instructions.trim(),
            body.photos?.length ?? 1
          )
        : body.mode === "sketch"
          ? buildSketchPrompt(body.instructions.trim())
          : buildDimensionsPrompt(body.dimensions!, body.instructions.trim());

    const userParts =
      body.mode === "photo"
        ? buildUserParts(
            prompt,
            body.photos!.map((photo) => ({
              mimeType: photo.mimeType ?? "image/jpeg",
              data: stripBase64Prefix(photo.base64),
              label: photo.label,
            }))
          )
        : body.mode === "sketch"
          ? buildUserParts(prompt, [
              {
                mimeType: body.mimeType ?? "image/jpeg",
                data: stripBase64Prefix(body.photoBase64!),
              },
            ])
          : buildUserParts(prompt);

    const response = await ai.models.generateContent({
      model: IMAGE_MODEL,
      contents: [
        {
          role: "user",
          parts: userParts.map((part) => {
            if (part.inlineData) {
              return {
                inlineData: {
                  mimeType: part.inlineData.mimeType,
                  data: part.inlineData.data,
                },
              };
            }
            return { text: part.text ?? "" };
          }),
        },
      ],
      config: imageGenerationConfig,
    });

    const parsed = parseDesignResponse(response);
    const textHistory = [
      { role: "user" as const, text: body.instructions.trim() },
      { role: "model" as const, text: parsed.designNotes },
    ];

    const baseResponse = {
      imageBase64: parsed.imageBase64,
      mimeType: parsed.mimeType,
      designNotes: parsed.designNotes,
      textHistory,
    };

    if (isSupabaseConfigured()) {
      try {
        const { project, iteration } = await createProjectWithIteration({
          mode: body.mode,
          instructions: body.instructions.trim(),
          dimensions: body.dimensions,
          designNotes: parsed.designNotes,
          textHistory,
          imageBase64: parsed.imageBase64,
          mimeType: parsed.mimeType,
        });

        return NextResponse.json({
          ...baseResponse,
          projectId: project.id,
          iterationId: iteration.id,
          imageUrl: iteration.imageUrl,
        });
      } catch (dbError) {
        console.error("Supabase save error:", dbError);
        // Still return the generated design if DB save fails
        return NextResponse.json(baseResponse);
      }
    }

    return NextResponse.json(baseResponse);
  } catch (error) {
    console.error("Generate error:", error);
    const { message, isQuotaError } = formatGeminiError(error);
    return NextResponse.json(
      { error: message, billingRequired: isQuotaError && message.includes("free tier") },
      { status: isQuotaError ? 429 : 500 }
    );
  }
}
