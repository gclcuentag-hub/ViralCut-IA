"use client";
// Descarga de vídeos desde URL (YouTube, Twitch, Kick, enlaces directos).
// Llama a /api/download para obtener metadatos + URL del stream,
// luego descarga el stream en el navegador y lo guarda en IndexedDB.

import { saveVideoBlob } from "@/lib/idb-storage";

export interface DownloadResult {
  blob: Blob;
  title: string;
  thumbnail: string | null;
  duration: number;
  platform: string;
  mimeType: string;
  width?: number;
  height?: number;
}

export interface DownloadProgress {
  stage: "info" | "downloading" | "done" | "error";
  message: string;
  downloaded: number; // bytes
  total: number; // bytes (0 si desconocido)
  ratio: number; // 0-1
}

/**
 * Descarga un vídeo desde una URL y lo devuelve como Blob listo para procesar.
 * El flujo es:
 *  1. Llama a /api/download con la URL → obtiene metadatos + streamUrl
 *  2. Hace fetch del streamUrl en el navegador (streaming, no carga todo en RAM)
 *  3. Devuelve el Blob + metadatos
 *
 * Para YouTube, el servidor usa @distube/ytdl-core para resolver el stream.
 * El cliente descarga el stream directamente desde los servidores de Google (más rápido).
 */
export async function downloadVideoFromUrl(
  url: string,
  opts?: {
    quality?: number;
    onProgress?: (p: DownloadProgress) => void;
  }
): Promise<DownloadResult | null> {
  const { quality = 720, onProgress } = opts ?? {};

  // 1. Obtener info + streamUrl del servidor
  onProgress?.({ stage: "info", message: "Obteniendo información del vídeo…", downloaded: 0, total: 0, ratio: 0 });

  let infoRes: Response;
  try {
    infoRes = await fetch("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, quality }),
    });
  } catch (err) {
    onProgress?.({
      stage: "error",
      message: "No se pudo conectar con el servidor de descarga.",
      downloaded: 0,
      total: 0,
      ratio: 0,
    });
    throw err;
  }

  if (!infoRes.ok) {
    const errData = await infoRes.json().catch(() => ({}));
    const msg = errData.error ?? `Error ${infoRes.status}`;
    onProgress?.({ stage: "error", message: msg, downloaded: 0, total: 0, ratio: 0 });
    throw new Error(msg);
  }

  const info = (await infoRes.json()) as {
    platform: string;
    title: string;
    thumbnail: string | null;
    duration: number;
    author: string | null;
    streamUrl: string;
    mimeType: string;
    height?: number;
    width?: number;
    size?: number;
    acceptsRanges?: boolean;
  };

  if (!info.streamUrl) {
    onProgress?.({ stage: "error", message: "El servidor no devolvió un stream descargable.", downloaded: 0, total: 0, ratio: 0 });
    throw new Error("No hay stream descargable");
  }

  // 2. Descargar el stream en el navegador.
  // Primero intentamos descarga directa (más rápida, sin pasar por el servidor).
  // Si falla (CORS, 403, etc.), usamos el proxy del servidor /api/download?stream=...
  onProgress?.({ stage: "downloading", message: "Descargando vídeo…", downloaded: 0, total: info.size ?? 0, ratio: 0 });

  let streamRes: Response | null = null;
  let usedProxy = false;

  // Intento 1: descarga directa del streamUrl
  try {
    streamRes = await fetch(info.streamUrl, {
      headers: info.platform === "youtube" ? {} : { Range: "bytes=0-" },
    });
    if (!streamRes.ok) {
      console.warn(`Descarga directa falló (${streamRes.status}), intentando vía proxy…`);
      streamRes = null;
    }
  } catch (err) {
    console.warn("Descarga directa bloqueada, intentando vía proxy…", err);
    streamRes = null;
  }

  // Intento 2: si la descarga directa falló, usar el proxy del servidor
  if (!streamRes) {
    try {
      const proxyUrl = `/api/download?stream=${encodeURIComponent(info.streamUrl)}`;
      streamRes = await fetch(proxyUrl);
      usedProxy = true;
      if (!streamRes.ok) {
        onProgress?.({ stage: "error", message: `Error descargando vía proxy (${streamRes.status})`, downloaded: 0, total: 0, ratio: 0 });
        throw new Error(`Error ${streamRes.status} descargando el stream`);
      }
    } catch (err) {
      onProgress?.({ stage: "error", message: "No se pudo descargar el stream ni directa ni vía proxy.", downloaded: 0, total: 0, ratio: 0 });
      throw err;
    }
  }

  if (!streamRes || !streamRes.body) {
    onProgress?.({ stage: "error", message: "No se obtuvo el stream de descarga.", downloaded: 0, total: 0, ratio: 0 });
    throw new Error("No se obtuvo el stream");
  }

  const totalSize = info.size ?? parseInt(streamRes.headers.get("content-length") ?? "0", 10);
  const mimeType = info.mimeType ?? streamRes.headers.get("content-type") ?? "video/mp4";
  void usedProxy; // marcador para depuración

  // Leer el stream en chunks para reportar progreso
  const reader = streamRes.body.getReader();
  const chunks: Uint8Array[] = [];
  let downloaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      downloaded += value.length;
      const ratio = totalSize > 0 ? downloaded / totalSize : 0;
      onProgress?.({
        stage: "downloading",
        message: `Descargando… ${formatBytes(downloaded)}${totalSize > 0 ? ` / ${formatBytes(totalSize)}` : ""}`,
        downloaded,
        total: totalSize,
        ratio,
      });
    }
  }

  // 3. Combinar chunks en un Blob
  const blob = new Blob(chunks as BlobPart[], { type: mimeType });
  onProgress?.({ stage: "done", message: "Descarga completada", downloaded: blob.size, total: blob.size, ratio: 1 });

  return {
    blob,
    title: info.title,
    thumbnail: info.thumbnail,
    duration: info.duration,
    platform: info.platform,
    mimeType,
    width: info.width,
    height: info.height,
  };
}

/** Descarga un vídeo y lo guarda directamente en IndexedDB. Devuelve el blobId. */
export async function downloadAndSaveVideo(
  url: string,
  blobId: string,
  opts?: {
    quality?: number;
    onProgress?: (p: DownloadProgress) => void;
  }
): Promise<DownloadResult | null> {
  const result = await downloadVideoFromUrl(url, opts);
  if (!result) return null;
  await saveVideoBlob(blobId, result.blob);
  return result;
}

// ============ Helpers ============

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
