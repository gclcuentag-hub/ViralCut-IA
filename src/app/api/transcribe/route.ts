import { NextRequest, NextResponse } from "next/server";
import ZAI from "z-ai-web-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/transcribe
 * Recibe un chunk de audio (FormData con campo "audio") y devuelve { text }.
 * Usa el ASR del SDK de z-ai (gratuito, sin créditos).
 *
 * IMPORTANTE: el ASR del SDK z-ai limita cada chunk a 30 segundos máx.
 * El cliente trocea el audio en segmentos de 25s con ffmpeg.wasm.
 *
 * Incluye reintentos con backoff exponencial ante rate-limit 429.
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio");
    const language = (formData.get("language") as string) || "es";

    if (!audioFile || !(audioFile instanceof File)) {
      return NextResponse.json(
        { error: "No se recibió el archivo de audio." },
        { status: 400 }
      );
    }

    // Validar tamaño (máximo 4.5MB para encajar en Vercel hobby)
    const MAX_SIZE = 4.5 * 1024 * 1024;
    if (audioFile.size > MAX_SIZE) {
      return NextResponse.json(
        {
          error: `El segmento de audio es demasiado grande (${(audioFile.size / 1024 / 1024).toFixed(2)}MB). Máximo 4.5MB. Usa chunks de 25s.`,
        },
        { status: 413 }
      );
    }

    // Convertir a base64
    const arrayBuffer = await audioFile.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString("base64");

    // Llamar al ASR con reintentos (rate-limit 429 o 5xx transitorios)
    let response;
    let lastError: unknown = null;
    const maxAttempts = 4;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const zai = await ZAI.create();
        response = await zai.audio.asr.create({
          file_base64: base64Audio,
        });
        break;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        // Si es 429 o 5xx transitorio, reintentar con backoff
        if (msg.includes("429") || msg.includes("Too many") || msg.includes("5")) {
          const wait = 1500 * Math.pow(2, attempt);
          console.warn(`[/api/transcribe] intento ${attempt + 1} falló (${msg.slice(0, 80)}), reintentando en ${wait}ms`);
          await new Promise((r) => setTimeout(r, wait));
          continue;
        }
        // Otros errores (400 = duración > 30s, formato inválido, etc.): no reintentar
        throw err;
      }
    }
    if (!response) {
      throw lastError ?? new Error("ASR no respondió tras varios intentos");
    }

    const text = (response?.text ?? "").trim();

    if (!text) {
      return NextResponse.json(
        { text: "", note: "El segmento no produjo texto reconocible." },
        { status: 200 }
      );
    }

    return NextResponse.json({
      text,
      language,
    });
  } catch (err) {
    console.error("[/api/transcribe] Error:", err);
    const message = err instanceof Error ? err.message : "Error desconocido";
    return NextResponse.json(
      { error: `No se pudo transcribir el audio: ${message}` },
      { status: 500 }
    );
  }
}

/** GET: health check */
export function GET() {
  return NextResponse.json({
    ok: true,
    service: "transcribe",
    description: "ASR vía z-ai-web-dev-sdk (con reintentos 429). Límite: 30s por chunk. Envía FormData con campo 'audio'.",
  });
}
