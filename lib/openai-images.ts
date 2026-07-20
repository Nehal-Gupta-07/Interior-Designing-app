import OpenAI, { toFile } from "openai";

/** Closest Gemini-like quality for interiors + multi-image edits */
export const IMAGE_MODEL = "gpt-image-1.5";
export const TEXT_MODEL = "gpt-4o-mini";

/** Landscape interior renders (~16:9) */
export const IMAGE_SIZE = "1536x1024" as const;
export const IMAGE_QUALITY = "medium" as const;

export class OpenAIApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "OpenAIApiError";
  }
}

export interface DesignImageResult {
  imageBase64: string;
  mimeType: string;
}

let client: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }
  if (!client) {
    client = new OpenAI({ apiKey });
  }
  return client;
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  return "png";
}

async function toImageFile(
  base64: string,
  mimeType: string,
  filename: string
) {
  return toFile(
    Buffer.from(base64, "base64"),
    `${filename}.${extensionForMime(mimeType)}`,
    { type: mimeType }
  );
}

function extractImage(data: { b64_json?: string | null }[] | undefined): DesignImageResult {
  const b64 = data?.[0]?.b64_json;
  if (!b64) {
    throw new Error("No image returned from OpenAI");
  }
  return { imageBase64: b64, mimeType: "image/png" };
}

/** Text-to-image (dimensions mode). */
export async function generateImage(prompt: string): Promise<DesignImageResult> {
  const openai = getOpenAIClient();
  try {
    const response = await openai.images.generate({
      model: IMAGE_MODEL,
      prompt,
      size: IMAGE_SIZE,
      quality: IMAGE_QUALITY,
      n: 1,
    });
    return extractImage(response.data);
  } catch (error) {
    throw wrapOpenAIError(error);
  }
}

/** Image edit / redesign — supports multiple reference photos (like Gemini). */
export async function editImage(params: {
  prompt: string;
  images: { base64: string; mimeType: string; label?: string }[];
}): Promise<DesignImageResult> {
  const openai = getOpenAIClient();
  const files = await Promise.all(
    params.images.map((img, i) =>
      toImageFile(
        img.base64,
        img.mimeType || "image/png",
        img.label?.replace(/\W+/g, "_") || `ref_${i + 1}`
      )
    )
  );

  try {
    const response = await openai.images.edit({
      model: IMAGE_MODEL,
      image: files,
      prompt: params.prompt,
      size: IMAGE_SIZE,
      quality: IMAGE_QUALITY,
      n: 1,
    });
    return extractImage(response.data);
  } catch (error) {
    throw wrapOpenAIError(error);
  }
}

/** Design notes / refine explanation — vision + text, mirrors Gemini's text output. */
export async function generateDesignNotes(params: {
  prompt: string;
  imageBase64: string;
  mimeType?: string;
}): Promise<string> {
  const openai = getOpenAIClient();
  const mime = params.mimeType ?? "image/png";

  try {
    const response = await openai.chat.completions.create({
      model: TEXT_MODEL,
      max_tokens: 400,
      messages: [
        {
          role: "system",
          content:
            "You are an expert interior designer. Respond with concise design notes only — 3-4 short bullet points about furniture, colors, materials, and layout. No preamble.",
        },
        {
          role: "user",
          content: [
            { type: "text", text: params.prompt },
            {
              type: "image_url",
              image_url: {
                url: `data:${mime};base64,${params.imageBase64}`,
              },
            },
          ],
        },
      ],
    });

    const text = response.choices[0]?.message?.content?.trim();
    return text || "Design updated based on your brief.";
  } catch (error) {
    console.warn("Design notes generation failed:", error);
    return "Design generated from your brief. Use follow-up chat to refine further.";
  }
}

function wrapOpenAIError(error: unknown): Error {
  if (error instanceof OpenAI.APIError) {
    return new OpenAIApiError(
      error.status ?? 500,
      error.message || `OpenAI API error (${error.status})`
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}
