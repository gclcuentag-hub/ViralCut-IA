import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { analyzeTranscription, type AIAnalysisResult } from "@/lib/ai-analysis";
import type { TranscriptionSegment } from "@/lib/transcribe";

// El análisis con LLM puede tardar; permitir hasta 2 minutos
export const maxDuration = 120;

/**
 * POST /api/projects/[id]/analyze
 * FASE 3: Análisis inteligente con IA (LLM) de la transcripción.
 * Detecta los mejores momentos virales y los puntúa contextualmente.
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

    // Leer la transcripción guardada
    if (!project.analysisConfig) {
      return NextResponse.json(
        { error: "No hay transcripción disponible. Ejecuta la transcripción primero." },
        { status: 400 }
      );
    }

    let config: any;
    try {
      config = JSON.parse(project.analysisConfig);
    } catch {
      return NextResponse.json(
        { error: "Configuración de análisis inválida." },
        { status: 500 }
      );
    }

    const transcription = config.transcription;
    if (!transcription?.segments || transcription.segments.length === 0) {
      return NextResponse.json(
        {
          error:
            "La transcripción no contiene segmentos. El vídeo puede no tener voz o el audio no se detectó.",
        },
        { status: 400 }
      );
    }

    const segments: TranscriptionSegment[] = transcription.segments;
    const numClips = Math.min(Math.max(config.numClips ?? 6, 3), 8);
    const minDuration = config.minDuration ?? 15;
    const maxDuration = config.maxDuration ?? 60;

    // Ejecutar el análisis con IA
    const analysis: AIAnalysisResult | null = await analyzeTranscription({
      segments,
      numClips,
      minDuration,
      maxDuration,
      contentType: project.contentType || "general",
      language: project.language || "es",
    });

    if (!analysis || analysis.moments.length === 0) {
      return NextResponse.json(
        {
          error:
            "El análisis con IA no produjo resultados. Se usará selección heurística.",
          fallback: true,
        },
        { status: 200 }
      );
    }

    // Guardar el análisis en el proyecto
    config.aiAnalysis = {
      moments: analysis.moments,
      summary: analysis.summary,
      contentType: analysis.contentType,
      analyzedAt: new Date().toISOString(),
    };
    await db.project.update({
      where: { id },
      data: { analysisConfig: JSON.stringify(config) },
    });

    return NextResponse.json({
      ok: true,
      moments: analysis.moments,
      summary: analysis.summary,
      contentType: analysis.contentType,
      totalMoments: analysis.totalMoments,
    });
  } catch (err) {
    console.error("Error en análisis IA:", err);
    return NextResponse.json(
      { error: "Error interno durante el análisis con IA." },
      { status: 500 }
    );
  }
}
