// Detección de entorno para ViralCut AI.
// En la nueva arquitectura, todo el procesamiento es client-side (ffmpeg.wasm).
// El servidor sólo expone las API routes de IA (z-ai SDK).

/** ¿Estamos en el navegador? (client-side) */
export const isClient = typeof window !== "undefined";

/** ¿Estamos en producción? */
export const isProduction = process.env.NODE_ENV === "production";

/** ¿Estamos en Vercel? */
export const isVercel =
  process.env.VERCEL === "1" || Boolean(process.env.NEXT_PUBLIC_VERCEL_URL);
