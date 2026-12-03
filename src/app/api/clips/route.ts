import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

/** GET /api/clips — lista todos los clips (con info del proyecto)
 * Query params opcionales:
 *  - limit: número máximo (default 100)
 *  - projectId: filtrar por proyecto
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(
      Math.max(Number(searchParams.get("limit")) || 100, 1),
      500
    );
    const projectId = searchParams.get("projectId");

    const where = projectId ? { projectId } : undefined;
    const clips = await db.clip.findMany({
      where,
      orderBy: projectId ? { viralScore: "desc" } : { createdAt: "desc" },
      take: limit,
      include: { project: { select: { title: true, platform: true } } },
    });
    return NextResponse.json({ clips });
  } catch (err) {
    console.error("Error listando clips:", err);
    return NextResponse.json(
      { error: "No se pudieron listar los clips." },
      { status: 500 }
    );
  }
}
