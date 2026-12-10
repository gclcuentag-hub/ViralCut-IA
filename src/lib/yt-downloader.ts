"use client";

import { saveVideoBlob } from "@/lib/idb-storage";

export interface DownloadResult {
  blob: Blob;
  title: string;
  thumbnail: string | null;
  duration: number;
  platform: string;
  mimeType: string;
}

export interface DownloadProgress {
  stage: "info" | "downloading" | "done" | "error";
  message: string;
  ratio: number;
}

/**
 * Descarga un vídeo de YouTube en el navegador.
 * Usa la API del servidor para resolver el stream, luego descarga en el navegador.
 * Si la API falla (YouTube bloquea), devuelve null y la app debe ofrecer alternativas.
 */
export async function downloadYouTubeVideo(
  url: string,
  opts?: {
    quality?: number;
    onProgress?: (p: DownloadProgress) => void;
  }
): Promise<DownloadResult | null> {
  const { quality = 720, onProgress } = opts ?? {};

  onProgress?.({ stage: "info", message: "Resolviendo vídeo de YouTube…", ratio: 0 });

  // 1. Llamar a la API del servidor para resolver el stream
  let streamUrl: string | null = null;
  let title = "Vídeo de YouTube";
  let thumbnail: string | null = null;
  let duration = 0;

  try {
    const res = await fetch("/api/youtube-download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, quality }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success && data.streamUrl) {
        streamUrl = data.streamUrl;
        title = data.title || title;
        thumbnail = data.thumbnail || null;
        duration = data.duration || 0;
      } else if (data.title) {
        title = data.title;
        thumbnail = data.thumbnail || null;
        duration = data.duration || 0;
      }
    }
  } catch {
    // API falló
  }

  if (!streamUrl) {
    onProgress?.({
      stage: "error",
      message: "YouTube bloquea la descarga desde el servidor.",
      ratio: 0,
    });
    return null;
  }

  // 2. Descargar el stream en el navegador
  onProgress?.({ stage: "downloading", message: "Descargando vídeo…", ratio: 0.1 });

  let blob: Blob | null = null;

  // Intentar descarga directa
  try {
    const res = await fetch(streamUrl);
    if (res.ok && res.body) {
      const totalSize = parseInt(res.headers.get("content-length") ?? "0", 10);
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let downloaded = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          downloaded += value.length;
          const ratio = totalSize > 0 ? downloaded / totalSize : 0.1 + (downloaded / (50 * 1024 * 1024)) * 0.8;
          onProgress?.({
            stage: "downloading",
            message: `Descargando… ${formatBytes(downloaded)}`,
            ratio: Math.min(ratio, 0.95),
          });
        }
      }

      blob = new Blob(chunks as BlobPart[], { type: "video/mp4" });
    }
  } catch {
    // Descarga directa falló (CORS), usar proxy
    try {
      const proxyRes = await fetch(`/api/download?stream=${encodeURIComponent(streamUrl)}`);
      if (proxyRes.ok && proxyRes.body) {
        const totalSize = parseInt(proxyRes.headers.get("content-length") ?? "0", 10);
        const reader = proxyRes.body.getReader();
        const chunks: Uint8Array[] = [];
        let downloaded = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            downloaded += value.length;
            const ratio = totalSize > 0 ? downloaded / totalSize : 0.1 + (downloaded / (50 * 1024 * 1024)) * 0.8;
            onProgress?.({
              stage: "downloading",
              message: `Descargando… ${formatBytes(downloaded)}`,
              ratio: Math.min(ratio, 0.95),
            });
          }
        }

        blob = new Blob(chunks as BlobPart[], { type: "video/mp4" });
      }
    } catch {
      // ambos fallaron
    }
  }

  if (!blob) {
    onProgress?.({
      stage: "error",
      message: "No se pudo descargar el stream.",
      ratio: 0,
    });
    return null;
  }

  onProgress?.({ stage: "done", message: "Descarga completada", ratio: 1 });

  return {
    blob,
    title,
    thumbnail,
    duration,
    platform: "youtube",
    mimeType: "video/mp4",
  };
}

export async function downloadAndSaveYouTubeVideo(
  url: string,
  blobId: string,
  opts?: {
    quality?: number;
    onProgress?: (p: DownloadProgress) => void;
  }
): Promise<DownloadResult | null> {
  const result = await downloadYouTubeVideo(url, opts);
  if (!result) return null;
  await saveVideoBlob(blobId, result.blob);
  return result;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
