import { NextRequest, NextResponse } from "next/server";
import ZAI from "z-ai-web-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

interface AnalyzeBody {
  mode?: "moments" | "describe";
  segments?: Array<{ start: number; end: number; text: string }>;
  numClips?: number;
  minDuration?: number;
  maxDuration?: number;
  contentType?: string;
  language?: string;
  videoDuration?: number;
  // modo "describe"
  text?: string;
  category?: string;
}

interface AIMoment {
  start: number;
  end: number;
  text: string;
  viralScore: number;
  category: string;
  description: string;
  emotion: string;
  reason: string;
}

interface AIAnalysisResult {
  moments: AIMoment[];
  summary: string;
  contentType: string;
  language: string;
}

/**
 * POST /api/analyze
 * Analiza una transcripción con el LLM del SDK de z-ai para detectar los
 * momentos con mayor potencial viral. Devuelve momentos con puntuación 0-100.
 *
 * Modos:
 *   - "moments" (default): detecta los mejores momentos para clips virales
 *   - "describe": genera una descripción atractiva para un clip concreto
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AnalyzeBody;

    if (body.mode === "describe") {
      return await handleDescribe(body);
    }
    return await handleMoments(body);
  } catch (err) {
    console.error("[/api/analyze] Error:", err);
    const message = err instanceof Error ? err.message : "Error desconocido";
    return NextResponse.json(
      { error: `No se pudo analizar: ${message}` },
      { status: 500 }
    );
  }
}

async function handleMoments(body: AnalyzeBody): Promise<NextResponse> {
  const segments = body.segments ?? [];
  const numClips = Math.min(Math.max(body.numClips ?? 5, 3), 8);
  const minDuration = body.minDuration ?? 15;
  const maxDuration = body.maxDuration ?? 45;
  const contentType = body.contentType ?? "general";
  const language = body.language ?? "es";
  const videoDuration = body.videoDuration;

  if (segments.length === 0) {
    return NextResponse.json(
      { error: "No hay segmentos de transcripción para analizar." },
      { status: 400 }
    );
  }

  // Construir el texto de la transcripción con timestamps
  const transcriptText = segments
    .map((s) => `[${s.start.toFixed(1)}s - ${s.end.toFixed(1)}s] ${s.text}`)
    .join("\n");

  // Truncar para no exceder el contexto del modelo (dejar margen para el prompt)
  const maxChars = 12000;
  const truncated =
    transcriptText.length > maxChars
      ? transcriptText.slice(0, maxChars) + "\n[...transcripción truncada...]"
      : transcriptText;

  const durHint = videoDuration
    ? `La duración total del vídeo es de aproximadamente ${Math.round(videoDuration)} segundos.`
    : "";

  const systemPrompt = `Eres un experto analista de contenido viral para redes sociales (TikTok, Instagram Reels, YouTube Shorts, Facebook Reels).
Tu tarea es analizar transcripciones de vídeos con timestamps y seleccionar los momentos con MAYOR potencial de viralidad y retención.

Criterios de puntuación (0-100):
- Gancho en los primeros 3 segundos: ¿el inicio capta la atención?
- Intensidad emocional (sorpresa, risa, tensión, revelación)
- Originalidad del contenido
- Independencia narrativa: ¿se entiende sin haber visto el resto del vídeo?
- Densidad informativa / humorística
- Capacidad de generar comentarios y comparticiones

Categorías disponibles: humor, sorpresa, emocion, accion, frase, reaccion, tension, general.

Reglas estrictas:
1. Selecciona entre ${Math.min(numClips, 8)} y ${numClips} momentos.
2. Cada momento debe durar entre ${minDuration} y ${maxDuration} segundos.
3. Los timestamps (start, end) DEBEN corresponder a momentos REALES de la transcripción (usa los timestamps del texto).
4. NO inventes contenido que no esté en la transcripción.
5. Los momentos NO deben solaparse entre sí (deja al menos 2s de separación cuando sea posible).
6. Empieza el clip en una pausa natural (no a mitad de palabra).
7. viralScore entre 35 y 97 (sé realista, no todo es 90+).
8. Prioriza el GANCHO: el primer segundo del clip debe ser impactante.
${durHint}

Debes responder EXCLUSIVAMENTE con un JSON válido, sin markdown ni texto adicional:
{
  "moments": [
    {
      "start": 12.5,
      "end": 45.0,
      "text": "texto representativo del fragmento (breve)",
      "viralScore": 87,
      "category": "sorpresa",
      "description": "Descripción breve y atractiva del momento (máx 100 caracteres)",
      "emotion": "sorpresa",
      "reason": "Por qué este momento es viral (breve)"
    }
  ],
  "summary": "Resumen del contenido del vídeo (máx 200 caracteres)",
  "contentType": "gaming|podcast|entrevista|conversacion|deportes|reaccion|humor|tutorial|charla|general"
}

Responde en español.`;

  const userPrompt = `Analiza esta transcripción de un vídeo (tipo de contenido: ${contentType}, idioma: ${language}) y selecciona los ${numClips} mejores momentos para clips verticales virales de entre ${minDuration} y ${maxDuration} segundos:

${truncated}`;

  const zai = await ZAI.create();
  const completion = await zai.chat.completions.create({
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.7,
    thinking: { type: "disabled" },
  });

  const response = completion.choices[0]?.message?.content;
  if (!response) {
    return NextResponse.json(
      { error: "El LLM no devolvió respuesta." },
      { status: 502 }
    );
  }

  // Extraer el JSON (puede venir con o sin markdown)
  let jsonStr = response.trim();
  const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) jsonStr = jsonMatch[1].trim();

  let parsed: AIAnalysisResult;
  try {
    parsed = JSON.parse(jsonStr) as AIAnalysisResult;
  } catch {
    // Intentar extraer el primer {...} del texto
    const m = jsonStr.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        parsed = JSON.parse(m[0]) as AIAnalysisResult;
      } catch {
        return NextResponse.json(
          { error: "El LLM no devolvió JSON válido." },
          { status: 502 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "El LLM no devolvió JSON válido." },
        { status: 502 }
      );
    }
  }

  if (!parsed.moments || !Array.isArray(parsed.moments)) {
    return NextResponse.json(
      { error: "Formato inválido: no hay moments array." },
      { status: 502 }
    );
  }

  // Saneear y validar cada momento
  const moments: AIMoment[] = parsed.moments
    .map((m) => ({
      start: Math.max(0, Number(m.start) || 0),
      end: Math.max(0, Number(m.end) || 0),
      text: String(m.text || "").slice(0, 500),
      viralScore: Math.min(97, Math.max(35, Math.round(Number(m.viralScore) || 50))),
      category: String(m.category || "general").toLowerCase().replace(/[^a-z]/g, ""),
      description: String(m.description || "").slice(0, 150),
      emotion: String(m.emotion || "").slice(0, 50),
      reason: String(m.reason || "").slice(0, 300),
    }))
    .filter((m) => m.end > m.start && m.end - m.start >= 5)
    // Eliminar solapamientos
    .sort((a, b) => a.start - b.start)
    .filter((m, _i, arr) => {
      for (const other of arr) {
        if (other === m) continue;
        if (!(m.end <= other.start || m.start >= other.end)) {
          // si solapa, quedarse con el de mayor score
          if (other.viralScore > m.viralScore) return false;
        }
      }
      return true;
    })
    .sort((a, b) => b.viralScore - a.viralScore)
    .slice(0, numClips);

  return NextResponse.json({
    moments,
    summary: String(parsed.summary || "").slice(0, 500),
    contentType: String(parsed.contentType || contentType),
    language,
  });
}

async function handleDescribe(body: AnalyzeBody): Promise<NextResponse> {
  const text = body.text ?? "";
  const category = body.category ?? "general";
  if (text.length < 10) {
    return NextResponse.json(
      { error: "Texto demasiado corto." },
      { status: 400 }
    );
  }

  const zai = await ZAI.create();
  const completion = await zai.chat.completions.create({
    messages: [
      {
        role: "system",
        content:
          "Eres un experto en crear títulos virales para clips de TikTok/Shorts. Responde SOLO con JSON: {\"description\": \"...\", \"category\": \"...\"}. La descripción debe ser breve (máx 100 caracteres), atractiva y en español. Categorías: humor, sorpresa, emocion, accion, frase, reaccion, tension o general.",
      },
      {
        role: "user",
        content: `Crea un título para este fragmento: "${text.slice(0, 300)}"`,
      },
    ],
    temperature: 0.7,
    thinking: { type: "disabled" },
  });

  const response = completion.choices[0]?.message?.content;
  if (!response) {
    return NextResponse.json({ error: "Sin respuesta del LLM." }, { status: 502 });
  }

  let jsonStr = response.trim();
  const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) jsonStr = jsonMatch[1].trim();

  try {
    const parsed = JSON.parse(jsonStr);
    return NextResponse.json({
      description: String(parsed.description || "").slice(0, 200),
      category: String(parsed.category || category).toLowerCase(),
    });
  } catch {
    return NextResponse.json({ description: text.slice(0, 100), category });
  }
}

/** GET: health check */
export function GET() {
  return NextResponse.json({
    ok: true,
    service: "analyze",
    description: "Análisis de momentos virales vía LLM del z-ai-web-dev-sdk.",
  });
}
