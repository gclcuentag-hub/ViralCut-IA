import ZAI from "z-ai-web-dev-sdk";
import type { TranscriptionSegment } from "@/lib/transcribe";

export interface AIMoment {
  start: number;
  end: number;
  text: string;
  viralScore: number;
  category: string;
  description: string;
  emotion: string;
  reason: string;
}

export interface AIAnalysisResult {
  moments: AIMoment[];
  summary: string;
  contentType: string;
  language: string;
  totalMoments: number;
}

/**
 * Analiza una transcripción con IA para detectar los momentos con mayor
 * potencial viral. Usa el LLM del SDK de z-ai (gratuito, sin créditos).
 */
export async function analyzeTranscription(opts: {
  segments: TranscriptionSegment[];
  numClips: number;
  minDuration: number;
  maxDuration: number;
  contentType?: string;
  language?: string;
}): Promise<AIAnalysisResult | null> {
  const {
    segments,
    numClips,
    minDuration,
    maxDuration,
    contentType = "general",
    language = "es",
  } = opts;

  if (!segments || segments.length === 0) {
    return null;
  }

  // Preparar el texto de la transcripción con timestamps
  const transcriptText = segments
    .map((s) => `[${s.start.toFixed(1)}s - ${s.end.toFixed(1)}s] ${s.text}`)
    .join("\n");

  // Limitar el tamaño para no exceder el contexto
  const maxChars = 8000;
  const truncated =
    transcriptText.length > maxChars
      ? transcriptText.slice(0, maxChars) + "\n[...transcripción truncada...]"
      : transcriptText;

  const systemPrompt = `Eres un experto analista de contenido viral para redes sociales (TikTok, Instagram Reels, YouTube Shorts). 
Tu tarea es analizar transcripciones de vídeos y identificar los momentos con mayor potencial viral.

Para cada momento debes evaluar:
- Capacidad de captar atención en los primeros segundos
- Intensidad emocional
- Originalidad
- Humor
- Sorpresa
- Interés de la conversación
- Capacidad de generar interacción
- Independencia del fragmento (que tenga sentido por sí solo)

Categorías disponibles: humor, sorpresa, emocion, accion, frase, reaccion, tensión, general.

Debes responder EXCLUSIVAMENTE con un JSON válido, sin texto adicional, con este formato:
{
  "moments": [
    {
      "start": 12.5,
      "end": 45.0,
      "text": "texto del fragmento",
      "viralScore": 87,
      "category": "sorpresa",
      "description": "Descripción breve y atractiva del momento",
      "emotion": "sorpresa",
      "reason": "Explicación breve de por qué es viral"
    }
  ],
  "summary": "Resumen general del contenido del vídeo",
  "contentType": "gaming|podcast|entrevista|conversacion|deportes|reaccion|humor|tutorial|charla|general"
}

Reglas importantes:
- Selecciona entre ${Math.min(numClips, 8)} y ${numClips} momentos.
- Cada momento debe durar entre ${minDuration} y ${maxDuration} segundos.
- Los timestamps (start, end) deben corresponder a momentos reales de la transcripción.
- NO inventes contenido que no esté en la transcripción.
- Los momentos NO deben solaparse entre sí.
- Ordena los momentos por viralScore de mayor a menor.
- viralScore entre 30 y 98 (sé realista, no todo es 90+).
- Responde en español.`;

  const userPrompt = `Analiza esta transcripción de un vídeo (tipo de contenido: ${contentType}, idioma: ${language}) y selecciona los ${numClips} mejores momentos para clips virales de entre ${minDuration} y ${maxDuration} segundos cada uno:

${truncated}`;

  try {
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages: [
        { role: "assistant", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      thinking: { type: "disabled" },
    });

    const response = completion.choices[0]?.message?.content;
    if (!response) {
      console.error("LLM: respuesta vacía");
      return null;
    }

    // Extraer el JSON de la respuesta (puede tener markdown ```json)
    let jsonStr = response.trim();
    const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }

    // Intentar parsear
    const parsed = JSON.parse(jsonStr) as AIAnalysisResult;

    // Validar y sanear
    if (!parsed.moments || !Array.isArray(parsed.moments)) {
      console.error("LLM: formato inválido, no hay moments array");
      return null;
    }

    // Saneear cada momento
    const moments: AIMoment[] = parsed.moments
      .map((m) => ({
        start: Math.max(0, Number(m.start) || 0),
        end: Math.max(0, Number(m.end) || 0),
        text: String(m.text || "").slice(0, 500),
        viralScore: Math.min(98, Math.max(30, Math.round(Number(m.viralScore) || 50))),
        category: String(m.category || "general").toLowerCase(),
        description: String(m.description || "").slice(0, 200),
        emotion: String(m.emotion || "").slice(0, 50),
        reason: String(m.reason || "").slice(0, 300),
      }))
      // Filtrar momentos inválidos
      .filter((m) => m.end > m.start)
      // Ordenar por puntuación
      .sort((a, b) => b.viralScore - a.viralScore)
      // Elimar solapamientos
      .filter((m, i, arr) => {
        for (let j = 0; j < i; j++) {
          const prev = arr[j];
          if (!(m.end <= prev.start || m.start >= prev.end)) {
            return false; // solapa con uno anterior
          }
        }
        return true;
      })
      .slice(0, numClips);

    return {
      moments,
      summary: String(parsed.summary || "").slice(0, 500),
      contentType: String(parsed.contentType || contentType),
      language,
      totalMoments: moments.length,
    };
  } catch (err) {
    console.error("Error en análisis con IA:", err);
    return null;
  }
}

/**
 * Análisis rápido de un clip individual para generar una descripción
 * atractiva y categorización. Útil para clips sin análisis previo.
 */
export async function describeClip(opts: {
  text: string;
  category?: string;
}): Promise<{ description: string; category: string } | null> {
  const { text, category } = opts;
  if (!text || text.length < 10) return null;

  try {
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages: [
        {
          role: "assistant",
          content:
            "Eres un experto en crear títulos atractivos para clips virales. Responde SOLO con JSON: {\"description\": \"...\", \"category\": \"...\"}. La descripción debe ser breve (máx 100 chars), atractiva y en español. Categoría: humor, sorpresa, emocion, accion, frase, reaccion, tensión o general.",
        },
        {
          role: "user",
          content: `Crea un título para este fragmento: "${text.slice(0, 300)}"`,
        },
      ],
      thinking: { type: "disabled" },
    });

    const response = completion.choices[0]?.message?.content;
    if (!response) return null;

    let jsonStr = response.trim();
    const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) jsonStr = jsonMatch[1].trim();

    const parsed = JSON.parse(jsonStr);
    return {
      description: String(parsed.description || "").slice(0, 200),
      category: String(parsed.category || category || "general").toLowerCase(),
    };
  } catch (err) {
    console.error("Error describiendo clip:", err);
    return null;
  }
}
