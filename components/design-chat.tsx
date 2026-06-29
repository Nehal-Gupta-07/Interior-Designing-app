"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import type { RefineResponse, TextHistoryEntry } from "@/lib/types";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface DesignChatProps {
  textHistory: TextHistoryEntry[];
  projectId?: string | null;
  iterationId?: string | null;
  currentImageBase64?: string;
  currentMimeType?: string;
  onRefined: (response: RefineResponse) => void;
  onError: (message: string, billingRequired?: boolean) => void;
  onLoadingChange?: (loading: boolean) => void;
  disabled?: boolean;
}

export function DesignChat({
  textHistory,
  projectId,
  iterationId,
  currentImageBase64,
  currentMimeType,
  onRefined,
  onError,
  onLoadingChange,
  disabled,
}: DesignChatProps) {
  const [followUp, setFollowUp] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const canRefine =
    Boolean(projectId && iterationId) || Boolean(currentImageBase64);

  const handleSubmit = async () => {
    if (!followUp.trim()) return;
    if (!canRefine) {
      onError("Generate a design first before requesting changes.");
      return;
    }

    const userMessage = followUp.trim();
    setFollowUp("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setIsLoading(true);
    onLoadingChange?.(true);

    try {
      const payload: Record<string, unknown> = {
        followUp: userMessage,
        textHistory,
      };

      if (currentImageBase64) {
        payload.currentImageBase64 = currentImageBase64;
        payload.mimeType = currentMimeType ?? "image/png";
      }

      if (projectId) {
        payload.projectId = projectId;
        if (iterationId) {
          payload.iterationId = iterationId;
        }
      }

      const res = await fetch("/api/design/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        onError(
          data.error ?? "Refinement failed",
          Boolean(data.billingRequired)
        );
        setMessages((prev) => prev.slice(0, -1));
        setFollowUp(userMessage);
        return;
      }

      const response = data as RefineResponse;
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: response.assistantMessage },
      ]);
      onRefined(response);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Refinement failed");
      setMessages((prev) => prev.slice(0, -1));
      setFollowUp(userMessage);
    } finally {
      setIsLoading(false);
      onLoadingChange?.(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isLoading && !disabled) handleSubmit();
    }
  };

  if (!canRefine) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Refine your design</CardTitle>
        <CardDescription>
          Ask for changes like &quot;make the walls sage green&quot; or &quot;add a reading nook&quot;.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {messages.length > 0 && (
          <div className="max-h-48 space-y-3 overflow-y-auto rounded-lg border bg-muted/30 p-3">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-background border"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <Textarea
            placeholder="Describe the change you want..."
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            disabled={disabled || isLoading}
            className="min-h-[60px] resize-none"
          />
          <Button
            size="icon"
            className="h-auto shrink-0 self-end"
            onClick={handleSubmit}
            disabled={disabled || isLoading || !followUp.trim()}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
