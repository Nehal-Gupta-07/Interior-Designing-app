"use client";

import { useCallback, useRef, useState } from "react";
import { ImagePlus, Loader2, Pencil, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_DIMENSIONS,
  ROOM_TYPES,
  type DesignMode,
  type GenerateRequest,
  type GenerateResponse,
} from "@/lib/types";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_ROOM_PHOTOS = 3;

interface RoomPhotoEntry {
  id: string;
  previewUrl: string;
  base64: string;
  mimeType: string;
  label: string;
}

function ImageUploadDropzone({
  previewUrl,
  disabled,
  isLoading,
  isDragging,
  icon: Icon,
  title,
  subtitle,
  previewAlt,
  onClear,
  onPickFile,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  previewUrl: string | null;
  disabled?: boolean;
  isLoading: boolean;
  isDragging: boolean;
  icon: typeof ImagePlus;
  title: string;
  subtitle: string;
  previewAlt: string;
  onClear: () => void;
  onPickFile: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}) {
  if (previewUrl) {
    return (
      <div className="relative overflow-hidden rounded-lg border">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={previewUrl}
          alt={previewAlt}
          className="max-h-56 w-full object-contain bg-muted/30"
        />
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="absolute right-2 top-2 h-8 w-8"
          onClick={onClear}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || isLoading}
      onClick={onPickFile}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-10 transition-colors ${
        isDragging
          ? "border-primary bg-primary/5"
          : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/50"
      }`}
    >
      <Icon className="h-10 w-10 text-muted-foreground" />
      <span className="text-sm font-medium">{title}</span>
      <span className="text-xs text-muted-foreground">{subtitle}</span>
    </button>
  );
}

interface DesignFormProps {
  onGenerated: (response: GenerateResponse) => void;
  onError: (message: string, billingRequired?: boolean) => void;
  onLoadingChange?: (loading: boolean) => void;
  disabled?: boolean;
}

export function DesignForm({ onGenerated, onError, onLoadingChange, disabled }: DesignFormProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const sketchInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<DesignMode>("photo");
  const [instructions, setInstructions] = useState("");
  const [dimensions, setDimensions] = useState(DEFAULT_DIMENSIONS);
  const [roomPhotos, setRoomPhotos] = useState<RoomPhotoEntry[]>([]);
  const [sketchPreviewUrl, setSketchPreviewUrl] = useState<string | null>(null);
  const [sketchBase64, setSketchBase64] = useState<string | null>(null);
  const [sketchMimeType, setSketchMimeType] = useState<string>("image/jpeg");
  const [isLoading, setIsLoading] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [isDraggingSketch, setIsDraggingSketch] = useState(false);

  const readImageFile = useCallback(
    (file: File): Promise<{ previewUrl: string; base64: string; mimeType: string }> =>
      new Promise((resolve, reject) => {
        if (!file.type.startsWith("image/")) {
          reject(new Error("Please upload an image file (JPEG, PNG, or WebP)."));
          return;
        }
        if (file.size > MAX_FILE_SIZE) {
          reject(new Error("Image must be under 10MB."));
          return;
        }

        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          const base64 = result.includes(",") ? result.split(",")[1] : result;
          resolve({ previewUrl: result, base64, mimeType: file.type });
        };
        reader.onerror = () => reject(new Error("Failed to read the image file."));
        reader.readAsDataURL(file);
      }),
    []
  );

  const addRoomPhotos = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;

      const remaining = MAX_ROOM_PHOTOS - roomPhotos.length;
      if (remaining <= 0) {
        onError(`You can add up to ${MAX_ROOM_PHOTOS} room photos.`);
        return;
      }

      const toAdd = fileArray.slice(0, remaining);
      if (fileArray.length > remaining) {
        onError(`Only ${remaining} more photo${remaining === 1 ? "" : "s"} can be added (max ${MAX_ROOM_PHOTOS}).`);
      }

      try {
        const entries = await Promise.all(
          toAdd.map(async (file) => {
            const image = await readImageFile(file);
            return {
              id: crypto.randomUUID(),
              previewUrl: image.previewUrl,
              base64: image.base64,
              mimeType: image.mimeType,
              label: "",
            } satisfies RoomPhotoEntry;
          })
        );
        setRoomPhotos((prev) => [...prev, ...entries]);
      } catch (err) {
        onError(err instanceof Error ? err.message : "Failed to read image.");
      }
    },
    [onError, readImageFile, roomPhotos.length]
  );

  const removeRoomPhoto = (id: string) => {
    setRoomPhotos((prev) => prev.filter((photo) => photo.id !== id));
  };

  const updateRoomPhotoLabel = (id: string, label: string) => {
    setRoomPhotos((prev) =>
      prev.map((photo) => (photo.id === id ? { ...photo, label } : photo))
    );
  };

  const handleSketchFile = useCallback(
    async (file: File) => {
      try {
        const image = await readImageFile(file);
        setSketchBase64(image.base64);
        setSketchMimeType(image.mimeType);
        setSketchPreviewUrl(image.previewUrl);
      } catch (err) {
        onError(err instanceof Error ? err.message : "Failed to read image.");
      }
    },
    [onError, readImageFile]
  );

  const clearSketch = () => {
    setSketchPreviewUrl(null);
    setSketchBase64(null);
    setSketchMimeType("image/jpeg");
    if (sketchInputRef.current) sketchInputRef.current.value = "";
  };

  const handleGenerate = async () => {
    if (!instructions.trim()) {
      onError("Please describe what you want for the room design.");
      return;
    }
    if (mode === "photo" && roomPhotos.length === 0) {
      onError("Please upload at least one room photo.");
      return;
    }
    if (mode === "sketch" && !sketchBase64) {
      onError("Please upload a sketch of the room or area.");
      return;
    }

    setIsLoading(true);
    onLoadingChange?.(true);
    try {
      const payload: GenerateRequest = {
        mode,
        instructions: instructions.trim(),
      };

      if (mode === "photo") {
        payload.photos = roomPhotos.map((photo) => ({
          base64: photo.base64,
          mimeType: photo.mimeType,
          label: photo.label.trim() || undefined,
        }));
      } else if (mode === "sketch") {
        payload.photoBase64 = sketchBase64!;
        payload.mimeType = sketchMimeType;
      } else {
        payload.dimensions = dimensions;
      }

      const res = await fetch("/api/design/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        onError(
          data.error ?? "Generation failed",
          Boolean(data.billingRequired)
        );
        return;
      }

      onGenerated(data as GenerateResponse);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setIsLoading(false);
      onLoadingChange?.(false);
    }
  };

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          New Design
        </CardTitle>
        <CardDescription>
          Upload a room photo, a hand-drawn sketch, or enter dimensions — then describe your vision.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Tabs
          value={mode}
          onValueChange={(v) => setMode(v as DesignMode)}
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="photo">Room Photo</TabsTrigger>
            <TabsTrigger value="sketch">Sketch</TabsTrigger>
            <TabsTrigger value="dimensions">Dimensions</TabsTrigger>
          </TabsList>

          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void addRoomPhotos(e.target.files);
              }
              e.target.value = "";
            }}
          />

          <input
            ref={sketchInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleSketchFile(file);
            }}
          />

          <TabsContent value="photo" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Add up to {MAX_ROOM_PHOTOS} photos of the same room from different angles — e.g. from the door, left wall, window side.
            </p>

            {roomPhotos.length > 0 && (
              <div className="space-y-3">
                {roomPhotos.map((photo, index) => (
                  <div
                    key={photo.id}
                    className="overflow-hidden rounded-lg border bg-muted/20"
                  >
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.previewUrl}
                        alt={`Room photo ${index + 1}`}
                        className="max-h-40 w-full object-contain bg-muted/30"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        className="absolute right-2 top-2 h-8 w-8"
                        onClick={() => removeRoomPhoto(photo.id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="p-3">
                      <Label htmlFor={`photo-label-${photo.id}`} className="text-xs">
                        Label (optional)
                      </Label>
                      <Input
                        id={`photo-label-${photo.id}`}
                        placeholder="e.g. From door, left wall..."
                        value={photo.label}
                        onChange={(e) =>
                          updateRoomPhotoLabel(photo.id, e.target.value)
                        }
                        className="mt-1 h-8 text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {roomPhotos.length < MAX_ROOM_PHOTOS && (
              <button
                type="button"
                disabled={disabled || isLoading}
                onClick={() => photoInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingPhoto(true);
                }}
                onDragLeave={() => setIsDraggingPhoto(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingPhoto(false);
                  if (e.dataTransfer.files?.length) {
                    void addRoomPhotos(e.dataTransfer.files);
                  }
                }}
                className={`flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-8 transition-colors ${
                  isDraggingPhoto
                    ? "border-primary bg-primary/5"
                    : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/50"
                }`}
              >
                <ImagePlus className="h-9 w-9 text-muted-foreground" />
                <span className="text-sm font-medium">
                  {roomPhotos.length === 0
                    ? "Drop room photos here or click to browse"
                    : "Add another photo"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {roomPhotos.length}/{MAX_ROOM_PHOTOS} — JPEG, PNG, WebP, max 10MB each
                </span>
              </button>
            )}
          </TabsContent>

          <TabsContent value="sketch" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Upload a hand-drawn layout, floor plan doodle, or sketch of the area you want designed — even a partial room or one wall.
            </p>
            <ImageUploadDropzone
              previewUrl={sketchPreviewUrl}
              disabled={disabled}
              isLoading={isLoading}
              isDragging={isDraggingSketch}
              icon={Pencil}
              title="Drop your sketch here or click to browse"
              subtitle="Photo of paper sketch, digital drawing, or plan — max 10MB"
              previewAlt="Room sketch preview"
              onClear={clearSketch}
              onPickFile={() => sketchInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingSketch(true);
              }}
              onDragLeave={() => setIsDraggingSketch(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingSketch(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleSketchFile(file);
              }}
            />
          </TabsContent>

          <TabsContent value="dimensions" className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label htmlFor="length">Length</Label>
                <Input
                  id="length"
                  type="number"
                  min={1}
                  value={dimensions.length}
                  onChange={(e) =>
                    setDimensions((d) => ({
                      ...d,
                      length: Number(e.target.value) || 1,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="width">Width</Label>
                <Input
                  id="width"
                  type="number"
                  min={1}
                  value={dimensions.width}
                  onChange={(e) =>
                    setDimensions((d) => ({
                      ...d,
                      width: Number(e.target.value) || 1,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="height">Height</Label>
                <Input
                  id="height"
                  type="number"
                  min={1}
                  value={dimensions.height}
                  onChange={(e) =>
                    setDimensions((d) => ({
                      ...d,
                      height: Number(e.target.value) || 1,
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Unit</Label>
                <Select
                  value={dimensions.unit}
                  onValueChange={(v) =>
                    setDimensions((d) => ({
                      ...d,
                      unit: v as "ft" | "m",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ft">Feet</SelectItem>
                    <SelectItem value="m">Meters</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Room type</Label>
                <Select
                  value={dimensions.roomType}
                  onValueChange={(v) =>
                    setDimensions((d) => ({
                      ...d,
                      roomType: v as typeof d.roomType,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROOM_TYPES.map((type) => (
                      <SelectItem key={type} value={type} className="capitalize">
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <div className="space-y-2">
          <Label htmlFor="instructions">Design brief</Label>
          <Textarea
            id="instructions"
            placeholder={
              mode === "sketch"
                ? "e.g. Turn this sketch into a cozy reading nook with built-in shelves, warm lighting, and earth tones..."
                : "e.g. Scandinavian minimal style, warm wood tones, neutral palette, add a sectional sofa and large plants..."
            }
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={5}
          />
        </div>

        <Button
          className="w-full"
          size="lg"
          onClick={handleGenerate}
          disabled={disabled || isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 className="animate-spin" />
              Generating design...
            </>
          ) : (
            <>
              <Sparkles />
              Generate Design
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
