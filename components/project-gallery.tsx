"use client";

import { useEffect, useState } from "react";
import { FolderOpen, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/lib/types";

interface ProjectGalleryProps {
  activeProjectId: string | null;
  onSelectProject: (projectId: string) => void;
  refreshKey?: number;
}

export function ProjectGallery({
  activeProjectId,
  onSelectProject,
  refreshKey = 0,
}: ProjectGalleryProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/projects");
        const data = await res.json();
        if (cancelled) return;

        if (res.status === 503) {
          setUnavailable(true);
          setProjects([]);
          return;
        }

        if (!res.ok) throw new Error(data.error ?? "Failed to load projects");
        setProjects(data.projects ?? []);
        setUnavailable(false);
      } catch {
        if (!cancelled) {
          setProjects([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (unavailable) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FolderOpen className="h-5 w-5" />
          Past designs
        </CardTitle>
        <CardDescription>
          All saved projects — click to reopen and continue editing.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading saved designs...
          </div>
        ) : projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No saved designs yet. Generate your first room to save it here.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {projects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => onSelectProject(project.id)}
                className={cn(
                  "flex gap-3 rounded-lg border p-2 text-left transition-colors hover:bg-muted/50",
                  activeProjectId === project.id &&
                    "border-primary ring-2 ring-primary/20"
                )}
              >
                <div className="h-16 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                  {project.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={project.thumbnailUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      No img
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{project.title}</p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {project.mode === "sketch"
                      ? "From sketch"
                      : project.mode === "photo"
                        ? "Room photo"
                        : "Dimensions"}{" "}
                    · {project.iterationCount}{" "}
                    version{project.iterationCount !== 1 ? "s" : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(project.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
