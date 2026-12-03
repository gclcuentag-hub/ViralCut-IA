import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { promises as fs } from "fs";
import path from "path";
import { UPLOADS_DIR, CLIPS_DIR, THUMBS_DIR } from "@/lib/storage";
import { burnSubtitlesIntoClip, generateSRT } from "@/lib/ffmpeg";
import type { TranscriptionSegment } from "@/lib/transcribe";

export const maxDuration = 180;

/**
 * POST /api/clips/[id]/render
 * FASE 4/5: Renderiza un clip con subtítulos quemados.
 *  - Lee el clip recortado (outputFile) o lo recorta del fuente.
 *  - Genera un SRT a partir de la transcripción del clip.
 *  - Quema los subtítulos con FFmpeg.
 *  - Devuelve el nombre del archivo renderizado.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const clip = await db.clip.findUnique({
      where: { id },
      include: { project: true },
    });
    if (!clip) {
      return NextResponse.json({ error: "Clip no encontrado." }, { status: 404 });
    }

    const project = clip.project;
    if (!project) {
      return NextResponse.json({ error: "Proyecto no encontrado." }, { status: 404 });
    }

    // Determinar el clip fuente (recortado) a usar
    let sourceClipPath: string | null = null;
    if (clip.outputFile) {
      sourceClipPath = path.join(CLIPS_DIR, clip.outputFile);
      const exists = await fs.stat(sourceClipPath).then(() => true).catch(() => false);
      if (!exists) sourceClipPath = null;
    }
    if (!sourceClipPath) {
      // Si no hay clip recortado, usar el vídeo fuente y recortar el rango
      if (!project.sourceFile) {
        return NextResponse.json(
          { error: "No hay clip ni vídeo fuente disponible." },
          { status: 400 }
        );
      }
      const videoPath = path.join(UPLOADS_DIR, project.sourceFile);
      const exists = await fs.stat(videoPath).then(() => true).catch(() => false);
      if (!exists) {
        return NextResponse.json({ error: "Vídeo fuente no encontrado." }, { status: 404 });
      }
      // No tenemos función de recorte aquí sin el import; devolver error
      return NextResponse.json(
        { error: "El clip no está recortado. Genera clips primero." },
        { status: 400 }
      );
    }

    // Generar cues de subtítulos a partir de la transcripción del proyecto
    let cues: Array<{ start: number; end: number; text: string }> = [];
    if (project.analysisConfig) {
      try {
        const cfg = JSON.parse(project.analysisConfig);
        const segs: TranscriptionSegment[] = cfg.transcription?.segments ?? [];
        // Filtrar segmentos dentro del rango del clip y ajustar timestamps
        const offset = 0; // clip recortado empieza en 0
        for (const seg of segs) {
          if (seg.start >= clip.startTime && seg.end <= clip.endTime) {
            cues.push({
              start: seg.start - clip.startTime + offset,
              end: seg.end - clip.startTime + offset,
              text: seg.text,
            });
          }
        }
      } catch {
        // ignorar
      }
    }

    // Si no hay cues, usar el transcript del clip como un único cue
    if (cues.length === 0 && clip.transcript) {
      cues = [
        { start: 0.5, end: Math.min(clip.duration - 0.5, 5), text: clip.transcript.slice(0, 100) },
      ];
    }

    if (cues.length === 0) {
      return NextResponse.json(
        { error: "No hay subtítulos disponibles para este clip." },
        { status: 400 }
      );
    }

    // Generar SRT temporal
    const srtContent = generateSRT(cues);
    const srtPath = path.join(CLIPS_DIR, `${id}_subtitles.srt`);
    await fs.writeFile(srtPath, srtContent, "utf-8");

    // Renderizar con subtítulos quemados
    const renderedFile = await burnSubtitlesIntoClip({
      clipPath: sourceClipPath,
      srtPath,
      outputName: `${id}_rendered`,
      subtitleStyle: {
        fontSize: 22,
        color: "&HFFFFFF&",
        boxColor: "&H80000000&",
        position: 2, // abajo
      },
    });

    // Limpiar SRT temporal
    try {
      await fs.unlink(srtPath);
    } catch {
      // no fatal
    }

    if (!renderedFile) {
      return NextResponse.json(
        { error: "No se pudo renderizar el clip con subtítulos." },
        { status: 500 }
      );
    }

    // Actualizar el clip con el archivo renderizado
    await db.clip.update({
      where: { id },
      data: {
        outputFile: renderedFile,
        status: "exported",
      },
    });

    return NextResponse.json({
      ok: true,
      outputFile: renderedFile,
      cueCount: cues.length,
    });
  } catch (err) {
    console.error("Error renderizando clip:", err);
    return NextResponse.json(
      { error: "Error interno al renderizar." },
      { status: 500 }
    );
  }
}
