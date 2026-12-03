import { spawn } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import { UPLOADS_DIR, ensureStorageDirs, sanitizeFilename } from "@/lib/storage";
import { randomUUID } from "crypto";

export interface DownloadResult {
  sourceFile: string; // nombre del archivo descargado
  title: string;
  thumbnail: string | null;
  duration: number;
  resolution: string | null;
  platform: string;
}

/**
 * Descarga un vídeo desde una URL usando yt-dlp (gratuito, open source).
 * Soporta YouTube, Twitch, Kick y enlaces directos a MP4.
 * Devuelve metadatos y el nombre del archivo descargado.
 */
export async function downloadVideo(opts: {
  url: string;
  outputName?: string;
}): Promise<DownloadResult | null> {
  await ensureStorageDirs();
  const { url } = opts;
  const uniqueId = randomUUID().slice(0, 8);
  const baseName = opts.outputName ?? `dl_${uniqueId}`;
  const outputPath = path.join(UPLOADS_DIR, `${baseName}.%(ext)s`);

  // Argumentos de yt-dlp
  // -f: mejor calidad hasta 1080p, MP4 preferido
  // --merge-output-format: combinar a MP4
  // --print-json: salida JSON con metadatos
  // --no-playlist: solo el vídeo, no la playlist
  const args = [
    "--no-playlist",
    "--no-warnings",
    "-f",
    "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best[height<=1080]",
    "--merge-output-format",
    "mp4",
    "-o",
    outputPath,
    "--print-json",
    url,
  ];

  return new Promise((resolve) => {
    const proc = spawn("yt-dlp", args, {
      env: { ...process.env, PATH: `${process.env.HOME}/.deno/bin:${process.env.PATH}` },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (d) => (stdout += d.toString()));
    proc.stderr.on("data", (d) => (stderr += d.toString()));

    proc.on("error", (err) => {
      console.error("yt-dlp error:", err.message);
      resolve(null);
    });

    proc.on("close", async (code) => {
      if (code !== 0) {
        console.error(`yt-dlp salió con código ${code}`);
        console.error("stderr:", stderr.slice(-500));
        resolve(null);
        return;
      }

      try {
        // yt-dlp --print-json devuelve una línea JSON
        const lines = stdout.trim().split("\n").filter(Boolean);
        const jsonLine = lines[lines.length - 1];
        const meta = JSON.parse(jsonLine);

        // El archivo descargado tendrá extensión .mp4
        const sourceFile = `${baseName}.mp4`;
        const filePath = path.join(UPLOADS_DIR, sourceFile);

        // Verificar que existe
        try {
          await fs.stat(filePath);
        } catch {
          // Intentar buscar el archivo real
          const files = await fs.readdir(UPLOADS_DIR);
          const found = files.find((f) => f.startsWith(baseName));
          if (!found) {
            resolve(null);
            return;
          }
          return resolve({
            sourceFile: found,
            title: meta.title ?? "Vídeo descargado",
            thumbnail: meta.thumbnail ?? null,
            duration: meta.duration ?? 0,
            resolution: meta.resolution ?? (meta.width ? `${meta.width}x${meta.height}` : null),
            platform: meta.extractor ?? "unknown",
          });
        }

        resolve({
          sourceFile,
          title: meta.title ?? "Vídeo descargado",
          thumbnail: meta.thumbnail ?? null,
          duration: meta.duration ?? 0,
          resolution: meta.resolution ?? (meta.width ? `${meta.width}x${meta.height}` : null),
          platform: meta.extractor_key?.toLowerCase() ?? "unknown",
        });
      } catch (err) {
        console.error("Error parseando metadatos de yt-dlp:", err);
        // Aún así, buscar el archivo descargado
        try {
          const files = await fs.readdir(UPLOADS_DIR);
          const found = files.find((f) => f.startsWith(baseName) && f.endsWith(".mp4"));
          if (found) {
            resolve({
              sourceFile: found,
              title: "Vídeo descargado",
              thumbnail: null,
              duration: 0,
              resolution: null,
              platform: "unknown",
            });
          } else {
            resolve(null);
          }
        } catch {
          resolve(null);
        }
      }
    });
  });
}

/** Descarga solo la miniatura de un vídeo desde su URL */
export async function downloadThumbnail(url: string, outputName: string): Promise<string | null> {
  await ensureStorageDirs();
  const { THUMBS_DIR } = await import("@/lib/storage");
  const thumbPath = path.join(THUMBS_DIR, `${outputName}.jpg`);

  return new Promise((resolve) => {
    const proc = spawn("yt-dlp", [
      "--no-playlist",
      "--no-warnings",
      "--write-thumbnail",
      "--skip-download",
      "--convert-thumbnails", "jpg",
      "-o", path.join(THUMBS_DIR, `${outputName}.%(ext)s`),
      url,
    ], {
      env: { ...process.env, PATH: `${process.env.HOME}/.deno/bin:${process.env.PATH}` },
      stdio: "ignore",
    });

    proc.on("error", () => resolve(null));
    proc.on("close", async (code) => {
      if (code === 0) {
        try {
          await fs.stat(thumbPath);
          resolve(`${outputName}.jpg`);
        } catch {
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });
  });
}
