import { NextRequest, NextResponse } from "next/server";
import ZAI from "z-ai-web-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/transcribe
 * Recibe un chunk de audio (FormData con campo "audio") y devuelve { text }.
 * Usa el ASR del SDK de z-ai (gratuito, sin créditos).
 *
 * El cliente trocea el audio en segmentos de ~60s con ffmpeg.wasm y llama
 * a este endpoint una vez por segmento. Luego reconstruye los timestamps.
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
          error: `El segmento de audio es demasiado grande (${(audioFile.size / 1024 / 1024).toFixed(2)}MB). Máximo 4.5MB.`,
        },
        { status: 413 }
      );
    }

    // Convertir a base64
    const arrayBuffer = await audioFile.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString("base64");

    // Llamar al ASR del SDK de z-ai
    const zai = await ZAI.create();
    const response = await zai.audio.asr.create({
      file_base64: base64Audio,
    });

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
    description: "ASR vía z-ai-web-dev-sdk. Envía FormData con campo 'audio'.",
  });
}
