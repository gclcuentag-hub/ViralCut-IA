import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { promises as fs } from "fs";
import path from "path";
import { UPLOADS_DIR } from "@/lib/storage";
import { generateThumbnail, cutClipVertical } from "@/lib/ffmpeg";
import type { TranscriptionSegment } from "@/lib/transcribe";
import type { AIMoment } from "@/lib/ai-analysis";
import { isVercel } from "@/lib/env";

const DESCRIPTIONS = [
  "Reacción inesperada del streamer",
  "Frase polémica durante la conversación",
  "Momento especialmente divertido",
  "Clímax emocional del podcast",
  "Jugada espectacular",
  "Confesión sorprendente",
  "Risa incontrolable",
  "Debate tenso e intenso",
  "Anécdota memorable",
  "Golpe de efecto narrativo",
];

const CATEGORIES = [
  "humor",
  "sorpresa",
  "emocion",
  "accion",
  "frase",
  "reaccion",
  "tensión",
  "general",
];

// Palabras clave heurísticas para puntuar segmentos (FASE 2 simple)
const KEYWORDS_HIGH = [
  "increíble",
  "no me lo creo",
  "qué pasada",
  "madre mía",
  "joder",
  "hostia",
  "guau",
  "wow",
  "brutal",
  " bestia",
  " loco",
  "risa",
  "jajaja",
  "jaja",
  "no puede ser",
  "te juro",
  "oye",
  "espera",
];

const KEYWORDS_MED = [
  "pero",
  "entonces",
  "porque",
  "la verdad",
  "o sea",
  "bueno",
  "mira",
  "fíjate",
  "cuenta",
  "historia",
  "dime",
];

/** Puntuación heurística simple de un segmento (0-100).
 *  FASE 3 lo sustituirá por un LLM local. */
function scoreSegment(text: string): number {
  const lower = text.toLowerCase();
  let score = 35 + Math.random() * 15; // base 35-50

  for (const kw of KEYWORDS_HIGH) {
    if (lower.includes(kw)) {
      score += 20;
      break;
    }
  }
  for (const kw of KEYWORDS_MED) {
    if (lower.includes(kw)) {
      score += 8;
      break;
    }
  }

  // Segmentos más largos (frases completas) puntúan un poco más
  if (text.length > 60) score += 6;
  if (text.length > 120) score += 4;

  // Exclamaciones/preguntas
  if (/[!?]/.test(text)) score += 8;

  return Math.min(98, Math.max(30, Math.round(score)));
}

/** Detecta categoría heurística de un segmento */
function categorize(text: string): string {
  const lower = text.toLowerCase();
  if (/(jajaja|jaja|risa|gracioso|funny)/.test(lower)) return "humor";
  if (/(increíble|wow|guau|no me lo creo|madre)/.test(lower)) return "sorpresa";
  if (/(joder|hostia|cabrón|mierda)/.test(lower)) return "emocion";
  if (/(pero qué|te juro|no puede ser|espera)/.test(lower)) return "tensión";
  if (text.endsWith("?")) return "frase";
  return CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
}

/**
 * POST /api/projects/[id]/generate-mock-clips
 * FASE 2: Genera clips REALES recortando el vídeo con FFmpeg.
 *  - Usa la transcripción guardada para seleccionar momentos (heurística simple).
 *  - Si no hay transcripción, distribuye clips uniformemente.
 *  - Recorta cada clip a formato vertical 9:16 con FFmpeg.
 *  - Genera miniaturas reales en el timestamp de cada clip.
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

    // Leer configuración de análisis
    let numClips = 6;
    let minDur = 15;
    let maxDur = 60;
    let outputFormat = "9:16";
    let transcription: { segments: TranscriptionSegment[] } | null = null;
    let aiAnalysis: { moments: AIMoment[]; summary?: string } | null = null;
    if (project.analysisConfig) {
      try {
        const cfg = JSON.parse(project.analysisConfig);
        numClips = Math.min(Math.max(cfg.numClips ?? 6, 3), 10);
        minDur = cfg.minDuration ?? 15;
        maxDur = cfg.maxDuration ?? 60;
        outputFormat = cfg.outputFormat ?? "9:16";
        if (cfg.transcription?.segments) {
          transcription = cfg.transcription;
        }
        // FASE 3: usar análisis de IA si está disponible
        if (cfg.aiAnalysis?.moments) {
          aiAnalysis = cfg.aiAnalysis;
        }
      } catch {
        // usar defaults
      }
    }

    const duration = project.duration || 600;
    const sourceFile = project.sourceFile;
    const videoPath = sourceFile
      ? path.join(UPLOADS_DIR, sourceFile)
      : null;
    const videoExists = videoPath
      ? await fs.stat(videoPath).then(() => true).catch(() => false)
      : false;

    // Eliminar clips previos de este proyecto
    await db.clip.deleteMany({ where: { projectId: id } });

    // ===== Selección de momentos =====
    // Prioridad: 1) Análisis IA (FASE 3) 2) Heurística (FASE 2) 3) Distribución uniforme
    interface MomentCandidate {
      start: number;
      end: number;
      text: string;
      score: number;
      category: string;
      description?: string;
      reason?: string;
    }
    const candidates: MomentCandidate[] = [];
    let analysisSource = "fallback";

    if (aiAnalysis && aiAnalysis.moments.length > 0) {
      // ===== FASE 3: Usar análisis con IA =====
      analysisSource = "ai";
      for (const m of aiAnalysis.moments) {
        candidates.push({
          start: Math.max(0, m.start),
          end: Math.min(m.end, duration),
          text: m.text || "",
          score: m.viralScore,
          category: m.category || "general",
          description: m.description,
          reason: m.reason,
        });
      }
    } else if (transcription && transcription.segments.length > 0) {
      // ===== FASE 2: Heurística sobre transcripción =====
      analysisSource = "heuristic";
      const segs = transcription.segments;
      let i = 0;
      while (i < segs.length && candidates.length < numClips * 3) {
        let blockStart = segs[i].start;
        let blockEnd = segs[i].end;
        let blockText = segs[i].text;
        let j = i + 1;
        while (
          j < segs.length &&
          blockEnd - blockStart < minDur &&
          blockEnd - blockStart < maxDur
        ) {
          blockEnd = segs[j].end;
          blockText += " " + segs[j].text;
          j++;
        }
        let blockDur = blockEnd - blockStart;
        if (blockDur < minDur) {
          blockEnd = Math.min(blockStart + minDur, duration);
          blockDur = blockEnd - blockStart;
        }
        if (blockDur > maxDur) {
          blockEnd = blockStart + maxDur;
          blockDur = maxDur;
        }

        const score = scoreSegment(blockText);
        const category = categorize(blockText);
        candidates.push({
          start: Math.max(0, blockStart),
          end: Math.min(blockEnd, duration),
          text: blockText.trim().slice(0, 300),
          score,
          category,
        });
        i = j;
      }
      candidates.sort((a, b) => b.score - a.score);
    } else {
      // ===== FASE 1: Distribución uniforme =====
      analysisSource = "uniform";
      const segmentSize = duration / (numClips + 1);
      for (let i = 0; i < numClips; i++) {
        const startTime = Math.max(
          1,
          segmentSize * (i + 1) + (Math.random() - 0.5) * segmentSize * 0.5
        );
        const clipDur = minDur + Math.random() * (maxDur - minDur);
        const endTime = Math.min(startTime + clipDur, duration);
        candidates.push({
          start: startTime,
          end: endTime,
          text: "",
          score: Math.floor(45 + Math.random() * 54),
          category: CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)],
        });
      }
    }

    // Seleccionar los mejores momentos sin solapamiento significativo
    const selected: MomentCandidate[] = [];
    const usedRanges: Array<[number, number]> = [];
    for (const cand of candidates) {
      if (selected.length >= numClips) break;
      const overlaps = usedRanges.some(
        ([s, e]) => !(cand.end < s || cand.start > e)
      );
      if (!overlaps) {
        selected.push(cand);
        usedRanges.push([cand.start, cand.end]);
      }
    }
    // Si no hay suficientes por solapamiento, rellenar
    while (selected.length < numClips && candidates.length > selected.length) {
      const next = candidates[selected.length];
      if (next) selected.push(next);
      else break;
    }

    // ===== Generación de clips reales =====
    const clips = [];
    for (let i = 0; i < selected.length; i++) {
      const cand = selected[i];
      // Usar descripción de IA si está disponible, si no, usar texto o fallback
      const description =
        cand.description ||
        (cand.text && cand.text.length > 10
          ? cand.text.slice(0, 120)
          : DESCRIPTIONS[i % DESCRIPTIONS.length]);

      // Generar miniatura real en el timestamp de inicio
      let thumbnailUrl: string | null = null;
      if (videoExists && videoPath) {
        thumbnailUrl = await generateThumbnail({
          videoPath,
          timeOffset: cand.start + 0.5,
          outputName: `${id}_clip${i}`,
          width: 480,
        });
      }

      // Recortar el clip real con FFmpeg (9:16 vertical)
      let outputFile: string | null = null;
      if (videoExists && videoPath) {
        const useVertical = outputFormat === "9:16";
        const clipName = `${id}_clip${i}`;
        if (useVertical) {
          outputFile = await cutClipVertical({
            videoPath,
            start: cand.start,
            end: cand.end,
            outputName: clipName,
            width: 1080,
            height: 1920,
          });
        } else {
          outputFile = await cutClipVertical({
            videoPath,
            start: cand.start,
            end: cand.end,
            outputName: clipName,
            width: 1280,
            height: 720,
          });
        }
      }

      const clip = await db.clip.create({
        data: {
          projectId: id,
          startTime: Math.round(cand.start * 10) / 10,
          endTime: Math.round(cand.end * 10) / 10,
          duration: Math.round((cand.end - cand.start) * 10) / 10,
          viralScore: cand.score,
          description,
          category: cand.category,
          transcript: cand.text || null,
          thumbnailUrl,
          outputFile,
          status: outputFile ? "ready" : "pending",
          aspectRatio: outputFormat,
          resolution:
            outputFormat === "9:16" ? "1080x1920" : "1280x720",
          selected: false,
        },
      });
      clips.push(clip);
    }

    // Ordenar por puntuación descendente
    clips.sort((a, b) => b.viralScore - a.viralScore);

    // Actualizar el proyecto
    await db.project.update({
      where: { id },
      data: {
        status: "done",
        progress: 100,
        currentStage: null,
        momentsCount: clips.length,
        clipsCount: clips.length,
      },
    });

    return NextResponse.json({ clips, project: { id }, analysisSource });
  } catch (err) {
    console.error("Error generando clips:", err);
    return NextResponse.json(
      { error: "No se pudieron generar los clips." },
      { status: 500 }
    );
  }
}
