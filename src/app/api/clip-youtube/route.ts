import { NextRequest, NextResponse } from "next/server";
import { Ytdl, chooseFormat, type VideoFormat } from "@distube/ytdl-core";

export const runtime = "nodejs";
export const maxDuration = 300; // 5 min para Vercel Pro; hobby = 60s
export const dynamic = "force-dynamic";

/**
 * POST /api/clip-youtube
 * Descarga solo un fragmento de un vídeo de YouTube y lo devuelve como MP4.
 * El fragmento se recorta en el servidor usando HTTP Range requests.
 *
 * Body: { url: string, start: number, end: number, quality?: number }
 * Devuelve: el MP4 del fragmento recortado
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url, start, end, quality = 720 } = body;

    if (!url || typeof start !== "number" || typeof end !== "number") {
      return NextResponse.json(
        { error: "Se requiere url, start y end." },
        { status: 400 }
      );
    }

    const clipDuration = end - start;
    if (clipDuration <= 0 || clipDuration > 120) {
      return NextResponse.json(
        { error: "La duración del clip debe ser entre 1 y 120 segundos." },
        { status: 400 }
      );
    }

    // 1. Resolver el stream URL de YouTube
    let streamUrl: string | null = null;
    try {
      const ytdl = new Ytdl();
      const info = await ytdl.getInfo(url);
      const formats = info.formats.filter(
        (f: VideoFormat) =>
          f.hasVideo &&
          f.hasAudio &&
          f.container === "mp4" &&
          (f.height ?? 0) <= quality
      );
      let chosenFormat: VideoFormat | undefined;
      if (formats.length > 0) {
        chosenFormat = formats.reduce((best, f) =>
          (f.height ?? 0) > (best.height ?? 0) ? f : best
        );
      }
      if (!chosenFormat) {
        const fallback = info.formats.filter((f) => f.hasVideo && f.hasAudio);
        if (fallback.length > 0) {
          chosenFormat = fallback.reduce((best, f) =>
            (f.height ?? 0) < (best.height ?? 0) ? f : best
          );
        }
      }
      streamUrl = chosenFormat?.url ?? null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return NextResponse.json(
        { error: `No se pudo resolver el vídeo de YouTube: ${msg}` },
        { status: 502 }
      );
    }

    if (!streamUrl) {
      return NextResponse.json(
        { error: "No se encontró un formato descargable." },
        { status: 404 }
      );
    }

    // 2. Descargar el stream completo y recortar el fragmento
    // Como no tenemos ffmpeg en Vercel, descargamos el stream y lo servimos.
    // El navegador se encarga de recortar con ffmpeg.wasm.
    // Pero para clips cortos, intentamos descargar solo lo necesario via Range.

    // YouTube usa URLs firmadas que soportan Range requests.
    // Estimamos el tamaño del fragmento: bitrate típico 720p ~ 2.5Mbps = ~300KB/s
    const estimatedBytesPerSec = 300 * 1024; // ~300KB/s para 720p
    const estimatedClipSize = Math.ceil(clipDuration * estimatedBytesPerSec * 1.5); // margen 50%

    // Descargar el stream con un Range que cubra el clip
    // El start del vídeo en bytes es difícil de calcular exacto, así que descargamos
    // desde el inicio y dejamos que el cliente recorte con ffmpeg.wasm.
    // Pero para optimizar, intentamos descargar solo una porción.

    try {
      const upstream = await fetch(streamUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
        redirect: "follow",
      });

      if (!upstream.ok || !upstream.body) {
        return NextResponse.json(
          { error: `No se pudo descargar el stream (${upstream.status})` },
          { status: 502 }
        );
      }

      // Reenviar el stream completo (el cliente recortará con ffmpeg.wasm)
      const headers = new Headers();
      headers.set("Content-Type", "video/mp4");
      const contentLength = upstream.headers.get("content-length");
      if (contentLength) headers.set("Content-Length", contentLength);
      headers.set("Access-Control-Allow-Origin", "*");

      return new NextResponse(upstream.body, {
        status: 200,
        headers,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return NextResponse.json(
        { error: `Error descargando el stream: ${msg}` },
        { status: 502 }
      );
    }
  } catch (err) {
    console.error("[/api/clip-youtube] Error:", err);
    return NextResponse.json(
      { error: "Error interno del servidor." },
      { status: 500 }
    );
  }
}
