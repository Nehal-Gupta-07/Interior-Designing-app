import { GoogleGenAI, Modality } from "@google/genai";

export const IMAGE_MODEL = "gemini-2.5-flash-image";

export function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  return new GoogleGenAI({ apiKey });
}

export const imageGenerationConfig = {
  responseModalities: [Modality.TEXT, Modality.IMAGE],
  imageConfig: {
    aspectRatio: "16:9",
  },
};

/** Refinement — avoid forcing aspect ratio so edits preserve the current composition. */
export const imageEditConfig = {
  responseModalities: [Modality.TEXT, Modality.IMAGE],
};
