import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** GET /api — Health check de ViralCut AI */
export function GET() {
  return NextResponse.json({
    ok: true,
    name: "ViralCut AI",
    version: "0.3.0",
    services: {
      transcribe: "/api/transcribe (ASR vía z-ai SDK)",
      analyze: "/api/analyze (LLM vía z-ai SDK)",
    },
    architecture: "100% client-side video processing (ffmpeg.wasm) + server-side AI (z-ai SDK)",
  });
}
