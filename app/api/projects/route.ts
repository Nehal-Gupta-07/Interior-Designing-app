import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { listProjects } from "@/lib/supabase/projects";

export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured", projects: [] },
        { status: 503 }
      );
    }

    const projects = await listProjects();
    return NextResponse.json({ projects });
  } catch (error) {
    console.error("List projects error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to load projects";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
