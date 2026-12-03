// Detección de entorno para ViralCut AI
// Determina qué funcionalidades están disponibles según el despliegue

/** ¿Estamos en Vercel? */
export const isVercel = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_URL);

/** ¿Estamos en desarrollo local? */
export const isLocal = !isVercel && process.env.NODE_ENV !== "production";

/** ¿FFmpeg está disponible? (no en Vercel) */
export const hasFFmpeg = isLocal;

/** ¿Python/Vosk está disponible? (no en Vercel) */
export const hasPython = isLocal;

/** ¿yt-dlp está disponible? (no en Vercel) */
export const hasYtDlp = isLocal;

/** ¿Almacenamiento de archivos local disponible? (no en Vercel) */
export const hasLocalStorage = isLocal;

/** Mensaje explicativo de las limitaciones del entorno */
export const envInfo = {
  isVercel,
  isLocal,
  hasFFmpeg,
  hasPython,
  hasYtDlp,
  hasLocalStorage,
  features: {
    uploadProcessing: hasLocalStorage,
    transcription: hasPython,
    clipGeneration: hasFFmpeg,
    youtubeDownload: hasYtDlp,
    youTubeEmbed: true, // siempre disponible
  },
  warning: isVercel
    ? "Modo Vercel: la interfaz funciona, pero el procesamiento de vídeo (FFmpeg), la transcripción (Vosk) y el almacenamiento de archivos requieren un VPS o ejecución local. Las URLs de YouTube se previsualizan vía embed."
    : null,
};
