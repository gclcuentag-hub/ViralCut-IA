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

/** Obtiene metadatos del vídeo sin transcodificar. Usa ffprobe embebido en ffmpeg. */
export async function getVideoMetadata(blob: Blob): Promise<VideoMetadata> {
  const ff = await loadFFmpeg();
  const inputName = "meta_input." + (blob.type.split("/")[1] || "mp4");
  await ff.writeFile(inputName, await fetchFile(blob));

  try {
    // Ejecutar ffprobe-like con show_entries (ff salida parseable)
    let stdout = "";
    const logHandler = (e: { message: string }) => {
      stdout += e.message + "\n";
    };
    ff.on("log", logHandler);
    await ff.exec([
      "-i", inputName,
      "-f", "null",
      "-",
    ]);
    ff.off("log", logHandler);

    // Parsear duration, width, height de la salida de ffmpeg
    let duration = 0;
    let width = 0;
    let height = 0;
    let codec: string | null = null;

    const durMatch = stdout.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (durMatch) {
      duration =
        parseInt(durMatch[1]) * 3600 + parseInt(durMatch[2]) * 60 + parseFloat(durMatch[3]);
    }

    const vidMatch = stdout.match(/Stream.*Video:\s*([^,]+),\s*(\d+)x(\d+)/);
    if (vidMatch) {
      codec = vidMatch[1].trim();
      width = parseInt(vidMatch[2]);
      height = parseInt(vidMatch[3]);
    }

    return { duration, width, height, codec };
  } finally {
    try {
      await ff.deleteFile(inputName);
    } catch {
      // no fatal
    }
  }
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
    width = 1080,
    height = 1920,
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
    // "blur": rellenar 9:16 con fondo difuminado + vídeo centrado escalado por alto
    // Escala el vídeo al alto del target (1920), manteniendo ratio
    // El fondo se hace con el mismo vídeo escalado al ancho (1080) y con blur
    const fw = width;
    const fh = height;
    vf =
      `[0:v]split=2[bg][fg];` +
      `[bg]scale=${fw}:${fh}:force_original_aspect_ratio=increase,crop=${fw}:${fh},gblur=sigma=20[bgblur];` +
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
      "-preset", "veryfast",
      "-crf", "23",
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

/** Genera una miniatura JPG de un clip en un instante dado.
 *  Devuelve un blob JPEG. */
export async function generateThumbnail(
  videoBlob: Blob,
  timeOffset: number,
  width = 640
): Promise<Blob | null> {
  const ff = await loadFFmpeg();
  const inputName = "thumb_input." + (videoBlob.type.split("/")[1] || "mp4");
  const outputName = "thumb_out.jpg";

  try {
    await ff.writeFile(inputName, await fetchFile(videoBlob));
    await ff.exec([
      "-y",
      "-ss", String(Math.max(0, timeOffset)),
      "-i", inputName,
      "-frames:v", "1",
      "-vf", `scale=${width}:-2`,
      "-q:v", "3",
      outputName,
    ]);
    const data = await ff.readFile(outputName);
    return new Blob([toArrayBuffer(data)], { type: "image/jpeg" });
  } catch (err) {
    console.error("generateThumbnail error:", err);
    return null;
  } finally {
    try {
      await ff.deleteFile(inputName);
      await ff.deleteFile(outputName);
    } catch {
      // no fatal
    }
  }
}

// ============ PIPELINE COMPLETO DE CLIP ============

export interface RenderClipResult {
  clipBlob: Blob;
  thumbnailBlob: Blob | null;
}

/** Pipeline completo: recorta + convierte 9:16 + quema subtítulos + genera miniatura.
 *  Devuelve el blob del clip final + la miniatura. */
export async function renderFullClip(
  sourceBlob: Blob,
  opts: {
    start: number;
    end: number;
    srtContent?: string | null;
    subtitleStyle?: BurnSubtitlesOptions["style"];
    cropMode?: "center" | "blur";
    onProgress?: (stage: string, ratio: number) => void;
  }
): Promise<RenderClipResult | null> {
  const { start, end, srtContent, subtitleStyle, cropMode = "blur", onProgress } = opts;

  // 1. Recortar y convertir a vertical
  onProgress?.("cutting", 0);
  let clipBlob = await cutClipVertical(sourceBlob, {
    start,
    end,
    cropMode,
    onProgress: (r) => onProgress?.("cutting", r),
  });
  if (!clipBlob) return null;

  // 2. Generar miniatura (del clip vertical ya cortado)
  onProgress?.("thumbnail", 0);
  const thumbTime = Math.min(1, Math.max(0.5, (end - start) / 4));
  const thumbnailBlob = await generateThumbnail(clipBlob, thumbTime, 720);

  // 3. Quemar subtítulos si hay
  if (srtContent && srtContent.trim().length > 0) {
    onProgress?.("subtitles", 0);
    const subbed = await burnSubtitles(clipBlob, {
      srtContent,
      style: subtitleStyle,
      onProgress: (r) => onProgress?.("subtitles", r),
    });
    if (subbed) {
      clipBlob = subbed;
    }
  }

  onProgress?.("done", 1);
  return { clipBlob, thumbnailBlob };
}
