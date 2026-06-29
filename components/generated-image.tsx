"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DesignIteration } from "@/lib/types";
import { cn } from "@/lib/utils";

interface GeneratedImageProps {
  iterations: DesignIteration[];
  activeId: string | null;
  designNotes: string;
  onSelectIteration: (id: string) => void;
}

function iterationSrc(iteration: DesignIteration): string {
  if (iteration.imageUrl) {
    const bust = iteration.version ?? iteration.timestamp;
    return `${iteration.imageUrl}${iteration.imageUrl.includes("?") ? "&" : "?"}v=${bust}`;
  }
  if (iteration.imageBase64) {
    return `data:${iteration.mimeType};base64,${iteration.imageBase64}`;
  }
  return "";
}

export function GeneratedImage({
  iterations,
  activeId,
  designNotes,
  onSelectIteration,
}: GeneratedImageProps) {
  const active =
    iterations.find((i) => i.id === activeId) ??
    iterations[iterations.length - 1];

  if (!active) {
    return (
      <Card className="flex h-full min-h-[400px] items-center justify-center">
        <CardContent className="text-center text-muted-foreground">
          <p className="text-lg font-medium">Your design will appear here</p>
          <p className="mt-2 text-sm">
            Upload a room photo, sketch, or enter dimensions, then click Generate Design.
          </p>
        </CardContent>
      </Card>
    );
  }

  const imageUrl = iterationSrc(active);
  const notes = active.designNotes || designNotes;

  const handleDownload = async () => {
    if (active.imageUrl) {
      const res = await fetch(active.imageUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `interior-design-v${active.version}.png`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }

    const link = document.createElement("a");
    link.href = imageUrl;
    link.download = `interior-design-v${active.version}.png`;
    link.click();
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle>
          {active.label} (v{active.version})
        </CardTitle>
        <Button variant="outline" size="sm" onClick={handleDownload}>
          <Download className="h-4 w-4" />
          Download
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-hidden rounded-lg border bg-muted/30">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={active.label}
            className="w-full object-contain"
          />
        </div>

        {notes && (
          <div className="rounded-lg bg-muted/50 p-4">
            <h4 className="mb-2 text-sm font-semibold">Design notes</h4>
            <div className="whitespace-pre-wrap text-sm text-muted-foreground">
              {notes}
            </div>
          </div>
        )}

        {iterations.length > 1 && (
          <div>
            <h4 className="mb-2 text-sm font-semibold">All versions</h4>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {iterations.map((iteration) => {
                const thumbUrl = iterationSrc(iteration);
                return (
                  <button
                    key={iteration.id}
                    type="button"
                    onClick={() => onSelectIteration(iteration.id)}
                    className={cn(
                      "relative shrink-0 overflow-hidden rounded-md border-2 transition-all",
                      active.id === iteration.id
                        ? "border-primary ring-2 ring-primary/20"
                        : "border-transparent opacity-70 hover:opacity-100"
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbUrl}
                      alt={`Version ${iteration.version}`}
                      className="h-16 w-24 object-cover"
                    />
                    <span className="absolute bottom-0 left-0 right-0 bg-black/50 px-1 py-0.5 text-center text-[10px] text-white">
                      v{iteration.version}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
