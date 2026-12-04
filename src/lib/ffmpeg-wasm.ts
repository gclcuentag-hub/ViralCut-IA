"use client";
// Cliente de ffmpeg.wasm para procesamiento de vídeo 100% en el navegador.
// Esto permite que ViralCut AI funcione en Vercel sin servidor de procesamiento.
//
// Usamos el core single-thread (@ffmpeg/core-st) que NO requiere COOP/COEP,
// compatible con embeds de YouTube y cualquier hosting.

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

let ffmpegInstance: FFmpeg | null = null;
let loadingPromise: Promise<FFmpeg> | null = null;

// Core single-threaded desde unpkg (CDN gratuito, sin restricciones de CORS).
// El core st no necesita SharedArrayBuffer, por lo que no requiere cabeceras COOP/COEP.
const CORE_VERSION = "0.12.10";
const CORE_BASE = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/umd`;

/** Carga y inicializa la instancia de ffmpeg.wasm (singleton). */
export async function loadFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const ff = new FFmpeg();
    ff.on("log", ({ message }) => {
      // Sólo registrar errores y advertencias para no saturar la consola
      if (message.includes("Error") || message.includes("error")) {
        console.warn("[ffmpeg]", message);
      }
    });
    await ff.load({
      coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
    });
    ffmpegInstance = ff;
    return ff;
  })();

  return loadingPromise;
}

/** Convierte el resultado de readFile (FileData = Uint8Array | string) a un ArrayBuffer
 *  limpio que Blob acepta sin problemas de tipado (TS 5.9 es estricto con Uint8Array). */
function toArrayBuffer(data: Uint8Array | string): ArrayBuffer {
  if (typeof data === "string") {
    return new TextEncoder().encode(data).buffer as ArrayBuffer;
  }
  const u8 = data as Uint8Array;
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
}

/** Comprueba si ffmpeg.wasm está cargado y listo. */
export function isFFmpegLoaded(): boolean {
  return Boolean(ffmpegInstance && ffmpegInstance.loaded);
}

// ============ METADATOS DE VÍDEO ============

export interface VideoMetadata {
  duration: number;   // segundos
  width: number;
  height: number;
  codec: string | null;
}

/** Obtiene metadatos del vídeo de forma fiable usando un elemento <video> del navegador.
 *  Esto evita parsear la salida de ffmpeg (que es frágil) y es instantáneo. */
export async function getVideoMetadata(blob: Blob): Promise<VideoMetadata> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.src = url;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      video.load();
    };

    const onLoaded = () => {
      const meta: VideoMetadata = {
        duration: video.duration || 0,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        codec: null,
      };
      cleanup();
      resolve(meta);
    };
    const onError = () => {
      cleanup();
      resolve({ duration: 0, width: 0, height: 0, codec: null });
    };

    video.onloadedmetadata = onLoaded;
    video.onerror = onError;
    // Timeout de seguridad
    setTimeout(() => {
      if (video.readyState === 0) onError();
    }, 5000);
  });
}

// ============ EXTRACCIÓN DE AUDIO ============

/** Extrae el audio de un vídeo a WAV 16kHz mono (óptimo para ASR).
 *  Devuelve el blob WAV. */
export async function extractAudio(
  blob: Blob,
  onProgress?: (ratio: number) => void
): Promise<Blob | null> {
  const ff = await loadFFmpeg();
  const inputName = "audio_input." + (blob.type.split("/")[1] || "mp4");
  const outputName = "audio_out.wav";

  const progressHandler = onProgress
    ? (e: { progress: number }) => onProgress(Math.max(0, Math.min(1, e.progress)))
    : null;
  if (progressHandler) ff.on("progress", progressHandler);

  try {
    await ff.writeFile(inputName, await fetchFile(blob));
    await ff.exec([
      "-y",
      "-i", inputName,
      "-vn",                // sin vídeo
      "-acodec", "pcm_s16le",
      "-ar", "16000",       // 16kHz
      "-ac", "1",           // mono
      outputName,
    ]);
    const data = await ff.readFile(outputName);
    return new Blob([toArrayBuffer(data)], { type: "audio/wav" });
  } catch (err) {
    console.error("extractAudio error:", err);
    return null;
  } finally {
    if (progressHandler) ff.off("progress", progressHandler);
    try {
      await ff.deleteFile(inputName);
      await ff.deleteFile(outputName);
    } catch {
      // no fatal
    }
  }
}

// ============ SEGMENTACIÓN DE AUDIO (para ASR por chunks) ============

export interface AudioSegment {
  index: number;
  startTime: number; // segundos en el audio original
  endTime: number;
  blob: Blob;
}

/** Extrae el audio y lo divide en segmentos de `segmentSeconds` segundos.
 *  Esto permite transcribir por chunks y reconstruir los timestamps.
 *  Devuelve un array de segmentos con su tiempo de inicio/fin. */
export async function extractAudioSegments(
  blob: Blob,
  segmentSeconds = 60,
  onProgress?: (ratio: number) => void
): Promise<AudioSegment[] | null> {
  const ff = await loadFFmpeg();
  const inputName = "seg_input." + (blob.type.split("/")[1] || "mp4");
  const outPattern = "seg_%03d.wav";

  const progressHandler = onProgress
    ? (e: { progress: number }) => onProgress(Math.max(0, Math.min(1, e.progress)))
    : null;
  if (progressHandler) ff.on("progress", progressHandler);

  try {
    await ff.writeFile(inputName, await fetchFile(blob));
    // -f segment segmenta el audio en trozos del tamaño indicado
    await ff.exec([
      "-y",
      "-i", inputName,
      "-vn",
      "-acodec", "pcm_s16le",
      "-ar", "16000",
      "-ac", "1",
      "-f", "segment",
      "-segment_time", String(segmentSeconds),
      outPattern,
    ]);

    // Listar los archivos generados (seg_NNN.wav)
    const files = await ff.listDir("/");
    const segFiles = files
      .filter((f) => /^seg_\d+\.wav$/.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    const segments: AudioSegment[] = [];
    for (let i = 0; i < segFiles.length; i++) {
      try {
        const data = await ff.readFile(segFiles[i].name);
        const segBlob = new Blob([toArrayBuffer(data)], { type: "audio/wav" });
        segments.push({
          index: i,
          startTime: i * segmentSeconds,
          endTime: (i + 1) * segmentSeconds,
          blob: segBlob,
        });
        // limpiar el archivo del FS virtual
        await ff.deleteFile(segFiles[i].name);
      } catch {
        // ignorar segmentos fallidos
      }
    }
    return segments;
  } catch (err) {
    console.error("extractAudioSegments error:", err);
    return null;
  } finally {
    if (progressHandler) ff.off("progress", progressHandler);
    try {
      await ff.deleteFile(inputName);
    } catch {
      // no fatal
    }
  }
}

// ============ RECORTAR + CONVERTIR A 9:16 VERTICAL ============

export interface CutVerticalOptions {
  start: number;       // segundos
  end: number;         // segundos
  width?: number;      // default 1080
  height?: number;     // default 1920
  quality?: "720p" | "1080p";
  cropMode?: "center" | "smart" | "blur"; // center = crop central, blur = fondo difuminado
  blurScale?: number;  // escala del fondo difuminado (default 1.0)
  onProgress?: (ratio: number) => void;
}

/** Recorta un fragmento del vídeo y lo convierte a 9:16 vertical.
 *  - cropMode "center": crop central escalado a 1080x1920 (puede cortar contenido)
 *  - cropMode "blur": vídeo centrado escalado al alto con fondo difuminado (estilo OpusClip)
 *  Devuelve el blob MP4 vertical. */
export async function cutClipVertical(
  blob: Blob,
  opts: CutVerticalOptions
): Promise<Blob | null> {
  const ff = await loadFFmpeg();
  const {
    start,
    end,
    width = 720,
    height = 1280,
    cropMode = "blur",
    onProgress,
  } = opts;
  const duration = Math.max(0.1, end - start);
  const inputName = "cut_input." + (blob.type.split("/")[1] || "mp4");
  const outputName = "clip_out.mp4";

  const progressHandler = onProgress
    ? (e: { progress: number }) => onProgress(Math.max(0, Math.min(1, e.progress)))
    : null;
  if (progressHandler) ff.on("progress", progressHandler);

  // Filtro según modo de crop
  let vf: string;
  if (cropMode === "center") {
    // Escalar manteniendo proporción y recortar al centro
    vf = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
  } else {
    // "blur": rellenar 9:16 con fondo difuminado + vídeo centrado escalado por alto.
    // Usamos boxblur (más ligero que gblur, evita "memory access out of bounds" en wasm).
    const fw = width;
    const fh = height;
    vf =
      `[0:v]split=2[bg][fg];` +
      `[bg]scale=${fw}:${fh}:force_original_aspect_ratio=increase,crop=${fw}:${fh},boxblur=20:1[bgblur];` +
      `[fg]scale=${fh}:-2[fgscaled];` +
      `[bgblur][fgscaled]overlay=(W-w)/2:(H-h)/2,setsar=1`;
  }

  try {
    await ff.writeFile(inputName, await fetchFile(blob));
    await ff.exec([
      "-y",
      "-ss", String(Math.max(0, start)),
      "-i", inputName,
      "-t", String(duration),
      "-vf", vf,
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-crf", "26",
      "-c:a", "aac",
      "-b:a", "128k",
      "-ar", "44100",
      "-movflags", "+faststart",
      outputName,
    ]);
    const data = await ff.readFile(outputName);
    return new Blob([toArrayBuffer(data)], { type: "video/mp4" });
  } catch (err) {
    console.error("cutClipVertical error:", err);
    return null;
  } finally {
    if (progressHandler) ff.off("progress", progressHandler);
    try {
      await ff.deleteFile(inputName);
      await ff.deleteFile(outputName);
    } catch {
      // no fatal
    }
  }
}

// ============ QUEMAR SUBTÍTULOS ============

export interface BurnSubtitlesOptions {
  srtContent: string;
  style?: {
    fontSize?: number;
    primaryColor?: string;   // ASS &HBBGGRR&
    outlineColor?: string;
    backColor?: string;
    fontName?: string;
    bold?: boolean;
    marginV?: number;
    alignment?: number;
  };
  onProgress?: (ratio: number) => void;
}

/** Quema subtítulos ASS/SSA en un clip con estilo viral (resaltado karaoke opcional).
 *  Recibe el contenido SRT/ASS y devuelve un nuevo MP4 con subtítulos embebidos. */
export async function burnSubtitles(
  clipBlob: Blob,
  opts: BurnSubtitlesOptions
): Promise<Blob | null> {
  const ff = await loadFFmpeg();
  const {
    srtContent,
    style = {},
    onProgress,
  } = opts;

  const inputName = "sub_input.mp4";
  const srtName = "subs.srt";
  const outputName = "sub_out.mp4";

  const fontSize = style.fontSize ?? 28;
  const primaryColor = style.primaryColor ?? "&H00FFFFFF&";
  const outlineColor = style.outlineColor ?? "&H00000000&";
  const backColor = style.backColor ?? "&H80000000&";
  const fontName = style.fontName ?? "sans-serif";
  const bold = style.bold !== false;
  const marginV = style.marginV ?? 120;
  const alignment = style.alignment ?? 2;

  const progressHandler = onProgress
    ? (e: { progress: number }) => onProgress(Math.max(0, Math.min(1, e.progress)))
    : null;
  if (progressHandler) ff.on("progress", progressHandler);

  // Force style para subtitles filter (formato ASS)
  const boldFlag = bold ? "1" : "0";
  const forceStyle =
    `FontName=${fontName},FontSize=${fontSize},` +
    `PrimaryColour=${primaryColor},OutlineColour=${outlineColor},` +
    `BackColour=${backColor},` +
    `Bold=${boldFlag},BorderStyle=4,Outline=2,Shadow=1,` +
    `MarginV=${marginV},Alignment=${alignment}`;

  try {
    await ff.writeFile(inputName, await fetchFile(clipBlob));
    await ff.writeFile(srtName, new TextEncoder().encode(srtContent));

    // El filter subtitles requiere la ruta del SRT dentro del FS virtual
    const vf = `subtitles=${srtName}:force_style='${forceStyle}'`;

    await ff.exec([
      "-y",
      "-i", inputName,
      "-vf", vf,
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "23",
      "-c:a", "copy",
      "-movflags", "+faststart",
      outputName,
    ]);
    const data = await ff.readFile(outputName);
    return new Blob([toArrayBuffer(data)], { type: "video/mp4" });
  } catch (err) {
    console.error("burnSubtitles error:", err);
    return null;
  } finally {
    if (progressHandler) ff.off("progress", progressHandler);
    try {
      await ff.deleteFile(inputName);
      await ff.deleteFile(srtName);
      await ff.deleteFile(outputName);
    } catch {
      // no fatal
    }
  }
}

// ============ MINIATURA ============

/** Genera una miniatura JPG de un vídeo en un instante dado.
 *  Usa un elemento <video> + canvas (más fiable que ffmpeg.wasm en el navegador).
 *  Devuelve un blob JPEG. */
export async function generateThumbnail(
  videoBlob: Blob,
  timeOffset: number,
  width = 640
): Promise<Blob | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(videoBlob);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.src = url;
    video.crossOrigin = "anonymous";

    let resolved = false;
    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      video.load();
    };
    const finish = (blob: Blob | null) => {
      if (resolved) return;
      resolved = true;
      cleanup();
      resolve(blob);
    };

    // Cuando los metadatos cargan, buscar el tiempo del frame
    video.onloadedmetadata = () => {
      const t = Math.min(Math.max(0.1, timeOffset), Math.max(0.1, video.duration - 0.1));
      video.currentTime = t;
    };

    // Cuando el frame está listo, dibujar en canvas
    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        const ratio = video.videoHeight / video.videoWidth || 16 / 9;
        canvas.width = width;
        canvas.height = Math.round(width * ratio);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => finish(blob), "image/jpeg", 0.85);
      } catch (err) {
        console.warn("generateThumbnail canvas error:", err);
        finish(null);
      }
    };

    video.onerror = () => finish(null);
    // Timeout de seguridad (5s)
    setTimeout(() => finish(null), 5000);
  });
}

// ============ PIPELINE COMPLETO DE CLIP ============

export interface RenderClipResult {
  clipBlob: Blob;
  thumbnailBlob: Blob | null;
}

/** Pipeline completo: recorta + convierte 9:16 + quema subtítulos + genera miniatura.
 *  Devuelve el blob del clip final + la miniatura.
 *  Es resiliente: si la miniatura o los subtítulos fallan, devuelve el clip recortado igual. */
export async function renderFullClip(
  sourceBlob: Blob,
  opts: {
    start: number;
    end: number;
    srtContent?: string | null;
    subtitleStyle?: BurnSubtitlesOptions["style"];
    cropMode?: "center" | "blur";
    width?: number;
    height?: number;
    onProgress?: (stage: string, ratio: number) => void;
  }
): Promise<RenderClipResult | null> {
  const { start, end, srtContent, subtitleStyle, cropMode = "blur", width, height, onProgress } = opts;

  // 1. Recortar y convertir a vertical (este paso es el crítico)
  onProgress?.("cutting", 0);
  let clipBlob = await cutClipVertical(sourceBlob, {
    start,
    end,
    cropMode,
    width,
    height,
    onProgress: (r) => onProgress?.("cutting", r),
  });
  if (!clipBlob) return null;
  onProgress?.("cutting", 1);

  // 2. Generar miniatura (no fatal si falla)
  onProgress?.("thumbnail", 0);
  let thumbnailBlob: Blob | null = null;
  try {
    const thumbTime = Math.min(1, Math.max(0.5, (end - start) / 4));
    thumbnailBlob = await generateThumbnail(clipBlob, thumbTime, 720);
  } catch (err) {
    console.warn("Thumbnail falló (no fatal):", err);
    thumbnailBlob = null;
  }
  onProgress?.("thumbnail", 1);

  // 3. Quemar subtítulos si hay (no fatal si falla: devolver clip sin subtítulos)
  if (srtContent && srtContent.trim().length > 0) {
    onProgress?.("subtitles", 0);
    try {
      const subbed = await burnSubtitles(clipBlob, {
        srtContent,
        style: subtitleStyle,
        onProgress: (r) => onProgress?.("subtitles", r),
      });
      if (subbed) {
        clipBlob = subbed;
      } else {
        console.warn("Quemar subtítulos devolvió null (no fatal): usando clip sin subtítulos quemados");
      }
    } catch (err) {
      console.warn("burnSubtitles falló (no fatal):", err);
    }
    onProgress?.("subtitles", 1);
  }

  onProgress?.("done", 1);
  return { clipBlob, thumbnailBlob };
}

/** Convierte un Blob a una data URL (base64). Útil para miniaturas en localStorage. */
export async function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("No se pudo convertir el blob a data URL"));
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
