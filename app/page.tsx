"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Home, RotateCcw } from "lucide-react";
import { DesignChat } from "@/components/design-chat";
import { DesignForm } from "@/components/design-form";
import { GeneratedImage } from "@/components/generated-image";
import { ProjectGallery } from "@/components/project-gallery";
import { Button } from "@/components/ui/button";
import {
  clearSession,
  createIterationId,
  loadSession,
  saveSession,
} from "@/lib/session";
import { BILLING_SETUP_URL } from "@/lib/gemini-errors";
import type {
  DesignIteration,
  GenerateResponse,
  RefineResponse,
  TextHistoryEntry,
} from "@/lib/types";

function responseToIteration(
  response: {
    iterationId?: string;
    imageUrl?: string;
    imageBase64: string;
    mimeType: string;
    designNotes?: string;
    assistantMessage?: string;
  },
  label: string,
  version: number
): DesignIteration {
  return {
    id: response.iterationId ?? createIterationId(),
    imageUrl: response.imageUrl,
    imageBase64: response.imageBase64,
    mimeType: response.mimeType,
    label,
    designNotes: response.designNotes ?? response.assistantMessage ?? "",
    timestamp: Date.now(),
    version,
  };
}

export default function HomePage() {
  const [projectId, setProjectId] = useState<string | null>(null);
  const [galleryRefreshKey, setGalleryRefreshKey] = useState(0);
  const [textHistory, setTextHistory] = useState<TextHistoryEntry[]>([]);
  const [iterations, setIterations] = useState<DesignIteration[]>([]);
  const [activeIterationId, setActiveIterationId] = useState<string | null>(
    null
  );
  const [designNotes, setDesignNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showBillingLink, setShowBillingLink] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [loadingProject, setLoadingProject] = useState(false);

  useEffect(() => {
    const saved = loadSession();
    if (saved?.iterations?.length) {
      setTextHistory(saved.textHistory ?? []);
      setIterations(saved.iterations);
      setDesignNotes(saved.designNotes);
      setActiveIterationId(
        saved.iterations[saved.iterations.length - 1]?.id ?? null
      );
    }
  }, []);

  const activeIteration = useMemo(
    () =>
      iterations.find((i) => i.id === activeIterationId) ??
      iterations[iterations.length - 1],
    [iterations, activeIterationId]
  );

  const persistLocalSession = useCallback(
    (
      history: TextHistoryEntry[],
      iters: DesignIteration[],
      notes: string
    ) => {
      if (projectId) return;
      saveSession({ textHistory: history, iterations: iters, designNotes: notes });
    },
    [projectId]
  );

  const handleGenerated = (response: GenerateResponse) => {
    setError(null);
    setShowBillingLink(false);

    const iteration = responseToIteration(
      response,
      "Initial design",
      1
    );

    setProjectId(response.projectId ?? null);
    setTextHistory(response.textHistory);
    setIterations([iteration]);
    setActiveIterationId(iteration.id);
    setDesignNotes(response.designNotes);
    setGalleryRefreshKey((k) => k + 1);

    if (!response.projectId) {
      persistLocalSession(response.textHistory, [iteration], response.designNotes);
    }
  };

  const handleRefined = (response: RefineResponse) => {
    setError(null);

    const iteration = responseToIteration(
      response,
      "Refined design",
      iterations.length + 1
    );

    const newIterations = [...iterations, iteration];
    setProjectId(response.projectId ?? projectId);
    setTextHistory(response.textHistory);
    setIterations(newIterations);
    setActiveIterationId(iteration.id);
    setDesignNotes(response.assistantMessage);
    setGalleryRefreshKey((k) => k + 1);

    if (!response.projectId && !projectId) {
      persistLocalSession(
        response.textHistory,
        newIterations,
        response.assistantMessage
      );
    }
  };

  const handleNewDesign = () => {
    clearSession();
    setProjectId(null);
    setTextHistory([]);
    setIterations([]);
    setActiveIterationId(null);
    setDesignNotes("");
    setError(null);
    setShowBillingLink(false);
  };

  const handleSelectIteration = (id: string) => {
    setActiveIterationId(id);
    const selected = iterations.find((i) => i.id === id);
    if (selected?.designNotes) {
      setDesignNotes(selected.designNotes);
    }
  };

  const handleSelectProject = async (id: string) => {
    setLoadingProject(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load project");

      const project = data.project;
      const mapped: DesignIteration[] = project.iterations.map(
        (i: {
          id: string;
          imageUrl: string;
          mimeType: string;
          label: string;
          designNotes: string;
          timestamp: number;
          version: number;
        }) => ({
          id: i.id,
          imageUrl: i.imageUrl,
          mimeType: i.mimeType,
          label: i.label,
          designNotes: i.designNotes,
          timestamp: i.timestamp,
          version: i.version,
        })
      );

      const latest = mapped[mapped.length - 1];
      setProjectId(project.id);
      setTextHistory(project.textHistory ?? []);
      setIterations(mapped);
      setActiveIterationId(latest?.id ?? null);
      setDesignNotes(latest?.designNotes ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load project");
    } finally {
      setLoadingProject(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Home className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">
                Interior Design AI
              </h1>
              <p className="text-xs text-muted-foreground">
                Designs saved to Supabase when configured · ~₹4/image via Gemini
              </p>
            </div>
          </div>
          {(iterations.length > 0 || projectId) && (
            <Button variant="outline" size="sm" onClick={handleNewDesign}>
              <RotateCcw className="h-4 w-4" />
              New design
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {error && (
          <div className="mb-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <p>{error}</p>
            {showBillingLink && (
              <p className="mt-2">
                <a
                  href={BILLING_SETUP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline underline-offset-2"
                >
                  Enable billing in Google AI Studio
                </a>
              </p>
            )}
          </div>
        )}

        {loadingProject && (
          <p className="mb-4 text-sm text-muted-foreground">Loading project...</p>
        )}

        <div className="mb-8">
          <ProjectGallery
            activeProjectId={projectId}
            onSelectProject={handleSelectProject}
            refreshKey={galleryRefreshKey}
          />
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-6">
            <DesignForm
              onGenerated={handleGenerated}
              onError={(msg, billingRequired) => {
                setError(msg);
                setShowBillingLink(!!billingRequired);
                setIsBusy(false);
              }}
              onLoadingChange={setIsBusy}
              disabled={isBusy || loadingProject}
            />
          </div>

          <div className="space-y-6">
            <GeneratedImage
              iterations={iterations}
              activeId={activeIterationId}
              designNotes={designNotes}
              onSelectIteration={handleSelectIteration}
            />

            {activeIteration && (
              <DesignChat
                textHistory={textHistory}
                projectId={projectId}
                iterationId={activeIteration.id}
                currentImageBase64={activeIteration.imageBase64}
                currentMimeType={activeIteration.mimeType}
                onRefined={handleRefined}
                onError={(msg, billingRequired) => {
                  setError(msg);
                  setShowBillingLink(!!billingRequired);
                }}
                onLoadingChange={setIsBusy}
                disabled={isBusy || loadingProject}
              />
            )}
          </div>
        </div>
      </main>

      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        Powered by Google Gemini · Deploy on Railway · Storage on Supabase
      </footer>
    </div>
  );
}
