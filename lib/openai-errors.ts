import { OpenAIApiError } from "@/lib/openai-images";
import OpenAI from "openai";

const BILLING_URL = "https://platform.openai.com/settings/organization/billing";
const API_KEYS_URL = "https://platform.openai.com/api-keys";

export function formatOpenAIError(error: unknown): {
  message: string;
  isBillingError: boolean;
} {
  if (error instanceof OpenAIApiError) {
    return classify(error.status, error.message);
  }

  if (error instanceof OpenAI.APIError) {
    return classify(error.status ?? 500, error.message);
  }

  const raw =
    error instanceof Error ? error.message : "Something went wrong with the AI service";

  if (raw.includes("OPENAI_API_KEY")) {
    return {
      message:
        "OPENAI_API_KEY is not configured. Add it to .env.local from platform.openai.com/api-keys.",
      isBillingError: false,
    };
  }

  return {
    message: raw.length > 300 ? `${raw.slice(0, 300)}…` : raw,
    isBillingError: false,
  };
}

function classify(status: number, message: string): {
  message: string;
  isBillingError: boolean;
} {
  const lower = message.toLowerCase();

  if (
    status === 402 ||
    status === 429 && (lower.includes("quota") || lower.includes("billing") || lower.includes("credit")) ||
    lower.includes("insufficient_quota") ||
    lower.includes("billing") ||
    lower.includes("exceeded your current quota")
  ) {
    return {
      message:
        "OpenAI quota or billing issue. Add payment method / credits at platform.openai.com — gpt-image-1.5 medium is about $0.03–0.04 per image.",
      isBillingError: true,
    };
  }

  if (status === 401) {
    return {
      message:
        "Invalid or missing OpenAI API key. Check OPENAI_API_KEY in your .env.local file.",
      isBillingError: false,
    };
  }

  if (status === 429) {
    return {
      message: "OpenAI rate limit reached. Please wait a moment and try again.",
      isBillingError: false,
    };
  }

  const short = message.length > 280 ? `${message.slice(0, 280)}…` : message;
  return { message: short, isBillingError: false };
}

export { BILLING_URL, API_KEYS_URL };
