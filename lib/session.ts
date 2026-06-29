import type { DesignSession, TextHistoryEntry } from "./types";

const SESSION_KEY = "interior-design-session";

function migrateSession(raw: DesignSession): DesignSession {
  if (raw.textHistory?.length) return raw;
  if (!raw.chatHistory?.length) return { ...raw, textHistory: [] };

  const textHistory: TextHistoryEntry[] = raw.chatHistory
    .map((entry) => {
      const text = entry.parts
        .map((p) => p.text)
        .filter(Boolean)
        .join("\n");
      if (!text) return null;
      return { role: entry.role, text };
    })
    .filter((e): e is TextHistoryEntry => e !== null);

  return { ...raw, textHistory, chatHistory: undefined };
}

export function loadSession(): DesignSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return migrateSession(JSON.parse(raw) as DesignSession);
  } catch {
    return null;
  }
}

export function saveSession(session: DesignSession): void {
  if (typeof window === "undefined") return;
  try {
    const { textHistory, iterations, designNotes } = session;
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ textHistory, iterations, designNotes })
    );
  } catch {
    // sessionStorage may be full when storing large images
  }
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(SESSION_KEY);
}

export function createIterationId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
