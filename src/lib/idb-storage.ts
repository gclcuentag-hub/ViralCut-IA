// Almacenamiento de blobs (vídeo, audio, clips) en IndexedDB.
// Permite guardar archivos grandes en el navegador sin servidor.
// Los metadatos van en localStorage (local-db.ts); los blobs aquí.

import { get, set, del, createStore, getMany, keys } from "idb-keyval";

// Stores separados para organizar los blobs
const videoStore = createStore("viralcut-db", "videos");
const clipStore = createStore("viralcut-db", "clips");
const audioStore = createStore("viralcut-db", "audio");

// ============ VÍDEO ORIGINAL ============

export async function saveVideoBlob(id: string, blob: Blob): Promise<void> {
  await set(id, blob, videoStore);
}

export async function getVideoBlob(id: string): Promise<Blob | undefined> {
  return await get<Blob>(id, videoStore);
}

export async function deleteVideoBlob(id: string): Promise<void> {
  try {
    await del(id, videoStore);
  } catch {
    // no fatal
  }
}

// ============ CLIPS RENDERIZADOS ============

export async function saveClipBlob(id: string, blob: Blob): Promise<void> {
  await set(id, blob, clipStore);
}

export async function getClipBlob(id: string): Promise<Blob | undefined> {
  return await get<Blob>(id, clipStore);
}

export async function deleteClipBlob(id: string): Promise<void> {
  try {
    await del(id, clipStore);
  } catch {
    // no fatal
  }
}

export async function getManyClipBlobs(ids: string[]): Promise<(Blob | undefined)[]> {
  return await getMany(ids, clipStore);
}

// ============ AUDIO TEMPORAL ============

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  await set(id, blob, audioStore);
}

export async function getAudioBlob(id: string): Promise<Blob | undefined> {
  return await get<Blob>(id, audioStore);
}

export async function deleteAudioBlob(id: string): Promise<void> {
  try {
    await del(id, audioStore);
  } catch {
    // no fatal
  }
}

// ============ UTILIDADES ============

/** Crea un objectURL seguro para un blob almacenado. Devuelve null si no existe. */
export async function createObjectURLFromVideo(id: string): Promise<string | null> {
  const blob = await getVideoBlob(id);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

export async function createObjectURLFromClip(id: string): Promise<string | null> {
  const blob = await getClipBlob(id);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

/** Lista todos los IDs de clips almacenados (para depuración/estadísticas) */
export async function listClipIds(): Promise<string[]> {
  const ks = await keys(clipStore);
  return ks.map((k) => String(k));
}

/** Calcula el uso aproximado de almacenamiento (si el navegador lo soporta) */
export async function getStorageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
  try {
    const est = await navigator.storage.estimate();
    return { usage: est.usage ?? 0, quota: est.quota ?? 0 };
  } catch {
    return null;
  }
}

/** Limpia todos los blobs huérfanos (cuyo proyecto ya no existe). */
export async function cleanupOrphanBlobs(validProjectIds: Set<string>, validClipIds: Set<string>): Promise<void> {
  try {
    const videoKeys = await keys(videoStore);
    for (const k of videoKeys) {
      const id = String(k);
      if (!validProjectIds.has(id)) {
        await del(id, videoStore);
      }
    }
    const clipKeys = await keys(clipStore);
    for (const k of clipKeys) {
      const id = String(k);
      if (!validClipIds.has(id)) {
        await del(id, clipStore);
      }
    }
  } catch {
    // no fatal
  }
}
