import { NextRequest, NextResponse } from "next/server";
import { Ytdl, chooseFormat, type VideoInfo, type VideoFormat } from "@distube/ytdl-core";

export const runtime = "nodejs";
export const maxDuration = 300; // 5 minutos máx (Vercel Pro); hobby = 60s

interface DownloadBody {
  url: string;
  /** Calidad máxima deseada (altura en px). Default 720. */
  quality?: number;
}

/**
 * GET /api/download?stream=URL
 * Proxy de descarga: descarga el vídeo desde una URL y lo reenvía al cliente.
 * Esto evita problemas de CORS y User-Agent en el navegador.
 * El cliente usa esta ruta como fallback cuando la descarga directa falla.
 *
 * El stream se reenvía en chunks (no se carga todo en memoria).
 */
export async function GET(req: NextRequest) {
  const streamUrl = req.nextUrl.searchParams.get("stream");
  if (!streamUrl) {
    return NextResponse.json({
      ok: true,
      service: "download",
      description: "Descarga de vídeos desde YouTube/Twitch/Kick o enlaces directos. POST con {url, quality?} o GET ?stream=URL.",
    });
  }

  try {
    // Descargar el stream desde el servidor (con User-Agent correcto) y reenviarlo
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

    // Reenviar el stream con los headers correctos
    const headers = new Headers();
    headers.set("Content-Type", upstream.headers.get("content-type") ?? "video/mp4");
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cache-Control", "no-cache");

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Error en proxy de descarga: ${message}` },
      { status: 500 }
    );
  }
}

/** POST: resolver URL → metadatos + streamUrl (cliente decide si usar proxy o directo) */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as DownloadBody;
    const url = body.url?.trim();
    const quality = body.quality ?? 720;

    if (!url) {
      return NextResponse.json({ error: "Falta la URL del vídeo." }, { status: 400 });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return NextResponse.json({ error: "URL no válida." }, { status: 400 });
    }

    const host = parsedUrl.hostname.replace(/^www\./, "");

    // ===== YouTube =====
    if (host.endsWith("youtube.com") || host.endsWith("youtu.be") || host.endsWith("m.youtube.com")) {
      return await downloadYouTube(url, quality);
    }

    // ===== Enlaces directos a archivo de vídeo =====
    if (/\.(mp4|mov|mkv|webm|m4v)(\?|$)/i.test(parsedUrl.pathname)) {
      return await downloadDirect(url);
    }

    // ===== Twitch / Kick / otros: intentar fetch directo =====
    return await downloadDirect(url);
  } catch (err) {
    console.error("[/api/download] Error:", err);
    const message = err instanceof Error ? err.message : "Error desconocido";
    return NextResponse.json(
      { error: `No se pudo descargar el vídeo: ${message}` },
      { status: 500 }
    );
  }
}

// ============ YouTube ============

async function downloadYouTube(url: string, quality: number): Promise<NextResponse> {
  let info: VideoInfo;
  try {
    const ytdl = new Ytdl();
    info = await ytdl.getInfo(url);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        error: `No se pudo obtener info de YouTube: ${message}. Puede que el vídeo sea privado, esté restringido o YouTube esté bloqueando la descarga.`,
      },
      { status: 502 }
    );
  }

  const title = info.videoDetails.title;
  const thumbnail =
    info.videoDetails.thumbnails?.[info.videoDetails.thumbnails.length - 1]?.url ?? null;
  const duration = parseInt(String(info.videoDetails.lengthSeconds), 10) || 0;
  const author = info.videoDetails.author?.name ?? null;

  // Filtrar formatos con video+audio, mp4, altura <= quality
  const formats = info.formats.filter(
    (f: VideoFormat) =>
      f.hasVideo &&
      f.hasAudio &&
      f.container === "mp4" &&
      (f.height ?? 0) <= quality
  );

  let chosenFormat: VideoFormat | undefined;
  if (formats.length > 0) {
    chosenFormat = formats.reduce((best: VideoFormat, f: VideoFormat) =>
      (f.height ?? 0) > (best.height ?? 0) ? f : best
    );
  } else {
    const fallback = info.formats.filter((f: VideoFormat) => f.hasVideo && f.hasAudio);
    if (fallback.length > 0) {
      chosenFormat = fallback.reduce((best: VideoFormat, f: VideoFormat) =>
        (f.height ?? 0) < (best.height ?? 0) ? f : best
      );
    }
  }

  // Si no hay combinado, usar chooseFormat con quality
  if (!chosenFormat) {
    try {
      chosenFormat = chooseFormat(info.formats, { quality: "highest", filter: "audioandvideo" as never }) as VideoFormat;
    } catch {
      // último recurso
    }
  }

  if (!chosenFormat || !chosenFormat.url) {
    return NextResponse.json(
      {
        error: "No se encontró un formato de vídeo descargable. Prueba con otro vídeo.",
        info: { title, duration, thumbnail },
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    platform: "youtube",
    title,
    thumbnail,
    duration,
    author,
    streamUrl: chosenFormat.url,
    mimeType: chosenFormat.mimeType ?? "video/mp4",
    height: chosenFormat.height ?? 0,
    width: chosenFormat.width ?? 0,
  });
}

// ============ Enlace directo MP4 ============

async function downloadDirect(url: string): Promise<NextResponse> {
  try {
    // Estrategia: usar fetch con signal para cancelar tras recibir los headers.
    // No descargamos el body (podría ser de varios MB).
    // Muchos CDNs rechazan HEAD sin User-Agent, así que usamos GET con Range: bytes=0-0
    // y abortamos inmediatamente tras recibir los headers.

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    let res: Response;
    try {
      res = await fetch(url, {
        method: "GET",
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Range: "bytes=0-0",
        },
        redirect: "follow",
        signal: controller.signal,
      });
    } catch {
      // Si falla con Range, intentar HEAD normal
      clearTimeout(timeoutId);
      const c2 = new AbortController();
      const t2 = setTimeout(() => c2.abort(), 8000);
      try {
        res = await fetch(url, {
          method: "HEAD",
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
          redirect: "follow",
          signal: c2.signal,
        });
      } finally {
        clearTimeout(t2);
      }
    }
    clearTimeout(timeoutId);

    // Leer headers inmediatamente y cerrar el body
    const contentType = res.headers.get("content-type") ?? "video/mp4";
    const contentLength = parseInt(res.headers.get("content-length") ?? "0", 10);
    const acceptsRanges = res.headers.get("accept-ranges") === "bytes" || res.status === 206;

    // Cerrar el body para liberar la conexión
    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }

    // Validar content-type o extensión de la URL
    const isVideo =
      contentType.startsWith("video/") ||
      contentType.startsWith("application/octet-stream") ||
      contentType.includes("mp4") ||
      contentType.includes("webm") ||
      contentType.includes("matroska");

    const urlLower = url.toLowerCase();
    const hasVideoExtension = /\.(mp4|webm|mov|mkv|m4v)(\?|$)/.test(urlLower);

    if (!isVideo && !hasVideoExtension) {
      return NextResponse.json(
        {
          error: `El enlace no devuelve un archivo de vídeo (Content-Type: ${contentType}). Verifica que la URL apunte directamente a un .mp4, .webm, .mov o .mkv público.`,
        },
        { status: 502 }
      );
    }

    // Determinar mimeType real basado en la extensión si el servidor no lo dio
    const finalMime =
      contentType.startsWith("video/") || contentType.includes("mp4")
        ? "video/mp4"
        : hasVideoExtension
          ? (urlLower.includes(".webm") ? "video/webm"
            : urlLower.includes(".mov") ? "video/quicktime"
            : urlLower.includes(".mkv") ? "video/x-matroska"
            : "video/mp4")
          : contentType;

    return NextResponse.json({
      platform: "direct",
      title: decodeURIComponent(url.split("/").pop() ?? "video").split("?")[0],
      thumbnail: null,
      duration: 0,
      author: null,
      streamUrl: url,
      mimeType: finalMime,
      size: contentLength,
      acceptsRanges,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        error: `No se pudo acceder al enlace directo: ${message}. Puede que el servidor no permita descargas desde otros orígenes (CORS) o que la URL no sea válida.`,
      },
      { status: 502 }
    );
  }
}
