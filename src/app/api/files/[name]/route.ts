import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { UPLOADS_DIR, THUMBS_DIR, CLIPS_DIR } from "@/lib/storage";

/** GET /api/files/[name]?type=video|thumb
 *  Sirve un archivo de storage con soporte HTTP Range para streaming de vídeo.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  const { name } = await params;
  const type = req.nextUrl.searchParams.get("type") ?? "video";
  const fromClips = req.nextUrl.searchParams.get("clips") === "1";

  // Sanea el nombre para evitar path traversal
  const safeName = path.basename(name);
  if (safeName !== name) {
    return NextResponse.json({ error: "Nombre no válido." }, { status: 400 });
  }

  // Determinar directorio: clips recortados van a CLIPS_DIR
  const dir =
    type === "thumb" ? THUMBS_DIR : fromClips ? CLIPS_DIR : UPLOADS_DIR;
  const filePath = path.join(dir, safeName);

  try {
    const stat = await fs.stat(filePath);
  } catch {
    return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  }

  const stat = await fs.stat(filePath);
  const fileSize = stat.size;

  // Determinar content-type
  const ext = path.extname(safeName).toLowerCase();
  const contentTypes: Record<string, string> = {
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".mkv": "video/x-matroska",
    ".webm": "video/webm",
    ".m4v": "video/x-m4v",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".zip": "application/zip",
    ".srt": "text/plain",
  };
  const contentType = contentTypes[ext] ?? "application/octet-stream";

  // Soporte de HTTP Range para streaming
  const range = req.headers.get("range");
  if (range && type === "video") {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;
      const chunkSize = end - start + 1;
      const fileHandle = await fs.open(filePath, "r");
      const buffer = Buffer.alloc(chunkSize);
      await fileHandle.read(buffer, 0, chunkSize, start);
      await fileHandle.close();

      return new NextResponse(buffer, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=3600",
        },
      });
    }
  }

  // Respuesta completa (miniaturas o vídeos sin range)
  const data = await fs.readFile(filePath);
  return new NextResponse(data, {
    status: 200,
    headers: {
      "Content-Length": String(fileSize),
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=3600",
      "Accept-Ranges": "bytes",
    },
  });
}
