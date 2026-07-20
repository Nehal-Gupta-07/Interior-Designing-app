import { NextRequest, NextResponse } from "next/server";
import {
  buildDimensionsPrompt,
  buildNotesPrompt,
  buildPhotoPrompt,
  buildSketchPrompt,
} from "@/lib/prompts";
import {
  editImage,
  generateDesignNotes,
  generateImage,
} from "@/lib/openai-images";
import { formatOpenAIError } from "@/lib/openai-errors";
import type { GenerateRequest } from "@/lib/types";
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
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        {
          error:
            "OPENAI_API_KEY is not configured. Add it to .env.local from platform.openai.com/api-keys",
        },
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

    const instructions = body.instructions.trim();
    let imageBase64: string;
    let mimeType: string;

    if (body.mode === "dimensions") {
      const prompt = buildDimensionsPrompt(body.dimensions!, instructions);
      const result = await generateImage(prompt);
      imageBase64 = result.imageBase64;
      mimeType = result.mimeType;
    } else if (body.mode === "photo") {
      const photos = body.photos!;
      const prompt = buildPhotoPrompt(instructions, photos.length);
      const result = await editImage({
        prompt,
        images: photos.map((photo, i) => ({
          base64: stripBase64Prefix(photo.base64),
          mimeType: photo.mimeType ?? "image/jpeg",
          label: photo.label || `photo_${i + 1}`,
        })),
      });
      imageBase64 = result.imageBase64;
      mimeType = result.mimeType;
    } else {
      const prompt = buildSketchPrompt(instructions);
      const result = await editImage({
        prompt,
        images: [
          {
            base64: stripBase64Prefix(body.photoBase64!),
            mimeType: body.mimeType ?? "image/jpeg",
            label: "sketch",
          },
        ],
      });
      imageBase64 = result.imageBase64;
      mimeType = result.mimeType;
    }

    const designNotes = await generateDesignNotes({
      prompt: buildNotesPrompt(instructions, body.mode),
      imageBase64,
      mimeType,
    });

    const textHistory = [
      { role: "user" as const, text: instructions },
      { role: "model" as const, text: designNotes },
    ];

    const baseResponse = {
      imageBase64,
      mimeType,
      designNotes,
      textHistory,
    };

    if (isSupabaseConfigured()) {
      try {
        const { project, iteration } = await createProjectWithIteration({
          mode: body.mode,
          instructions,
          dimensions: body.dimensions,
          designNotes,
          textHistory,
          imageBase64,
          mimeType,
        });

        return NextResponse.json({
          ...baseResponse,
          projectId: project.id,
          iterationId: iteration.id,
          imageUrl: iteration.imageUrl,
        });
      } catch (dbError) {
        console.error("Supabase save error:", dbError);
        return NextResponse.json(baseResponse);
      }
    }

    return NextResponse.json(baseResponse);
  } catch (error) {
    console.error("Generate error:", error);
    const { message, isBillingError } = formatOpenAIError(error);
    return NextResponse.json(
      { error: message, billingRequired: isBillingError },
      { status: isBillingError ? 402 : 500 }
    );
  }
}
