// Helpers para construir URLs de medios servidos por la API

/** Construye la URL para servir una miniatura desde la API */
export function thumbUrl(thumbnail: string | null | undefined): string | null {
  if (!thumbnail) return null;
  return `/api/files/${encodeURIComponent(thumbnail)}?type=thumb`;
}

/** Construye la URL para servir un vídeo subido desde la API */
export function videoUrl(sourceFile: string | null | undefined): string | null {
  if (!sourceFile) return null;
  return `/api/files/${encodeURIComponent(sourceFile)}?type=video`;
}
