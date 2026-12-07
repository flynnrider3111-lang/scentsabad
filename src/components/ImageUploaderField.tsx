"use client";

import React, { useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  Images,
  Link2,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import { secureFetch } from "@/lib/client-security";
import { cn, STUDIO_IMAGE_LIBRARY } from "@/lib/utils";

interface UploadedMediaItem {
  id: string;
  url: string;
  filename: string;
  sizeBytes: number;
}

interface ImageUploaderFieldProps {
  label: string;
  helperText?: string;
  value: string;
  onChange: (url: string) => void;
  allowClear?: boolean;
  onClear?: () => void;
  aspectClass?: string;
  previewFit?: "cover" | "contain";
}

export function ImageUploaderField({
  label,
  helperText,
  value,
  onChange,
  allowClear = false,
  onClear,
  aspectClass = "aspect-[4/5] max-h-56",
  previewFit = "cover",
}: ImageUploaderFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"upload" | "url" | "library">("upload");
  const [urlDraft, setUrlDraft] = useState(value);
  const [uploadedAssets, setUploadedAssets] = useState<UploadedMediaItem[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  const loadUploadedLibrary = async () => {
    setLoadingLibrary(true);
    try {
      const res = await fetch("/api/media", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUploadedAssets(data.assets ?? []);
      }
    } catch {
      // ignore silently
    } finally {
      setLoadingLibrary(false);
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please select a JPG, PNG, WEBP, or GIF image.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Image must be 4 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("altText", label);
      const res = await secureFetch("/api/media", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed. Please try another photo.");
        return;
      }
      if (data.asset?.url) {
        onChange(data.asset.url);
        setUrlDraft(data.asset.url);
        setUploadedAssets((prev) => [data.asset, ...prev]);
      }
    } catch {
      setError("Network error while uploading image.");
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const applyUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      if (allowClear && onClear) onClear();
      return;
    }
    if (
      !trimmed.startsWith("/images/") &&
      !trimmed.startsWith("/api/media/") &&
      !trimmed.startsWith("http://") &&
      !trimmed.startsWith("https://")
    ) {
      setError("Enter a valid https:// image URL or upload a file.");
      return;
    }
    setError(null);
    onChange(trimmed);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] uppercase tracking-[0.12em] font-medium text-[#141413]">
          {label}
        </label>
        <div className="inline-flex border border-[#E6E3DC] bg-white text-[10px] uppercase tracking-[0.1em]">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={cn(
              "px-2.5 py-1 flex items-center gap-1 transition-colors",
              mode === "upload"
                ? "bg-[#141413] text-white"
                : "text-[#5A5854] hover:text-[#141413]"
            )}
          >
            <Upload className="h-3 w-3" /> Upload
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("library");
              void loadUploadedLibrary();
            }}
            className={cn(
              "px-2.5 py-1 flex items-center gap-1 border-s border-[#E6E3DC] transition-colors",
              mode === "library"
                ? "bg-[#141413] text-white"
                : "text-[#5A5854] hover:text-[#141413]"
            )}
          >
            <Images className="h-3 w-3" /> Library
          </button>
          <button
            type="button"
            onClick={() => {
              setUrlDraft(value);
              setMode("url");
            }}
            className={cn(
              "px-2.5 py-1 flex items-center gap-1 border-s border-[#E6E3DC] transition-colors",
              mode === "url"
                ? "bg-[#141413] text-white"
                : "text-[#5A5854] hover:text-[#141413]"
            )}
          >
            <Link2 className="h-3 w-3" /> URL
          </button>
        </div>
      </div>

      {helperText && (
        <p className="text-xs text-[#6B6862] leading-relaxed">{helperText}</p>
      )}

      {mode === "upload" && (
        <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3 items-stretch">
          <div
            className={cn(
              "relative overflow-hidden border border-[#E6E3DC] bg-[#F0EEE9] flex items-center justify-center",
              aspectClass
            )}
          >
            {value ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={value}
                  alt={label}
                  className={cn(
                    "w-full h-full",
                    previewFit === "contain"
                      ? "object-contain p-3"
                      : "object-cover"
                  )}
                />
                {allowClear && onClear && (
                  <button
                    type="button"
                    onClick={onClear}
                    className="absolute top-1.5 right-1.5 bg-[#141413]/85 text-white p-1 hover:bg-[#7F2B28] transition-colors"
                    title="Remove custom image"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              <span className="text-[11px] text-[#78756E] text-center px-3">
                {allowClear ? "House signature" : "No image selected"}
              </span>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => !uploading && inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={cn(
              "flex flex-col items-center justify-center text-center px-4 py-6 border border-dashed cursor-pointer transition-colors min-h-[132px]",
              dragging
                ? "border-[#141413] bg-[#F0EEE9]"
                : "border-[#CFCBC2] bg-white hover:border-[#141413] hover:bg-[#F7F6F2]"
            )}
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
                e.target.value = "";
              }}
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-2 text-[#141413]">
                <Loader2 className="h-5 w-5 animate-spin text-[#8C7355]" />
                <span className="text-xs font-medium">Uploading photo…</span>
              </div>
            ) : (
              <>
                <ImagePlus className="h-5 w-5 text-[#5A5854] mb-2 stroke-[1.5]" />
                <p className="text-xs text-[#141413]">
                  Drop an image here, or{" "}
                  <span className="font-medium underline underline-offset-2">
                    choose a file
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-[#827F79]">
                  JPG, PNG, WEBP, or GIF · Max 4 MB
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {mode === "url" && (
        <div className="space-y-2 border border-[#E6E3DC] bg-white p-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyUrl();
                }
              }}
              placeholder="https://example.com/bottle-photo.jpg"
              className="flex-1 bg-[#F7F6F2] border border-[#E6E3DC] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
            />
            <button
              type="button"
              onClick={applyUrl}
              className="px-4 py-2 bg-[#141413] text-white text-[11px] uppercase tracking-[0.12em] font-medium hover:bg-[#2E2D2A] transition-colors"
            >
              Apply
            </button>
          </div>
          {value && (
            <div className="flex items-center gap-3 pt-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={value}
                alt="Preview"
                className="h-11 w-11 object-cover border border-[#E6E3DC]"
              />
              <span className="text-[11px] text-[#6B6862] truncate flex-1">
                {value}
              </span>
            </div>
          )}
        </div>
      )}

      {mode === "library" && (
        <div className="border border-[#E6E3DC] bg-white p-3 space-y-3 max-h-64 overflow-y-auto">
          {loadingLibrary ? (
            <div className="flex items-center gap-2 text-xs text-[#6B6862] py-4 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading library…
            </div>
          ) : null}

          {uploadedAssets.length > 0 && (
            <div>
              <p className="text-[10px] uppercase tracking-[0.14em] font-medium text-[#5A5854] mb-2">
                Your Uploads
              </p>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {uploadedAssets.map((asset) => {
                  const selected = value === asset.url;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => onChange(asset.url)}
                      className={cn(
                        "relative aspect-square overflow-hidden border transition-all bg-[#F0EEE9]",
                        selected
                          ? "border-[#141413] ring-2 ring-[#141413]"
                          : "border-[#E6E3DC] hover:border-[#827F79]"
                      )}
                      title={asset.filename}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={asset.url}
                        alt={asset.filename}
                        className="w-full h-full object-cover"
                      />
                      {selected && (
                        <span className="absolute top-1 right-1 bg-[#141413] text-white p-0.5">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="text-[10px] uppercase tracking-[0.14em] font-medium text-[#5A5854] mb-2">
              Studio Library
            </p>
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {STUDIO_IMAGE_LIBRARY.map((item) => {
                const selected = value === item.url;
                return (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => onChange(item.url)}
                    className={cn(
                      "relative aspect-square overflow-hidden border transition-all bg-[#F0EEE9]",
                      selected
                        ? "border-[#141413] ring-2 ring-[#141413]"
                        : "border-[#E6E3DC] hover:border-[#827F79]"
                    )}
                    title={item.label}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.label}
                      className="w-full h-full object-cover"
                    />
                    {selected && (
                      <span className="absolute top-1 right-1 bg-[#141413] text-white p-0.5">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs text-[#7F2B28] bg-[#7F2B28]/5 border border-[#7F2B28]/25 px-3 py-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
