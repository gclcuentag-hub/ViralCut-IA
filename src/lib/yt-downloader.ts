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
 * Descarga un vídeo de YouTube usando yt-dlp (local) o ytdl-core (servidor).
 * En local: usa /api/yt-dlp que ejecuta yt-dlp con Python (funciona desde IP residencial).
 * En Vercel: intenta ytdl-core (normalmente bloqueado por YouTube).
 */
export async function downloadYouTubeVideo(
  url: string,
  opts?: {
    quality?: number;
    onProgress?: (p: DownloadProgress) => void;
  }
): Promise<DownloadResult | null> {
  const { quality = 720, onProgress } = opts ?? {};

  // Extraer videoId para metadatos
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
  const videoId = match ? match[1] : null;

  let title = "Vídeo de YouTube";
  let thumbnail = videoId ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg` : null;
  let duration = 0;

  // Obtener metadatos via oEmbed
  if (videoId) {
    try {
      const oembedRes = await fetch(`https://www.youtube.com/oembed?url=https://youtu.be/${videoId}&format=json`);
      if (oembedRes.ok) {
        const meta = await oembedRes.json();
        title = meta.title || title;
        thumbnail = meta.thumbnail || thumbnail;
      }
    } catch {
      // no fatal
    }
  }

  onProgress?.({ stage: "info", message: "Descargando vídeo con yt-dlp…", ratio: 0 });

  // Método 1: yt-dlp (local) — el más fiable
  let blob: Blob | null = null;

  try {
    const res = await fetch("/api/yt-dlp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, quality }),
    });

    if (res.ok) {
      // Leer el stream con progreso
      const totalSize = parseInt(res.headers.get("content-length") ?? "0", 10);
      const titleHeader = res.headers.get("x-title");
      const durationHeader = res.headers.get("x-duration");

      if (titleHeader) title = decodeURIComponent(titleHeader);
      if (durationHeader) duration = parseInt(durationHeader, 10) || 0;

      if (res.body) {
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
    }
  } catch {
    // yt-dlp no disponible (Vercel), intentar método 2
  }

  // Método 2: ytdl-core (servidor) — fallback
  if (!blob) {
    onProgress?.({ stage: "info", message: "Intentando método alternativo…", ratio: 0.1 });

    try {
      const res = await fetch("/api/youtube-download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, quality }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.streamUrl) {
          title = data.title || title;
          thumbnail = data.thumbnail || thumbnail;
          duration = data.duration || duration;

          const streamRes = await fetch(data.streamUrl);
          if (streamRes.ok && streamRes.body) {
            const totalSize = parseInt(streamRes.headers.get("content-length") ?? "0", 10);
            const reader = streamRes.body.getReader();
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
        }
      }
    } catch {
      // método 2 también falló
    }
  }

  if (!blob) {
    onProgress?.({
      stage: "error",
      message: "No se pudo descargar el vídeo. Ejecuta la app en local con yt-dlp instalado.",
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
