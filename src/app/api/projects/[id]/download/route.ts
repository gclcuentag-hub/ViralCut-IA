import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { downloadVideo } from "@/lib/downloader";
import { generateThumbnail, getVideoDuration, getVideoResolution } from "@/lib/ffmpeg";
import {
  extractYouTubeId,
  fetchYouTubeMetadata,
  youtubeThumbnail,
} from "@/lib/youtube";
import path from "path";
import { UPLOADS_DIR } from "@/lib/storage";

export const maxDuration = 300;

/**
 * POST /api/projects/[id]/download
 * Descarga el vídeo desde la URL.
 *  - Para YouTube: usa oEmbed para metadatos + thumbnail, NO descarga el archivo
 *    (YouTube bloquea descargas desde servidores cloud). El vídeo se previsualiza
 *    mediante el reproductor embebido de YouTube.
 *  - Para otras URLs: intenta descargar con yt-dlp.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const project = await db.project.findUnique({ where: { id } });
    if (!project) {
      return NextResponse.json(
        { error: "Proyecto no encontrado." },
        { status: 404 }
      );
    }

    if (!project.sourceUrl) {
      return NextResponse.json(
        { error: "Este proyecto no tiene URL para descargar." },
        { status: 400 }
      );
    }

    if (project.sourceFile) {
      return NextResponse.json({
        ok: true,
        alreadyDownloaded: true,
        sourceFile: project.sourceFile,
      });
    }

    const url = project.sourceUrl;
    const ytId = extractYouTubeId(url);

    // ===== YouTube: usar embed, no descargar =====
    if (ytId) {
      const meta = await fetchYouTubeMetadata(url);
      const thumbnail = youtubeThumbnail(ytId, "max");

      // Guardar el ID de YouTube en analysisConfig para que el cliente lo use
      const existingConfig = project.analysisConfig
        ? JSON.parse(project.analysisConfig)
        : {};
      existingConfig.youtubeId = ytId;

      await db.project.update({
        where: { id },
        data: {
          title:
            project.title === "Vídeo sin título" && meta?.title
              ? meta.title
              : project.title,
          thumbnailUrl: thumbnail,
          analysisConfig: JSON.stringify(existingConfig),
          // La duración se obtendrá en el cliente via YouTube IFrame API
          duration: project.duration || 0,
        },
      });

      return NextResponse.json({
        ok: true,
        youtubeId: ytId,
        title: meta?.title ?? project.title,
        thumbnail,
        embedMode: true,
        duration: project.duration || 0,
      });
    }

    // ===== Otras URLs: intentar descargar con yt-dlp =====
    const result = await downloadVideo({ url });

    if (!result) {
      return NextResponse.json(
        {
          error:
            "No se pudo descargar el vídeo. La plataforma puede bloquear descargas desde servidores cloud. Prueba a subir el archivo manualmente.",
        },
        { status: 502 }
      );
    }

    // Obtener metadatos reales con FFmpeg
    const videoPath = path.join(UPLOADS_DIR, result.sourceFile);
    let duration = result.duration;
    let resolution = result.resolution;
    let thumbnail = result.thumbnail;

    try {
      duration = (await getVideoDuration(videoPath)) || duration;
      resolution = (await getVideoResolution(videoPath)) || resolution;
    } catch {
      // usar los de yt-dlp
    }

    // Generar miniatura local con FFmpeg si no hay
    if (!thumbnail) {
      thumbnail = await generateThumbnail({
        videoPath,
        timeOffset: duration > 5 ? 1 : 0.5,
        outputName: `${id}_thumb`,
        width: 640,
      });
    }

    // Actualizar el proyecto
    await db.project.update({
      where: { id },
      data: {
        sourceFile: result.sourceFile,
        title:
          project.title === "Vídeo sin título" ? result.title : project.title,
        thumbnailUrl: thumbnail,
        duration,
        resolution,
        platform: result.platform || project.platform,
      },
    });

    return NextResponse.json({
      ok: true,
      sourceFile: result.sourceFile,
      title: result.title,
      thumbnail,
      duration,
      resolution,
    });
  } catch (err) {
    console.error("Error descargando vídeo:", err);
    return NextResponse.json(
      { error: "Error interno durante la descarga." },
      { status: 500 }
    );
  }
}
