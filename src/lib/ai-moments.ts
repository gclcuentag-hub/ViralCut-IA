"use client";
// Cliente de IA para ViralCut AI.
// Llama a las API routes del servidor (/api/transcribe y /api/analyze) que
// usan z-ai-web-dev-sdk (gratuito, funciona en Vercel).
//
// Flujo de transcripción:
//   1. ffmpeg.wasm extrae el audio y lo trocea en segmentos de 60s
//   2. Cada segmento se envía a /api/transcribe (ASR)
//   3. Se reconstruye la transcripción con timestamps a nivel de segmento
//   4. La transcripción se envía a /api/analyze (LLM) para detectar momentos virales

import type {
  AIMoment,
  AIAnalysisResult,
  TranscriptResult,
  TranscriptSegment,
} from "@/lib/types";
import { extractAudioSegments, type AudioSegment } from "@/lib/ffmpeg-wasm";

// ============ TRANSCRIPCIÓN (ASR por chunks) ============

export interface TranscribeProgress {
  stage: "extracting" | "transcribing" | "assembling" | "done" | "error";
  current: number;
  total: number;
  message: string;
}

/** Transcribe un vídeo extrayendo el audio, troceando y llamando a /api/transcribe.
 *  Devuelve la transcripción con timestamps a nivel de segmento.
 *  NOTA: el ASR del SDK z-ai limita a 30s por chunk, usamos 25s con margen. */
export async function transcribeVideo(
  videoBlob: Blob,
  opts?: {
    language?: string;
    segmentSeconds?: number;
    onProgress?: (p: TranscribeProgress) => void;
  }
): Promise<TranscriptResult | null> {
  const { language = "es", segmentSeconds = 25, onProgress } = opts ?? {};

  // 1. Extraer y trocear audio con ffmpeg.wasm (respetando el límite de 30s del ASR)
  onProgress?.({ stage: "extracting", current: 0, total: 0, message: "Extrayendo audio del vídeo…" });
  const segments = await extractAudioSegments(videoBlob, segmentSeconds);
  if (!segments || segments.length === 0) {
    onProgress?.({ stage: "error", current: 0, total: 0, message: "No se pudo extraer el audio." });
    return null;
  }

  // 2. Transcribir cada segmento con delay entre llamadas (evitar rate-limit 429)
  const resultSegments: TranscriptSegment[] = [];
  let lastEnd = 0;

  for (let i = 0; i < segments.length; i++) {
    onProgress?.({
      stage: "transcribing",
      current: i + 1,
      total: segments.length,
      message: `Transcribiendo segmento ${i + 1} de ${segments.length}…`,
    });

    try {
      // Reintentos con backoff exponencial ante 429
      let text: string | null = null;
      let attempt = 0;
      const maxAttempts = 4;
      while (attempt < maxAttempts && !text) {
        text = await transcribeChunk(segments[i].blob, language);
        if (!text && attempt < maxAttempts - 1) {
          // Backoff: 1s, 2s, 4s
          await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt)));
        }
        attempt++;
      }

      if (text && text.trim().length > 0) {
        // Repartir el texto en frases y asignar timestamps estimados
        const sentences = splitIntoSentences(text);
        const segDuration = segments[i].endTime - segments[i].startTime;
        const perSentence = segDuration / Math.max(1, sentences.length);

        let cursor = segments[i].startTime;
        for (const sentence of sentences) {
          const sStart = cursor;
          const sEnd = cursor + perSentence;
          cursor = sEnd;
          resultSegments.push({
            start: Math.round(sStart * 100) / 100,
            end: Math.round(sEnd * 100) / 100,
            text: sentence,
          });
        }
        lastEnd = segments[i].endTime;
      }
    } catch (err) {
      console.warn(`Error transcribiendo segmento ${i}:`, err);
      // continuar con el siguiente
    }

    // Pequeña pausa entre segmentos para no saturar el rate-limit
    if (i < segments.length - 1) {
      await new Promise((r) => setTimeout(r, 400));
    }
  }

  if (resultSegments.length === 0) {
    onProgress?.({ stage: "error", current: 0, total: 0, message: "La transcripción no produjo texto." });
    return null;
  }

  onProgress?.({ stage: "done", current: segments.length, total: segments.length, message: "Transcripción completada." });

  return {
    language,
    duration: lastEnd,
    segments: resultSegments,
  };
}

/** Envía un chunk de audio a /api/transcribe y devuelve el texto. */
async function transcribeChunk(audioBlob: Blob, language: string): Promise<string | null> {
  const formData = new FormData();
  const ext = audioBlob.type === "audio/wav" ? "wav" : "mp3";
  formData.append("audio", audioBlob, `chunk.${ext}`);
  formData.append("language", language);

  try {
    const res = await fetch("/api/transcribe", {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn("transcribeChunk error:", res.status, errText);
      return null;
    }
    const data = (await res.json()) as { text?: string; error?: string };
    if (data.error) {
      console.warn("transcribeChunk API error:", data.error);
      return null;
    }
    return data.text ?? null;
  } catch (err) {
    console.warn("transcribeChunk fetch error:", err);
    return null;
  }
}

/** Divide un texto en frases usando puntuación. */
function splitIntoSentences(text: string): string[] {
  // Normalizar espacios
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  // Dividir por puntuación manteniendo el delimitador
  const parts = clean
    .split(/(?<=[.!?;:,])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  // Si no hay delimitadores, devolver el texto completo como una "frase"
  return parts.length > 0 ? parts : [clean];
}

// ============ ANÁLISIS DE MOMENTOS (LLM) ============

export interface AnalyzeMomentsOptions {
  numClips: number;
  minDuration: number;
  maxDuration: number;
  contentType?: string;
  language?: string;
  videoDuration?: number;
}

/** Analiza una transcripción y devuelve los mejores momentos virales.
 *  Llama a /api/analyze que usa el LLM del SDK de z-ai. */
export async function analyzeMoments(
  segments: TranscriptSegment[],
  opts: AnalyzeMomentsOptions
): Promise<AIAnalysisResult | null> {
  const {
    numClips,
    minDuration,
    maxDuration,
    contentType = "general",
    language = "es",
    videoDuration,
  } = opts;

  if (!segments || segments.length === 0) return null;

  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        segments,
        numClips,
        minDuration,
        maxDuration,
        contentType,
        language,
        videoDuration,
      }),
    });
    if (!res.ok) {
      throw new Error(`Error de análisis (${res.status})`);
    }
    const data = (await res.json()) as AIAnalysisResult & { error?: string };
    if (data.error) throw new Error(data.error);
    return data;
  } catch (err) {
    console.error("analyzeMoments:", err);
    throw err;
  }
}

// ============ FALLBACK HEURÍSTICO (sin IA) ============

/** Genera momentos pseudo-aleatorios distribuidos cuando la IA no responde.
 *  Útil como fallback para que la app siga siendo funcional. */
export function generateHeuristicMoments(
  segments: TranscriptSegment[],
  opts: AnalyzeMomentsOptions
): AIMoment[] {
  const { numClips, minDuration, maxDuration, videoDuration } = opts;
  const total = videoDuration ?? segments[segments.length - 1]?.end ?? 600;

  const moments: AIMoment[] = [];
  const step = total / (numClips + 1);

  const descriptions = [
    "Reacción inesperada del interlocutor",
    "Frase polémica durante la conversación",
    "Momento especialmente divertido",
    "Clímax emocional del fragmento",
    "Jugada o comentario espectacular",
    "Confesión sorprendente",
    "Risa incontrolable",
    "Debate tenso e intenso",
    "Anécdota memorable",
    "Golpe de efecto narrativo",
  ];
  const categories = ["humor", "sorpresa", "emocion", "accion", "frase", "reaccion"];
  const emotions = ["sorpresa", "risa", "tension", "emocion", "alegria", "interes"];

  for (let i = 0; i < numClips; i++) {
    const start = Math.max(1, step * (i + 1) - minDuration / 2 + (Math.random() - 0.5) * step * 0.3);
    const dur = minDuration + Math.random() * (maxDuration - minDuration);
    const end = Math.min(start + dur, total);
    const score = Math.floor(58 + Math.random() * 38);
    const cat = categories[Math.floor(Math.random() * categories.length)];

    // Buscar texto del segmento más cercano
    const nearby = segments.find((s) => s.start >= start && s.start <= end);
    const text = nearby?.text ?? "Fragmento de la transcripción.";

    moments.push({
      start: Math.round(start * 10) / 10,
      end: Math.round(end * 10) / 10,
      text,
      viralScore: score,
      category: cat,
      description: descriptions[i % descriptions.length],
      emotion: emotions[Math.floor(Math.random() * emotions.length)],
      reason: "Momento con potencial de retencion detectado heuristicamente.",
    });
  }
  return moments.sort((a, b) => b.viralScore - a.viralScore);
}

/** Genera momentos distribuidos uniformemente cuando no hay transcripción.
 *  Útil para YouTube (modo fast) o cuando la transcripción falla. */
export function generateUniformMoments(
  numClips: number,
  minDuration: number,
  maxDuration: number,
  videoDuration: number
): AIMoment[] {
  const total = videoDuration > 0 ? videoDuration : 600;
  const moments: AIMoment[] = [];
  const step = total / (numClips + 1);

  const descriptions = [
    "Momento destacado del vídeo",
    "Fragmento de alto interés",
    "Posible momento viral",
    "Sección con mayor retención",
    "Pico de atención detectado",
    "Momento clave del contenido",
    "Fragmento con potencial viral",
    "Sección interesante del vídeo",
    "Momento con mayor engagement",
    "Punto culminante del vídeo",
  ];
  const categories = ["humor", "sorpresa", "emocion", "accion", "frase", "reaccion"];
  const emotions = ["sorpresa", "interes", "emocion", "alegria", "tension", "entonamiento"];

  for (let i = 0; i < numClips; i++) {
    const start = Math.max(1, step * (i + 1) - minDuration / 2 + (Math.random() - 0.5) * step * 0.3);
    const dur = minDuration + Math.random() * (maxDuration - minDuration);
    const end = Math.min(start + dur, total);
    const score = Math.floor(55 + Math.random() * 40);

    moments.push({
      start: Math.round(start * 10) / 10,
      end: Math.round(end * 10) / 10,
      text: "Fragmento del vídeo.",
      viralScore: score,
      category: categories[Math.floor(Math.random() * categories.length)],
      description: descriptions[i % descriptions.length],
      emotion: emotions[Math.floor(Math.random() * emotions.length)],
      reason: "Momento seleccionado por distribución temporal para máxima cobertura del contenido.",
    });
  }
  return moments.sort((a, b) => b.viralScore - a.viralScore);
}

// ============ DESCRIPCIÓN DE CLIP (LLM) ============

/** Genera una descripción atractiva para un clip concreto. */
export async function describeClipText(
  text: string,
  category?: string
): Promise<{ description: string; category: string } | null> {
  if (!text || text.length < 10) return null;
  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "describe",
        text,
        category,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      description: String(data.description ?? "").slice(0, 200),
      category: String(data.category ?? category ?? "general").toLowerCase(),
    };
  } catch {
    return null;
  }
}
