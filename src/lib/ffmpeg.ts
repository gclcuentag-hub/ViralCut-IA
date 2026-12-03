import { spawn } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import { THUMBS_DIR, CLIPS_DIR, UPLOADS_DIR, ensureStorageDirs } from "@/lib/storage";

/** Genera una miniatura JPG de un vídeo en un instante dado usando FFmpeg.
 *  Devuelve la ruta relativa (nombre de archivo) dentro de storage/thumbnails.
 */
export async function generateThumbnail(opts: {
  videoPath: string; // ruta absoluta al vídeo
  timeOffset: number; // segundos
  outputName: string; // nombre base sin extensión
  width?: number; // ancho objetivo (default 640)
}): Promise<string | null> {
  await ensureStorageDirs();
  const { videoPath, timeOffset, outputName, width = 640 } = opts;
  const thumbFile = `${outputName}.jpg`;
  const thumbPath = path.join(THUMBS_DIR, thumbFile);

  const args = [
    "-y",
    "-ss", String(Math.max(0, timeOffset)),
    "-i", videoPath,
    "-frames:v", "1",
    "-vf", `scale=${width}:-2`,
    "-q:v", "3",
    thumbPath,
  ];

  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", args, { stdio: "ignore" });
    proc.on("error", (err) => {
      console.error("FFmpeg error:", err.message);
      resolve(null);
    });
    proc.on("close", async (code) => {
      if (code === 0) {
        // Verificar que el archivo existe y tiene tamaño razonable
        try {
          const stat = await fs.stat(thumbPath);
          if (stat.size > 0) {
            resolve(thumbFile);
          } else {
            resolve(null);
          }
        } catch {
          resolve(null);
        }
      } else {
        console.error(`FFmpeg salió con código ${code}`);
        resolve(null);
      }
    });
  });
}

/** Obtiene la duración de un vídeo en segundos usando ffprobe */
export async function getVideoDuration(videoPath: string): Promise<number> {
  return new Promise((resolve) => {
    const proc = spawn("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      videoPath,
    ]);
    let out = "";
    proc.stdout.on("data", (d) => (out += d.toString()));
    proc.on("error", () => resolve(0));
    proc.on("close", () => {
      const dur = parseFloat(out.trim());
      resolve(isNaN(dur) ? 0 : dur);
    });
  });
}

/** Obtiene la resolución de un vídeo (ej. "1920x1080") */
export async function getVideoResolution(videoPath: string): Promise<string | null> {
  return new Promise((resolve) => {
    const proc = spawn("ffprobe", [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=width,height",
      "-of", "csv=s=x:p=0",
      videoPath,
    ]);
    let out = "";
    proc.stdout.on("data", (d) => (out += d.toString()));
    proc.on("error", () => resolve(null));
    proc.on("close", () => {
      const res = out.trim();
      resolve(res || null);
    });
  });
}

/** Extrae el audio de un vídeo a WAV 16kHz mono (formato óptimo para Whisper).
 *  Devuelve la ruta absoluta al archivo WAV temporal.
 */
export async function extractAudio(opts: {
  videoPath: string;
  outputName: string; // nombre base sin extensión
}): Promise<string | null> {
  await ensureStorageDirs();
  const { videoPath, outputName } = opts;
  const audioPath = path.join(UPLOADS_DIR, `${outputName}.wav`);

  const args = [
    "-y",
    "-i", videoPath,
    "-vn",              // sin vídeo
    "-acodec", "pcm_s16le",
    "-ar", "16000",     // 16kHz
    "-ac", "1",         // mono
    audioPath,
  ];

  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", args, { stdio: "ignore" });
    proc.on("error", (err) => {
      console.error("FFmpeg extractAudio error:", err.message);
      resolve(null);
    });
    proc.on("close", async (code) => {
      if (code === 0) {
        try {
          const stat = await fs.stat(audioPath);
          resolve(stat.size > 0 ? audioPath : null);
        } catch {
          resolve(null);
        }
      } else {
        console.error(`FFmpeg extractAudio salió con código ${code}`);
        resolve(null);
      }
    });
  });
}

/** Recorta un clip de un vídeo fuente y lo convierte a 9:16 vertical (1080x1920).
 *  - Recorta el fragmento entre start y end (segundos).
 *  - Escala y recorta a 1080x1920 (centrado por defecto).
 *  - Devuelve el nombre del archivo generado en storage/clips.
 */
export async function cutClipVertical(opts: {
  videoPath: string;
  start: number; // segundos
  end: number;   // segundos
  outputName: string; // nombre base sin extensión
  width?: number;  // ancho objetivo (default 1080)
  height?: number; // alto objetivo (default 1920)
}): Promise<string | null> {
  await ensureStorageDirs();
  const { videoPath, start, end, outputName, width = 1080, height = 1920 } = opts;
  const clipFile = `${outputName}.mp4`;
  const clipPath = path.join(CLIPS_DIR, clipFile);
  const duration = Math.max(0.1, end - start);

  // Filtro: escalar manteniendo proporción y recortar al centro al tamaño vertical
  const vf = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;

  const args = [
    "-y",
    "-ss", String(Math.max(0, start)),  // seek rápido
    "-i", videoPath,
    "-t", String(duration),
    "-vf", vf,
    "-c:v", "libx264",
    "-preset", "fast",
    "-crf", "23",
    "-c:a", "aac",
    "-b:a", "128k",
    "-movflags", "+faststart",
    clipPath,
  ];

  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", args, { stdio: "ignore" });
    proc.on("error", (err) => {
      console.error("FFmpeg cutClip error:", err.message);
      resolve(null);
    });
    proc.on("close", async (code) => {
      if (code === 0) {
        try {
          const stat = await fs.stat(clipPath);
          resolve(stat.size > 0 ? clipFile : null);
        } catch {
          resolve(null);
        }
      } else {
        console.error(`FFmpeg cutClip salió con código ${code}`);
        resolve(null);
      }
    });
  });
}

/** Recorta un clip conservando la proporción original (sin convertir a 9:16).
 *  Útil cuando el usuario quiere el formato original.
 */
export async function cutClipOriginal(opts: {
  videoPath: string;
  start: number;
  end: number;
  outputName: string;
}): Promise<string | null> {
  await ensureStorageDirs();
  const { videoPath, start, end, outputName } = opts;
  const clipFile = `${outputName}.mp4`;
  const clipPath = path.join(CLIPS_DIR, clipFile);
  const duration = Math.max(0.1, end - start);

  const args = [
    "-y",
    "-ss", String(Math.max(0, start)),
    "-i", videoPath,
    "-t", String(duration),
    "-c:v", "libx264",
    "-preset", "fast",
    "-crf", "23",
    "-c:a", "aac",
    "-b:a", "128k",
    "-movflags", "+faststart",
    clipPath,
  ];

  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", args, { stdio: "ignore" });
    proc.on("error", () => resolve(null));
    proc.on("close", async (code) => {
      if (code === 0) {
        try {
          const stat = await fs.stat(clipPath);
          resolve(stat.size > 0 ? clipFile : null);
        } catch {
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });
  });
}

/** Recorta un clip a 9:16 siguiendo un rostro detectado (crop inteligente).
 *  Si faceData contiene rostros, centra el crop en el rostro más grande
 *  del rango temporal del clip. Si no, usa el centro.
 */
export async function cutClipWithFaceTracking(opts: {
  videoPath: string;
  start: number;
  end: number;
  outputName: string;
  faceData?: { faces: Array<{ time: number; x: number; y: number; w: number; h: number }>; width: number; height: number };
  width?: number;
  height?: number;
}): Promise<string | null> {
  await ensureStorageDirs();
  const {
    videoPath,
    start,
    end,
    outputName,
    faceData,
    width = 1080,
    height = 1920,
  } = opts;
  const clipFile = `${outputName}.mp4`;
  const clipPath = path.join(CLIPS_DIR, clipFile);
  const duration = Math.max(0.1, end - start);

  // Calcular el centro del crop basado en rostros detectados en el rango
  let cropX = 0;
  let cropY = 0;
  let sourceW = 0;
  let sourceH = 0;

  if (faceData && faceData.faces.length > 0) {
    sourceW = faceData.width;
    sourceH = faceData.height;
    // Filtrar rostros en el rango temporal del clip
    const inRange = faceData.faces.filter(
      (f) => f.time >= start && f.time <= end
    );
    if (inRange.length > 0) {
      // Tomar el rostro más grande (más prominente)
      const biggest = inRange.reduce((a, b) =>
        a.w * a.h > b.w * b.h ? a : b
      );
      // Centro del rostro
      const faceCenterX = biggest.x + biggest.w / 2;
      const faceCenterY = biggest.y + biggest.h / 2;
      // Calcular el rectángulo de crop 9:16 alrededor del rostro
      const cropW = Math.min(sourceW, sourceH * (width / height));
      const cropH = cropW * (height / width);
      cropX = Math.max(0, Math.min(sourceW - cropW, faceCenterX - cropW / 2));
      cropY = Math.max(0, Math.min(sourceH - cropH, faceCenterY - cropH / 2));
    }
  }

  // Construir el filtro de crop
  let vf: string;
  if (faceData && sourceW > 0) {
    const cropW = Math.min(sourceW, sourceH * (width / height));
    const cropH = cropW * (height / width);
    vf = `crop=${Math.round(cropW)}:${Math.round(cropH)}:${Math.round(cropX)}:${Math.round(cropY)},scale=${width}:${height}`;
  } else {
    // Sin datos de rostros: crop central estándar
    vf = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
  }

  const args = [
    "-y",
    "-ss", String(Math.max(0, start)),
    "-i", videoPath,
    "-t", String(duration),
    "-vf", vf,
    "-c:v", "libx264",
    "-preset", "fast",
    "-crf", "23",
    "-c:a", "aac",
    "-b:a", "128k",
    "-movflags", "+faststart",
    clipPath,
  ];

  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", args, { stdio: "ignore" });
    proc.on("error", () => resolve(null));
    proc.on("close", async (code) => {
      if (code === 0) {
        try {
          const stat = await fs.stat(clipPath);
          resolve(stat.size > 0 ? clipFile : null);
        } catch {
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });
  });
}

/** Genera un archivo de subtítulos SRT a partir de cues. */
export function generateSRT(
  cues: Array<{ start: number; end: number; text: string }>,
  offset = 0
): string {
  const formatTime = (s: number) => {
    const ms = Math.floor((s % 1) * 1000);
    const totalSec = Math.floor(s);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const sec = totalSec % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  };

  return cues
    .map((cue, i) => {
      const start = cue.start + offset;
      const end = cue.end + offset;
      return `${i + 1}\n${formatTime(start)} --> ${formatTime(end)}\n${cue.text}\n`;
    })
    .join("\n");
}

/** Renderiza un clip con subtítulos quemados (hardcoded) usando FFmpeg.
 *  Toma un clip ya recortado y le quema los subtítulos SRT encima.
 */
export async function burnSubtitlesIntoClip(opts: {
  clipPath: string; // ruta absoluta al clip recortado
  srtPath: string; // ruta absoluta al SRT
  outputName: string;
  subtitleStyle?: {
    fontSize?: number;
    color?: string;
    boxColor?: string;
    position?: number; // 0=arriba, 1=centro, 2=abajo (default)
  };
}): Promise<string | null> {
  await ensureStorageDirs();
  const {
    clipPath,
    srtPath,
    outputName,
    subtitleStyle = {},
  } = opts;
  const outputFile = `${outputName}.mp4`;
  const outputPath = path.join(CLIPS_DIR, outputFile);

  const fontSize = subtitleStyle.fontSize ?? 24;
  const color = subtitleStyle.color ?? "&HFFFFFF&"; // blanco en ASS hex (BGR)
  const boxColor = subtitleStyle.boxColor ?? "&H80000000&"; // negro semitransparente
  const marginV = subtitleStyle.position === 0
    ? 60
    : subtitleStyle.position === 1
      ? 400
      : 80;

  // Filtro de subtítulos con estilo
  const forceStyle = `FontSize=${fontSize},PrimaryColour=${color},BackColour=${boxColor},Outline=1,Shadow=0,BorderStyle=4,MarginV=${marginV},Alignment=2`;
  const vf = `subtitles='${srtPath.replace(/'/g, "\\'")}':force_style='${forceStyle}'`;

  const args = [
    "-y",
    "-i", clipPath,
    "-vf", vf,
    "-c:v", "libx264",
    "-preset", "fast",
    "-crf", "23",
    "-c:a", "copy",
    "-movflags", "+faststart",
    outputPath,
  ];

  return new Promise((resolve) => {
    const proc = spawn("ffmpeg", args, { stdio: "ignore" });
    proc.on("error", () => resolve(null));
    proc.on("close", async (code) => {
      if (code === 0) {
        try {
          const stat = await fs.stat(outputPath);
          resolve(stat.size > 0 ? outputFile : null);
        } catch {
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });
  });
}
