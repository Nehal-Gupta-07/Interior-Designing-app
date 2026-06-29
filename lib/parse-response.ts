import type { GenerateContentResponse } from "@google/genai";
import { buildFollowUpPrompt, buildFollowUpRetryPrompt } from "./prompts";
import type { ChatPart, TextHistoryEntry } from "./types";

export interface ParsedDesignResponse {
  designNotes: string;
  imageBase64: string;
  mimeType: string;
}

export function parseDesignResponse(
  response: GenerateContentResponse
): ParsedDesignResponse {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  let designNotes = "";
  let imageBase64 = "";
  let mimeType = "image/png";

  for (const part of parts) {
    if (part.text) {
      designNotes += part.text;
    }
    if (part.inlineData?.data) {
      imageBase64 = part.inlineData.data;
      mimeType = part.inlineData.mimeType ?? "image/png";
    }
  }

  if (!imageBase64) {
    const blockReason = response.candidates?.[0]?.finishReason;
    throw new Error(
      blockReason
        ? `No image returned (reason: ${blockReason})`
        : "No image returned from the model"
    );
  }

  return { designNotes: designNotes.trim(), imageBase64, mimeType };
}

export function buildUserParts(
  prompt: string,
  photos?: { mimeType: string; data: string; label?: string }[]
): ChatPart[] {
  const parts: ChatPart[] = [];
  if (photos && photos.length > 0) {
    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      if (photos.length > 1) {
        const labelSuffix = photo.label?.trim()
          ? ` — ${photo.label.trim()}`
          : "";
        parts.push({ text: `Reference photo ${i + 1}${labelSuffix}:` });
      } else if (photo.label?.trim()) {
        parts.push({ text: `Reference photo (${photo.label.trim()}):` });
      }
      parts.push({
        inlineData: {
          mimeType: photo.mimeType,
          data: photo.data,
        },
      });
    }
  }
  parts.push({ text: prompt });
  return parts;
}

export interface RefineContentEntry {
  role: "user" | "model";
  parts: ChatPart[];
}

export function buildRefineContents(
  followUp: string,
  textHistory: TextHistoryEntry[],
  image: { mimeType: string; data: string },
  retry = false
): RefineContentEntry[] {
  const contents: RefineContentEntry[] = textHistory.map((entry) => ({
    role: entry.role === "user" ? "user" : "model",
    parts: [{ text: entry.text }],
  }));

  const prompt = retry
    ? buildFollowUpRetryPrompt(followUp)
    : buildFollowUpPrompt(followUp);

  contents.push({
    role: "user",
    parts: [
      { text: prompt },
      {
        inlineData: {
          mimeType: image.mimeType,
          data: image.data,
        },
      },
    ],
  });

  return contents;
}

function mapPartsToApi(parts: ChatPart[]) {
  return parts.map((part) => {
    if (part.inlineData) {
      return {
        inlineData: {
          mimeType: part.inlineData.mimeType,
          data: part.inlineData.data,
        },
      };
    }
    return { text: part.text ?? "" };
  });
}

export function mapRefineContentsToApi(contents: RefineContentEntry[]) {
  return contents.map((entry) => ({
    role: entry.role,
    parts: mapPartsToApi(entry.parts),
  }));
}
