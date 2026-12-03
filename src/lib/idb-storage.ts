// Almacenamiento de blobs (vídeo, audio, clips) en IndexedDB.
// Permite guardar archivos grandes en el navegador sin servidor.
// Los metadatos van en localStorage (local-db.ts); los blobs aquí.

import { get, set, del, createStore, getMany, keys } from "idb-keyval";

// Stores separados para organizar los blobs. Se crean de forma perezosa.
// Si la DB existe pero no tiene los stores (p.ej. tras un borrado manual),
// detectamos el error NotFoundError y recreamos la DB.
let videoStore: ReturnType<typeof createStore> | null = null;
let clipStore: ReturnType<typeof createStore> | null = null;
let audioStore: ReturnType<typeof createStore> | null = null;

const DB_NAME = "viralcut-db";

/** Si la DB está bloqueada (por ejemplo, tras un crash de ffmpeg.wasm que dejó
 *  una conexión abierta), usamos un sufijo incremental para abrir una DB nueva. */
let dbSuffix = 0;

function getDBName(): string {
  return dbSuffix > 0 ? `${DB_NAME}_${dbSuffix}` : DB_NAME;
}

/** Timeout para operaciones IndexedDB (si la DB está bloqueada por ffmpeg.wasm crash). */
const DB_TIMEOUT = 8000;

/** Wrapper con timeout para operaciones idb-keyval. */
async function withTimeout<T>(p: Promise<T>, ms = DB_TIMEOUT): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`IndexedDB timeout after ${ms}ms`)), ms)
    ),
  ]);
}

/** Recrea la DB IndexedDB: incrementa el sufijo del nombre para evitar bloqueos.
 *  Esto es más robusto que deleteDatabase (que se bloquea si hay conexiones abiertas). */
async function recreateDB(): Promise<void> {
  // Incrementar sufijo y resetear las referencias a los stores
  dbSuffix++;
  videoStore = null;
  clipStore = null;
  audioStore = null;
  // Forzar recreación de los stores con el nuevo nombre
  videoStore = createStore(getDBName(), "videos");
  clipStore = createStore(getDBName(), "clips");
  audioStore = createStore(getDBName(), "audio");
  // Pequeña espera para que los stores se inicialicen
  await new Promise((r) => setTimeout(r, 50));
}

function getVideoStore() {
  if (!videoStore) {
    videoStore = createStore(getDBName(), "videos");
  }
  return videoStore;
}
function getClipStore() {
  if (!clipStore) {
    clipStore = createStore(getDBName(), "clips");
  }
  return clipStore;
}
function getAudioStore() {
  if (!audioStore) {
    audioStore = createStore(getDBName(), "audio");
  }
  return audioStore;
}

// ============ VÍDEO ORIGINAL ============

export async function saveVideoBlob(id: string, blob: Blob): Promise<void> {
  try {
    await withTimeout(set(id, blob, getVideoStore()));
  } catch (err) {
    // Si el store no existe, recrear la DB y reintentar una vez
    if (err instanceof DOMException && err.name === "NotFoundError") {
      await recreateDB();
      await withTimeout(set(id, blob, getVideoStore()));
    } else if (err instanceof Error && err.message.includes("timeout")) {
      // DB bloqueada (probablemente por ffmpeg.wasm crash): recrear
      console.warn("[idb] saveVideoBlob timeout, recreando DB…");
      await recreateDB();
      await withTimeout(set(id, blob, getVideoStore()));
    } else {
      throw err;
    }
  }
}

export async function getVideoBlob(id: string): Promise<Blob | undefined> {
  try {
    return await get<Blob>(id, getVideoStore());
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotFoundError") {
      await recreateDB();
      return await get<Blob>(id, getVideoStore());
    }
    return undefined;
  }
}

export async function deleteVideoBlob(id: string): Promise<void> {
  try {
    await del(id, getVideoStore());
  } catch {
    // no fatal
  }
}

// ============ CLIPS RENDERIZADOS ============

export async function saveClipBlob(id: string, blob: Blob): Promise<void> {
  try {
    await withTimeout(set(id, blob, getClipStore()));
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotFoundError") {
      await recreateDB();
      await withTimeout(set(id, blob, getClipStore()));
    } else if (err instanceof Error && err.message.includes("timeout")) {
      console.warn("[idb] saveClipBlob timeout, recreando DB…");
      await recreateDB();
      await withTimeout(set(id, blob, getClipStore()));
    } else {
      throw err;
    }
  }
}

export async function getClipBlob(id: string): Promise<Blob | undefined> {
  try {
    return await get<Blob>(id, getClipStore());
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotFoundError") {
      await recreateDB();
      return await get<Blob>(id, getClipStore());
    }
    return undefined;
  }
}

export async function deleteClipBlob(id: string): Promise<void> {
  try {
    await del(id, getClipStore());
  } catch {
    // no fatal
  }
}

export async function getManyClipBlobs(ids: string[]): Promise<(Blob | undefined)[]> {
  try {
    return await getMany(ids, getClipStore());
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotFoundError") {
      await recreateDB();
      return await getMany(ids, getClipStore());
    }
    return ids.map(() => undefined);
  }
}

// ============ AUDIO TEMPORAL ============

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  try {
    await set(id, blob, getAudioStore());
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotFoundError") {
      await recreateDB();
      await set(id, blob, getAudioStore());
    } else {
      throw err;
    }
  }
}

export async function getAudioBlob(id: string): Promise<Blob | undefined> {
  try {
    return await get<Blob>(id, getAudioStore());
  } catch {
    return undefined;
  }
}

export async function deleteAudioBlob(id: string): Promise<void> {
  try {
    await del(id, getAudioStore());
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
  try {
    const ks = await keys(getClipStore());
    return ks.map((k) => String(k));
  } catch {
    return [];
  }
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
    const videoKeys = await keys(getVideoStore());
    for (const k of videoKeys) {
      const id = String(k);
      if (!validProjectIds.has(id)) {
        await del(id, getVideoStore());
      }
    }
    const clipKeys = await keys(getClipStore());
    for (const k of clipKeys) {
      const id = String(k);
      if (!validClipIds.has(id)) {
        await del(id, getClipStore());
      }
    }
  } catch {
    // no fatal
  }
}

