export type DesignMode = "photo" | "sketch" | "dimensions";

export type DimensionUnit = "ft" | "m";

export type RoomType =
  | "living room"
  | "bedroom"
  | "kitchen"
  | "office"
  | "bathroom"
  | "dining room";

export interface RoomDimensions {
  length: number;
  width: number;
  height: number;
  unit: DimensionUnit;
  roomType: RoomType;
}

export interface RoomPhotoInput {
  base64: string;
  mimeType: string;
  label?: string;
}

export interface GenerateRequest {
  mode: DesignMode;
  /** Photo mode — 1–3 room reference photos */
  photos?: RoomPhotoInput[];
  /** Sketch mode — single sketch image */
  photoBase64?: string;
  mimeType?: string;
  dimensions?: RoomDimensions;
  instructions: string;
}

export interface GenerateResponse {
  imageBase64: string;
  mimeType: string;
  designNotes: string;
  textHistory: TextHistoryEntry[];
  projectId?: string;
  iterationId?: string;
  imageUrl?: string;
}

export interface RefineRequest {
  followUp: string;
  textHistory: TextHistoryEntry[];
  /** Supabase mode — server loads image from storage */
  projectId?: string;
  iterationId?: string;
  /** Local fallback when Supabase is not configured */
  currentImageBase64?: string;
  mimeType?: string;
}

export interface RefineResponse {
  imageBase64: string;
  mimeType: string;
  assistantMessage: string;
  textHistory: TextHistoryEntry[];
  projectId?: string;
  iterationId?: string;
  imageUrl?: string;
}

/** Text-only conversation context — images are sent separately to save API cost. */
export interface TextHistoryEntry {
  role: "user" | "model";
  text: string;
}

/** @deprecated Kept for migrating old sessionStorage entries. */
export interface ChatHistoryEntry {
  role: "user" | "model";
  parts: ChatPart[];
}

export interface ChatPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface DesignIteration {
  id: string;
  imageUrl?: string;
  imageBase64?: string;
  mimeType: string;
  label: string;
  designNotes: string;
  timestamp: number;
  version: number;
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

export interface DesignSession {
  textHistory: TextHistoryEntry[];
  iterations: DesignIteration[];
  designNotes: string;
  /** @deprecated Legacy sessions only. */
  chatHistory?: ChatHistoryEntry[];
}

export interface DesignFormData {
  mode: DesignMode;
  instructions: string;
  photos?: RoomPhotoInput[];
  photoBase64?: string;
  photoMimeType?: string;
  photoPreviewUrl?: string;
  dimensions: RoomDimensions;
}

export const ROOM_TYPES: RoomType[] = [
  "living room",
  "bedroom",
  "kitchen",
  "office",
  "bathroom",
  "dining room",
];

export const DEFAULT_DIMENSIONS: RoomDimensions = {
  length: 14,
  width: 12,
  height: 9,
  unit: "ft",
  roomType: "living room",
};
