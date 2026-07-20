import type { RoomDimensions } from "./types";

export function buildPhotoPrompt(
  instructions: string,
  photoCount = 1
): string {
  const multiView =
    photoCount > 1
      ? `You are receiving ${photoCount} reference photos of the same room from different angles or areas. Study all views together to understand the full space — layout, windows, doors, and proportions — then produce ONE unified photorealistic redesign that is spatially consistent across the entire room.\n\n`
      : "";

  const subject =
    photoCount > 1 ? "these room photos" : "this room photo";

  return `You are an expert interior designer. ${multiView}Analyze ${subject} and redesign the space according to the client's brief.

Client brief: ${instructions}

Requirements:
- Preserve the room's basic layout, windows, and architectural features unless the brief says otherwise
- Produce a single photorealistic interior design visualization
- Keep the same overall camera angle as the primary reference when possible

Apply the redesign now.`;
}

export function buildSketchPrompt(instructions: string): string {
  return `You are an expert interior designer. The attached image is a hand-drawn sketch, doodle, or layout drawing of a room or part of a room — not a photograph.

Interpret the sketch for:
- Room shape and proportions
- Wall positions, doors, and windows (if drawn)
- Zones or furniture placements suggested by the drawing
- Which area of the room the sketch focuses on

Client brief: ${instructions}

Requirements:
- Turn this sketch into a photorealistic interior design visualization
- Honor the layout and spatial relationships shown in the sketch
- Fill in realistic materials, furniture, lighting, and finishes per the brief
- If the sketch is partial or rough, infer sensible design choices for unseen areas without contradicting the drawing

Generate the photorealistic render now.`;
}

export function buildDimensionsPrompt(
  dimensions: RoomDimensions,
  instructions: string
): string {
  const { length, width, height, unit, roomType } = dimensions;
  return `Generate a photorealistic interior design render of an empty ${roomType} with dimensions ${length} x ${width} x ${height} ${unit}.

Client brief: ${instructions}

Show the room from a wide-angle perspective with natural lighting.`;
}

export function buildFollowUpPrompt(followUp: string): string {
  return `Using the provided interior design render, apply this specific edit: "${followUp}"

Requirements:
- Output a NEW image that clearly shows the requested change
- Preserve the same camera angle, room layout, and photorealistic style unless the edit requires changing them
- Do not return the original image unchanged
- Only change what the edit asks for; keep everything else the same`;
}

export function buildFollowUpRetryPrompt(followUp: string): string {
  return `IMPORTANT: The previous attempt may not have applied a visible change. You MUST visibly modify the provided interior design render.

Edit to apply: "${followUp}"

The output image must look different from the input where this edit applies (e.g. new objects, moved appliances, different door color). Keep the same viewpoint and overall room unless the edit requires otherwise.`;
}

export function buildNotesPrompt(instructions: string, mode: string): string {
  return `Based on this generated interior design (mode: ${mode}) and the client brief below, write 3-4 short bullet points explaining furniture, colors, materials, and layout choices.

Client brief: ${instructions}`;
}

export function buildRefineNotesPrompt(followUp: string): string {
  return `The client requested this edit: "${followUp}". Briefly explain (2-3 sentences or bullet points) what changed in this updated interior design render.`;
}
