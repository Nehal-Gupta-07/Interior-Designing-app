const BILLING_SETUP_URL = "https://aistudio.google.com/apikey";
const RATE_LIMIT_DOCS_URL = "https://ai.google.dev/gemini-api/docs/rate-limits";

export function formatGeminiError(error: unknown): {
  message: string;
  isQuotaError: boolean;
  retryAfterSeconds?: number;
} {
  const raw =
    error instanceof Error ? error.message : "Something went wrong with the AI service";

  let parsed: { error?: { code?: number; message?: string; details?: unknown[] } } | null =
    null;

  try {
    const jsonStart = raw.indexOf("{");
    if (jsonStart !== -1) {
      parsed = JSON.parse(raw.slice(jsonStart)) as {
        error?: { code?: number; message?: string; details?: unknown[] };
      };
    }
  } catch {
    // not JSON embedded in message
  }

  const apiMessage = parsed?.error?.message ?? raw;
  const code = parsed?.error?.code;

  const isQuotaError =
    code === 429 ||
    apiMessage.includes("RESOURCE_EXHAUSTED") ||
    apiMessage.includes("quota") ||
    apiMessage.includes("Quota exceeded");

  const limitZero = apiMessage.includes("limit: 0");

  if (isQuotaError && limitZero) {
    return {
      message:
        "Image generation is not available on the Gemini free tier (quota limit is 0 for this model). Enable billing in Google AI Studio to use gemini-2.5-flash-image — about $0.04 per image, no minimum spend required for Tier 1.",
      isQuotaError: true,
    };
  }

  if (isQuotaError) {
    const retryMatch = apiMessage.match(/retry in ([\d.]+)s/i);
    const retryAfterSeconds = retryMatch
      ? Math.ceil(parseFloat(retryMatch[1]))
      : undefined;

    return {
      message:
        retryAfterSeconds != null
          ? `Rate limit reached. Please wait ${retryAfterSeconds} seconds and try again.`
          : "Rate limit reached. Please wait a minute and try again, or check your quota at ai.dev/rate-limit.",
      isQuotaError: true,
      retryAfterSeconds,
    };
  }

  if (code === 403 || apiMessage.includes("API key")) {
    return {
      message:
        "Invalid or missing Gemini API key. Check GEMINI_API_KEY in your .env.local file.",
      isQuotaError: false,
    };
  }

  return {
    message: apiMessage.length > 300 ? `${apiMessage.slice(0, 300)}…` : apiMessage,
    isQuotaError: false,
  };
}

export { BILLING_SETUP_URL, RATE_LIMIT_DOCS_URL };
