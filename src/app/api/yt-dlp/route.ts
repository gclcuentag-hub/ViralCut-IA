import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/yt-dlp
 * Descarga un vídeo de YouTube usando yt-dlp (Python).
 * Solo funciona en local (IP residencial). En Vercel YouTube bloquea.
 *
 * Body: { url: string, quality?: number }
 * Devuelve: { ok: true, file: ArrayBuffer, title, duration }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url, quality = 720 } = body;

    if (!url) {
      return NextResponse.json({ error: "Falta la URL." }, { status: 400 });
    }

    const downloadDir = path.join(process.cwd(), "storage", "downloads");
    await fs.mkdir(downloadDir, { recursive: true });

    const fileId = randomUUID().slice(0, 8);
    const outputPath = path.join(downloadDir, `${fileId}.mp4`);
    const scriptPath = path.join(process.cwd(), "scripts", "yt_download.py");

    // Ejecutar yt-dlp via Python
    const result = await new Promise<{ ok: boolean; file?: string; title?: string; duration?: number; error?: string }>((resolve) => {
      const proc = spawn("python3", [scriptPath, url, outputPath, String(quality)], {
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";
      proc.stdout.on("data", (d) => (stdout += d.toString()));
      proc.stderr.on("data", (d) => (stderr += d.toString()));

      proc.on("error", (err) => {
        resolve({ ok: false, error: `No se pudo ejecutar yt-dlp: ${err.message}. ¿Está instalado?` });
      });

      proc.on("close", (code) => {
        try {
          const data = JSON.parse(stdout.trim());
          if (data.ok) {
            resolve(data);
          } else {
            resolve({ ok: false, error: data.error || `yt-dlp salió con código ${code}` });
          }
        } catch {
          resolve({ ok: false, error: `yt-dlp falló: ${stderr.slice(0, 200)}` });
        }
      });
    });

    if (!result.ok || !result.file) {
      return NextResponse.json(
        { error: result.error || "Descarga fallida" },
        { status: 502 }
      );
    }

    // Leer el archivo y devolverlo
    const fileBuffer = await fs.readFile(result.file);

    // Eliminar el archivo temporal
    try {
      await fs.unlink(result.file);
    } catch {
      // no fatal
    }

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(fileBuffer.length),
        "X-Title": encodeURIComponent(result.title || "Vídeo"),
        "X-Duration": String(result.duration || 0),
      },
    });
  } catch (err) {
    console.error("[/api/yt-dlp] Error:", err);
    return NextResponse.json(
      { error: "Error interno del servidor." },
      { status: 500 }
    );
  }
}

export function GET() {
  return NextResponse.json({
    ok: true,
    service: "yt-dlp",
    description: "Descarga vídeos de YouTube usando yt-dlp. Solo funciona en local.",
  });
}
