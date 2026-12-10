import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/youtube-download
 * Intenta resolver un stream de YouTube usando múltiples métodos.
 * Si funciona, devuelve streamUrl para que el navegador descargue el clip.
 * Si falla, devuelve info para que la app ofrezca alternativas.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url, quality = 720 } = body;

    if (!url) {
      return NextResponse.json({ error: "Falta la URL." }, { status: 400 });
    }

    const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
    if (!match) {
      return NextResponse.json({ error: "URL de YouTube no válida." }, { status: 400 });
    }
    const videoId = match[1];

    let title = `Vídeo ${videoId}`;
    let thumbnail = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
    let duration = 0;

    // oEmbed para metadatos
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=https://youtu.be/${videoId}&format=json`
      );
      if (oembedRes.ok) {
        const meta = await oembedRes.json();
        title = meta.title || title;
        thumbnail = meta.thumbnail || thumbnail;
      }
    } catch {
      // no fatal
    }

    // Método 1: ytdl-core
    let streamUrl: string | null = null;
    try {
      const ytdlModule = await import("@distube/ytdl-core");
      const Ytdl = ytdlModule.Ytdl;
      const ytdl = new Ytdl();
      const info = await ytdl.getInfo(url);
      title = info.videoDetails.title || title;
      duration = parseInt(String(info.videoDetails.lengthSeconds), 10) || 0;
      thumbnail = info.videoDetails.thumbnails?.[0]?.url ?? thumbnail;

      const formats = info.formats.filter(
        (f: any) =>
          f.hasVideo &&
          f.hasAudio &&
          f.container === "mp4" &&
          (f.height ?? 0) <= quality
      );
      if (formats.length > 0) {
        const best = formats.reduce((a: any, b: any) =>
          (b.height ?? 0) > (a.height ?? 0) ? b : a
        );
        streamUrl = best.url ?? null;
      }
    } catch {
      // falló
    }

    if (streamUrl) {
      return NextResponse.json({
        success: true,
        streamUrl,
        title,
        thumbnail,
        duration,
        videoId,
      });
    }

    // YouTube bloquea la descarga
    return NextResponse.json({
      success: false,
      error: "YouTube bloquea la descarga desde este servidor.",
      title,
      thumbnail,
      duration,
      videoId,
      manual: true,
    });
  } catch (err) {
    console.error("[/api/youtube-download] Error:", err);
    return NextResponse.json(
      { error: "Error interno del servidor." },
      { status: 500 }
    );
  }
}
