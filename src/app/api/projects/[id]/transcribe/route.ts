import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { promises as fs } from "fs";
import path from "path";
import { UPLOADS_DIR } from "@/lib/storage";
import { extractAudio } from "@/lib/ffmpeg";
import { transcribeAudio, type TranscriptionSegment } from "@/lib/transcribe";
import { isVercel } from "@/lib/env";

// Transcripción puede tardar; permitir hasta 5 minutos
export const maxDuration = 300;

/**
 * POST /api/projects/[id]/transcribe
 * FASE 2: Extrae el audio del vídeo y lo transcribe con Vosk.
 * NOTA: En Vercel, no hay Python ni FFmpeg. La transcripción no está disponible.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (isVercel) {
    return NextResponse.json(
      {
        error:
          "La transcripción automática no está disponible en este despliegue (Vercel). Ejecuta el proyecto en local/VPS para transcribir con Vosk.",
        segments: [],
        language: "es",
      },
      { status: 200 }
    );
  }
  try {
    const { id } = await params;
    const project = await db.project.findUnique({ where: { id } });
    if (!project) {
      return NextResponse.json(
        { error: "Proyecto no encontrado." },
        { status: 404 }
      );
    }

    if (!project.sourceFile) {
      return NextResponse.json(
        { error: "Este proyecto no tiene un vídeo subido. La transcripción de URLs requiere descarga previa (FASE 2 pendiente)." },
        { status: 400 }
      );
    }

    const videoPath = path.join(UPLOADS_DIR, project.sourceFile);
    const videoExists = await fs.stat(videoPath).then(() => true).catch(() => false);
    if (!videoExists) {
      return NextResponse.json(
        { error: "El archivo de vídeo no se encuentra en el almacenamiento." },
        { status: 404 }
      );
    }

    // Leer configuración del modelo de Whisper desde settings
    const modelSetting = await db.setting.findUnique({
      where: { key: "whisper.model" },
    });
    const langSetting = await db.setting.findUnique({
      where: { key: "whisper.language" },
    });
    const modelSize = modelSetting?.value || "tiny"; // tiny = más rápido para demo
    const language = langSetting?.value || project.language || "auto";

    // 1. Extraer audio
    const audioPath = await extractAudio({
      videoPath,
      outputName: `${id}_audio`,
    });
    if (!audioPath) {
      return NextResponse.json(
        { error: "No se pudo extraer el audio del vídeo." },
        { status: 500 }
      );
    }

    // 2. Transcribir con Whisper
    const result = await transcribeAudio({ audioPath, modelSize, language });

    // Limpiar el archivo de audio temporal
    try {
      await fs.unlink(audioPath);
    } catch {
      // no fatal
    }

    if (!result) {
      return NextResponse.json(
        { error: "La transcripción falló. Revisa que faster-whisper esté instalado." },
        { status: 500 }
      );
    }

    // 3. Guardar la transcripción en el proyecto (analysisConfig ampliado)
    // La guardamos en un campo del proyecto. Como no tenemos campo dedicado,
    // usamos analysisConfig para guardar un objeto con transcripción.
    const existingConfig = project.analysisConfig
      ? JSON.parse(project.analysisConfig)
      : {};
    existingConfig.transcription = {
      language: result.language,
      duration: result.duration,
      segments: result.segments,
    };
    await db.project.update({
      where: { id },
      data: {
        analysisConfig: JSON.stringify(existingConfig),
        language: result.language || project.language,
      },
    });

    return NextResponse.json({
      ok: true,
      language: result.language,
      languageProbability: result.language_probability,
      duration: result.duration,
      segmentCount: result.segment_count,
      segments: result.segments,
    });
  } catch (err) {
    console.error("Error en transcripción:", err);
    return NextResponse.json(
      { error: "Error interno durante la transcripción." },
      { status: 500 }
    );
  }
}
