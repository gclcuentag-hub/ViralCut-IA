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
  hookType?: string;
}

interface AIAnalysisResult {
  moments: AIMoment[];
  summary: string;
  contentType: string;
  language: string;
}

/** Llama al LLM con reintentos exponenciales ante rate-limit 429 o errores 5xx. */
async function callLLM(messages: Array<{ role: string; content: string }>, temperature = 0.7) {
  const maxAttempts = 4;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const zai = await ZAI.create();
      const completion = await zai.chat.completions.create({
        messages: messages as never,
        temperature,
        thinking: { type: "disabled" },
      });
      return completion;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Si es 429 (rate limit) o 5xx, reintentar con backoff
      if (msg.includes("429") || msg.includes("Too many") || msg.includes("5")) {
        const wait = 1500 * Math.pow(2, attempt); // 1.5s, 3s, 6s, 12s
        console.warn(`[/api/analyze] intento ${attempt + 1} falló (${msg.slice(0, 60)}), reintentando en ${wait}ms`);
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      // Otros errores: no reintentar
      throw err;
    }
  }
  throw lastError ?? new Error("LLM no respondió tras varios intentos");
}

/**
 * POST /api/analyze
 * Analiza una transcripción con el LLM del SDK de z-ai para detectar los
 * momentos con mayor potencial viral. Devuelve momentos con puntuación 0-100.
 *
 * El prompt está optimizado para generar clips con:
 *  - Gancho potente en los primeros 3 segundos (patrón "pattern interrupt")
 *  - Retención (curiosidad, loop abierto, tensión narrativa)
 *  - Independencia narrativa (se entiende sin contexto previo)
 *  - Categorización según el tipo de gancho usado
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

  // Truncar para no exceder el contexto (dejar margen para el prompt)
  const maxChars = 12000;
  const truncated =
    transcriptText.length > maxChars
      ? transcriptText.slice(0, maxChars) + "\n[...transcripción truncada...]"
      : transcriptText;

  const durHint = videoDuration
    ? `La duración total del vídeo es de aproximadamente ${Math.round(videoDuration)} segundos.`
    : "";

  // Prompt mejorado con claves de viralidad comprobadas en TikTok/Shorts
  const systemPrompt = `Eres un EXPERTO MUNDIAL en creación de contenido viral para TikTok, Instagram Reels, YouTube Shorts y Facebook Reels. Has analizado miles de vídeos virales y conoces los patrones psicológicos que hacen que un clip retenga hasta el final y se comparta masivamente.

Tu tarea: analizar una transcripción CON TIMESTAMPS y seleccionar los ${numClips} momentos con MAYOR potencial viral.

## CLAVES DE VIRALIDAD QUE DEBES PRIORIZAR (en orden de importancia)

### 1. GANCHO POTENTE (primer segundo)
El clip DEBE empezar con un momento que rompa el patrón y capte la atención en <1 segundo. Tipos de gancho válidos:
- **Pregunta provocadora**: "¿Sabías que…?" / "¿Y si te dijera que…?"
- **Revelación/chisme**: "Resulta que…" / "Lo que nadie te contó…" / "Acabo de descubrir…"
- **Reacción intensa**: risa, grito, cara de sorpresa, "no me lo puedo creer"
- **Tensión/conflicto**: "Esto va a dar que hablar…" / debate acalorado
- **Incógnita/curiosidad**: "Hay algo que no cuadra…" / "Mirad lo que ocurre cuando…"
- **Estadística impactante**: "El 90% de la gente no sabe que…"
- **Contradicción**: "Todo el mundo pensaba que X, pero en realidad Y"
- **Cliffhanger**: deja una incógnita abierta que se resuelve al final

### 2. RETENCIÓN (que no hagan scroll)
- Densidad informativa alta: cada segundo aporta algo nuevo
- Loop narrativo: el espectador quiere saber cómo termina
- Tensión/dramatismo: sube la intensidad gradualmente
- Micro-revelaciones: pequeñas sorpresas que re-enganchan
- Cambios de tono: paso de calma a sorpresa, de serio a humor

### 3. INDEPENDENCIA NARRATIVA
- El clip se entiende SOLO, sin haber visto el vídeo completo
- No requiere nombres propios que el espectador no conozca
- Tiene principio, nudo y desenlace en su rango

### 4. EMOCIÓN DOMINANTE
Cada clip debe tener una emoción clara y potente: sorpresa, risa, indignación, ternura, tensión, "mindblown"

## CATEGORÍAS (usa EXACTAMENTE estas)
- **sorpresa**: revelación, jaw-drop, mindblown
- **humor**: risa, absurdo, ironía, situación cómica
- **emocion**: momento conmovedor, ternura, frisson
- **accion**: jugada espectacular, reacción física intensa
- **frase**: cita memorable, frase llamativa, quote "asesina"
- **reaccion**: respuesta inesperada a algo
- **tension**: debate, conflicto, cliffhanger, duda
- **general**: cuando no encaja en las anteriores

## REGLAS ESTRICTAS
1. Selecciona entre ${Math.min(numClips, 8)} y ${numClips} momentos.
2. Cada momento DEBE durar entre ${minDuration} y ${maxDuration} segundos.
3. Los timestamps (start, end) DEBEN corresponder a timestamps REALES del texto (usa los del bracket).
4. NO inventes contenido que no esté en la transcripción.
5. Los momentos NO deben solaparse (deja al menos 2s de separación cuando sea posible).
6. Empieza el clip en una pausa natural o en el inicio de una frase con gancho.
7. viralScore entre 40 y 97 (sé realista, puntuación alta solo si el momento es excepcional).
8. Prioriza el GANCHO sobre todo lo demás: si el primer segundo no engancha, baja la puntuación.
9. "hookType": clasifica el tipo de gancho usado en una palabra (pregunta, revelacion, reaccion, tension, curiosidad, estadistica, contradiccion, cliffhanger, humor, accion).
10. "reason": explica POR QUÉ este momento es viral citando qué clave de viralidad cumple.

${durHint}

## FORMATO DE RESPUESTA (JSON EXACTO, sin markdown)
{
  "moments": [
    {
      "start": 12.5,
      "end": 45.0,
      "text": "frase clave del fragmento (breve, la que mejor engancha)",
      "viralScore": 87,
      "category": "sorpresa",
      "description": "Título atractivo para el clip (máx 80 chars, estilo 'NO ME LO PUEDO CREER')",
      "emotion": "sorpresa",
      "reason": "Por qué es viral: 'Gancho de revelación + incógnita que se resuelve al final + menteblown'",
      "hookType": "revelacion"
    }
  ],
  "summary": "Resumen del contenido (máx 200 chars)",
  "contentType": "gaming|podcast|entrevista|conversacion|deportes|reaccion|humor|tutorial|charla|general"
}

Responde en español, SOLO el JSON, sin texto adicional.`;

  const userPrompt = `Analiza esta transcripción (tipo: ${contentType}, idioma: ${language}) y selecciona los ${numClips} mejores momentos para clips virales 9:16 de ${minDuration}-${maxDuration}s. Prioriza ganchos potentes y retención:

${truncated}`;

  let completion;
  try {
    completion = await callLLM(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      0.7
    );
  } catch (err) {
    console.error("[/api/analyze] LLM falló tras reintentos:", err);
    return NextResponse.json(
      { error: "El análisis IA no está disponible ahora mismo. Reintenta en unos segundos." },
      { status: 503 }
    );
  }

  const response = completion?.choices?.[0]?.message?.content;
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
      viralScore: Math.min(97, Math.max(40, Math.round(Number(m.viralScore) || 50))),
      category: String(m.category || "general").toLowerCase().replace(/[^a-z]/g, ""),
      description: String(m.description || "").slice(0, 150),
      emotion: String(m.emotion || "").slice(0, 50),
      reason: String(m.reason || "").slice(0, 300),
      hookType: String((m as { hookType?: string }).hookType || "").slice(0, 40),
    }))
    .filter((m) => m.end > m.start && m.end - m.start >= 5)
    // Eliminar solapamientos (quedarse con el de mayor score)
    .sort((a, b) => a.start - b.start)
    .filter((m, _i, arr) => {
      for (const other of arr) {
        if (other === m) continue;
        if (!(m.end <= other.start || m.start >= other.end)) {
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

  let completion;
  try {
    completion = await callLLM(
      [
        {
          role: "system",
          content:
            'Eres un experto en crear títulos virales para clips de TikTok/Shorts. Responde SOLO con JSON: {"description": "...", "category": "..."}. La descripción debe ser un GANCHO potente de máx 80 caracteres (usa mayúsculas para palabras clave, formato "NO ME LO PUEDO CREER cuando..." o "El secreto que..."). Categorías: humor, sorpresa, emocion, accion, frase, reaccion, tension o general. Responde en español.',
        },
        {
          role: "user",
          content: `Crea un título gancho para este fragmento: "${text.slice(0, 300)}"`,
        },
      ],
      0.8
    );
  } catch {
    return NextResponse.json({ description: text.slice(0, 100), category });
  }

  const response = completion?.choices?.[0]?.message?.content;
  if (!response) {
    return NextResponse.json({ description: text.slice(0, 100), category });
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
    description: "Análisis de momentos virales vía LLM del z-ai-web-dev-sdk (con reintentos 429).",
  });
}
