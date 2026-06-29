import type { DesignMode, RoomDimensions, TextHistoryEntry } from "@/lib/types";
import { getStoragePublicUrl, STORAGE_BUCKET } from "./config";
import { getSupabaseAdmin } from "./admin";

export interface DbProject {
  id: string;
  title: string;
  mode: DesignMode;
  instructions: string;
  dimensions: RoomDimensions | null;
  text_history: TextHistoryEntry[];
  created_at: string;
  updated_at: string;
}

export interface DbIteration {
  id: string;
  project_id: string;
  version: number;
  label: string;
  design_notes: string;
  storage_path: string;
  mime_type: string;
  created_at: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  mode: DesignMode;
  instructions: string;
  createdAt: string;
  updatedAt: string;
  iterationCount: number;
  thumbnailUrl: string | null;
}

export interface SavedIteration {
  id: string;
  projectId: string;
  version: number;
  label: string;
  designNotes: string;
  imageUrl: string;
  mimeType: string;
  timestamp: number;
}

export interface SavedProject {
  id: string;
  title: string;
  mode: DesignMode;
  instructions: string;
  dimensions?: RoomDimensions;
  textHistory: TextHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  iterations: SavedIteration[];
}

function projectTitle(instructions: string): string {
  const trimmed = instructions.trim();
  if (trimmed.length <= 60) return trimmed;
  return `${trimmed.slice(0, 57)}...`;
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  return "png";
}

export async function uploadDesignImage(
  projectId: string,
  version: number,
  imageBase64: string,
  mimeType: string
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const ext = extensionForMime(mimeType);
  const storagePath = `${projectId}/v${version}.${ext}`;
  const buffer = Buffer.from(imageBase64, "base64");

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (error) throw new Error(`Storage upload failed: ${error.message}`);
  return storagePath;
}

export async function downloadDesignImage(storagePath: string): Promise<{
  base64: string;
  mimeType: string;
}> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .download(storagePath);

  if (error || !data) {
    throw new Error(`Failed to load image: ${error?.message ?? "unknown"}`);
  }

  const buffer = Buffer.from(await data.arrayBuffer());
  return {
    base64: buffer.toString("base64"),
    mimeType: data.type || "image/png",
  };
}

export async function createProjectWithIteration(input: {
  mode: DesignMode;
  instructions: string;
  dimensions?: RoomDimensions;
  designNotes: string;
  textHistory: TextHistoryEntry[];
  imageBase64: string;
  mimeType: string;
}): Promise<{ project: SavedProject; iteration: SavedIteration }> {
  const supabase = getSupabaseAdmin();
  const title = projectTitle(input.instructions);

  const { data: projectRow, error: projectError } = await supabase
    .from("projects")
    .insert({
      title,
      mode: input.mode,
      instructions: input.instructions,
      dimensions: input.dimensions ?? null,
      text_history: input.textHistory,
    })
    .select()
    .single();

  if (projectError || !projectRow) {
    throw new Error(projectError?.message ?? "Failed to create project");
  }

  const projectId = projectRow.id as string;
  const storagePath = await uploadDesignImage(
    projectId,
    1,
    input.imageBase64,
    input.mimeType
  );

  const { data: iterationRow, error: iterationError } = await supabase
    .from("iterations")
    .insert({
      project_id: projectId,
      version: 1,
      label: "Initial design",
      design_notes: input.designNotes,
      storage_path: storagePath,
      mime_type: input.mimeType,
    })
    .select()
    .single();

  if (iterationError || !iterationRow) {
    throw new Error(iterationError?.message ?? "Failed to save iteration");
  }

  const iteration = mapIteration(iterationRow as DbIteration, projectId);
  const project = mapProject(projectRow as DbProject, [iteration]);

  return { project, iteration };
}

export async function addProjectIteration(input: {
  projectId: string;
  label: string;
  designNotes: string;
  textHistory: TextHistoryEntry[];
  imageBase64: string;
  mimeType: string;
}): Promise<SavedIteration> {
  const supabase = getSupabaseAdmin();

  const { data: existing, error: countError } = await supabase
    .from("iterations")
    .select("version")
    .eq("project_id", input.projectId)
    .order("version", { ascending: false })
    .limit(1);

  if (countError) throw new Error(countError.message);

  const nextVersion =
    ((existing?.[0]?.version as number | undefined) ?? 0) + 1;
  const storagePath = await uploadDesignImage(
    input.projectId,
    nextVersion,
    input.imageBase64,
    input.mimeType
  );

  const { data: iterationRow, error: iterationError } = await supabase
    .from("iterations")
    .insert({
      project_id: input.projectId,
      version: nextVersion,
      label: input.label,
      design_notes: input.designNotes,
      storage_path: storagePath,
      mime_type: input.mimeType,
    })
    .select()
    .single();

  if (iterationError || !iterationRow) {
    throw new Error(iterationError?.message ?? "Failed to save iteration");
  }

  const { error: updateError } = await supabase
    .from("projects")
    .update({
      text_history: input.textHistory,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.projectId);

  if (updateError) throw new Error(updateError.message);

  return mapIteration(iterationRow as DbIteration, input.projectId);
}

function mapIteration(row: DbIteration, projectId: string): SavedIteration {
  return {
    id: row.id,
    projectId,
    version: row.version,
    label: row.label,
    designNotes: row.design_notes,
    imageUrl: getStoragePublicUrl(row.storage_path),
    mimeType: row.mime_type,
    timestamp: new Date(row.created_at).getTime(),
  };
}

function mapProject(row: DbProject, iterations: SavedIteration[]): SavedProject {
  return {
    id: row.id,
    title: row.title,
    mode: row.mode,
    instructions: row.instructions,
    dimensions: row.dimensions ?? undefined,
    textHistory: row.text_history ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    iterations,
  };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const supabase = getSupabaseAdmin();

  const { data: projects, error } = await supabase
    .from("projects")
    .select("id, title, mode, instructions, created_at, updated_at")
    .order("updated_at", { ascending: false });

  if (error) throw new Error(error.message);
  if (!projects?.length) return [];

  const summaries: ProjectSummary[] = [];

  for (const p of projects) {
    const { data: latest } = await supabase
      .from("iterations")
      .select("storage_path, mime_type")
      .eq("project_id", p.id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { count } = await supabase
      .from("iterations")
      .select("*", { count: "exact", head: true })
      .eq("project_id", p.id);

    summaries.push({
      id: p.id as string,
      title: p.title as string,
      mode: p.mode as DesignMode,
      instructions: p.instructions as string,
      createdAt: p.created_at as string,
      updatedAt: p.updated_at as string,
      iterationCount: count ?? 0,
      thumbnailUrl: latest?.storage_path
        ? getStoragePublicUrl(latest.storage_path as string)
        : null,
    });
  }

  return summaries;
}

export async function getProjectById(projectId: string): Promise<SavedProject | null> {
  const supabase = getSupabaseAdmin();

  const { data: projectRow, error: projectError } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();

  if (projectError) throw new Error(projectError.message);
  if (!projectRow) return null;

  const { data: iterationRows, error: iterationError } = await supabase
    .from("iterations")
    .select("*")
    .eq("project_id", projectId)
    .order("version", { ascending: true });

  if (iterationError) throw new Error(iterationError.message);

  const iterations = (iterationRows ?? []).map((row) =>
    mapIteration(row as DbIteration, projectId)
  );

  return mapProject(projectRow as DbProject, iterations);
}
