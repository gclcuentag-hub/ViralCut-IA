"use client";
// Helpers para construir URLs de medios en la arquitectura client-side.
// Los blobs se sirven desde IndexedDB vía objectURL, no desde la API.

/** Construye un objectURL para un vídeo almacenado en IndexedDB. */
export async function videoObjectURL(videoBlobId: string | null): Promise<string | null> {
  if (!videoBlobId) return null;
  const { getVideoBlob } = await import("@/lib/idb-storage");
  const blob = await getVideoBlob(videoBlobId);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

/** Construye un objectURL para un clip renderizado almacenado en IndexedDB. */
export async function clipObjectURL(clipBlobId: string | null): Promise<string | null> {
  if (!clipBlobId) return null;
  const { getClipBlob } = await import("@/lib/idb-storage");
  const blob = await getClipBlob(clipBlobId);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

/** Descarga un blob como archivo en el navegador. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Convierte un título a un nombre de archivo seguro. */
export function safeFilename(title: string, extension = "mp4"): string {
  const safe = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // quitar acentos
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 60);
  return `${safe || "clip"}.${extension}`;
}
