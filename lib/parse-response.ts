import {
  buildFollowUpPrompt,
  buildFollowUpRetryPrompt,
} from "./prompts";
import type { TextHistoryEntry } from "./types";

/** Build the refine prompt, optionally with conversation context. */
export function buildRefinePrompt(
  followUp: string,
  textHistory: TextHistoryEntry[],
  retry = false
): string {
  const recent = textHistory
    .slice(-6)
    .map((entry) => `${entry.role === "user" ? "Client" : "Designer"}: ${entry.text}`)
    .join("\n");

  const base = retry
    ? buildFollowUpRetryPrompt(followUp)
    : buildFollowUpPrompt(followUp);

  if (!recent) return base;
  return `Prior design conversation:\n${recent}\n\n${base}`;
}
