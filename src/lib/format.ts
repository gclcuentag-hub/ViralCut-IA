// Utilidades de formato para ViralCut AI

/** Formatea segundos a mm:ss o h:mm:ss */
export function formatDuration(seconds: number): string {
  if (!seconds || seconds < 0) return "0:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Formatea una fecha ISO a formato relativo en español */
export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffMin < 1) return "ahora mismo";
  if (diffMin < 60) return `hace ${diffMin} min`;
  if (diffHour < 24) return `hace ${diffHour} h`;
  if (diffDay < 7) return `hace ${diffDay} d`;
  return date.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
  });
}

/** Color según la puntuación de viralidad */
export function getScoreColor(score: number): string {
  if (score >= 85) return "text-emerald-400";
  if (score >= 70) return "text-violet-400";
  if (score >= 50) return "text-sky-400";
  if (score >= 30) return "text-amber-400";
  return "text-muted-foreground";
}

/** Color de barra según la puntuación */
export function getScoreBarColor(score: number): string {
  if (score >= 85) return "bg-emerald-500";
  if (score >= 70) return "bg-violet-500";
  if (score >= 50) return "bg-sky-500";
  if (score >= 30) return "bg-amber-500";
  return "bg-muted-foreground";
}

/** Etiqueta legible de estado de proyecto */
export function getProjectStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    draft: "Borrador",
    queued: "En cola",
    analyzing: "Analizando",
    analyzed: "Analizado",
    rendering: "Generando clips",
    done: "Completado",
    error: "Error",
  };
  return labels[status] ?? status;
}

/** Color de badge según estado de proyecto */
export function getProjectStatusColor(status: string): string {
  switch (status) {
    case "done":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    case "analyzing":
    case "rendering":
      return "bg-violet-500/15 text-violet-400 border-violet-500/30";
    case "queued":
      return "bg-sky-500/15 text-sky-400 border-sky-500/30";
    case "error":
      return "bg-red-500/15 text-red-400 border-red-500/30";
    case "draft":
      return "bg-muted/40 text-muted-foreground border-border";
    default:
      return "bg-muted/40 text-muted-foreground border-border";
  }
}

/** Valida una URL de vídeo soportada y detecta la plataforma */
export function detectPlatform(url: string): {
  platform: string;
  valid: boolean;
  reason?: string;
} {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (
      host.endsWith("youtube.com") ||
      host.endsWith("youtu.be") ||
      host.endsWith("m.youtube.com")
    ) {
      return { platform: "youtube", valid: true };
    }
    if (host.endsWith("twitch.tv") || host.endsWith("clips.twitch.tv")) {
      return { platform: "twitch", valid: true };
    }
    if (host.endsWith("kick.com")) {
      return { platform: "kick", valid: true };
    }
    // URL genérica de archivo de vídeo
    if (/\.(mp4|mov|mkv|webm|m4v)(\?|$)/i.test(u.pathname)) {
      return { platform: "other", valid: true };
    }
    return {
      platform: "other",
      valid: false,
      reason:
        "Plataforma no reconocida. Soportadas: YouTube, Twitch, Kick o enlace directo a MP4/MOV/MKV/WebM.",
    };
  } catch {
    return { platform: "other", valid: false, reason: "URL no válida." };
  }
}

/** Protección SSRF básica: bloquea IPs/hosts internos */
export function isInternalUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return true;
    }
    // IPs privadas
    if (
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Formatea bytes a tamaño legible */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/** Extensiones de vídeo permitidas */
export const ALLOWED_VIDEO_EXTENSIONS = [
  ".mp4",
  ".mov",
  ".mkv",
  ".webm",
  ".m4v",
];

/** Tamaño máximo de subida: 2 GB */
export const MAX_UPLOAD_SIZE = 2 * 1024 * 1024 * 1024;
