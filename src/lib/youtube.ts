// Utilidades para YouTube — extracción de ID, URLs de embed, miniaturas

/** Extrae el ID de un vídeo de YouTube de varios formatos de URL. */
export function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|m\.youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

/** Detecta si una URL es de YouTube. */
export function isYouTubeUrl(url: string): boolean {
  return extractYouTubeId(url) !== null;
}

/** Construye la URL del reproductor embebido de YouTube.
 *  Parámetros:
 *  - start/end: segundos para recortar el clip
 *  - autoplay: reproducir automáticamente
 *  - mute: silenciar (necesario para autoplay sin interacción)
 */
export function youtubeEmbedUrl(opts: {
  videoId: string;
  start?: number;
  end?: number;
  autoplay?: boolean;
  mute?: boolean;
  controls?: boolean;
}): string {
  const { videoId, start, end, autoplay, mute, controls = true } = opts;
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  });
  if (start !== undefined) params.set("start", String(Math.floor(start)));
  if (end !== undefined) params.set("end", String(Math.ceil(end)));
  if (autoplay) params.set("autoplay", "1");
  if (mute) params.set("mute", "1");
  if (!controls) params.set("controls", "0");
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

/** URL de la miniatura de máxima resolución de un vídeo de YouTube. */
export function youtubeThumbnail(videoId: string, quality: "max" | "hq" | "mq" = "max"): string {
  const map = { max: "maxresdefault", hq: "hqdefault", mq: "mqdefault" };
  return `https://img.youtube.com/vi/${videoId}/${map[quality]}.jpg`;
}

/** Obtiene metadatos de un vídeo de YouTube vía oEmbed (sin API key). */
export async function fetchYouTubeMetadata(url: string): Promise<{
  title: string;
  author: string;
  thumbnail: string;
} | null> {
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: data.title ?? "Vídeo de YouTube",
      author: data.author_name ?? "",
      thumbnail: data.thumbnail_url ?? youtubeThumbnail(extractYouTubeId(url) ?? ""),
    };
  } catch {
    return null;
  }
}

/** Obtiene la duración aproximada de un vídeo de YouTube vía la API pública
 *  de oEmbed no incluye duración. Usamos el iframe API en el cliente en su lugar.
 *  Aquí devolvemos 0 y la duración real se obtiene en el cliente. */
export function youtubeDurationPlaceholder(): number {
  return 0;
}
