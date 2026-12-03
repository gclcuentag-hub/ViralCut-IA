import { promises as fs } from "fs";
import path from "path";

/** Directorio raíz de almacenamiento de ViralCut AI */
export const STORAGE_ROOT = path.join(process.cwd(), "storage");
export const UPLOADS_DIR = path.join(STORAGE_ROOT, "uploads");
export const CLIPS_DIR = path.join(STORAGE_ROOT, "clips");
export const THUMBS_DIR = path.join(STORAGE_ROOT, "thumbnails");

/** Garantiza que los directorios de almacenamiento existen */
export async function ensureStorageDirs() {
  await Promise.all([
    fs.mkdir(UPLOADS_DIR, { recursive: true }),
    fs.mkdir(CLIPS_DIR, { recursive: true }),
    fs.mkdir(THUMBS_DIR, { recursive: true }),
  ]);
}

/** Sanea un nombre de archivo para uso seguro en disco */
export function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 180);
}
