import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** GET /api/stats — estadísticas agregadas para el dashboard */
export async function GET() {
  try {
    const totalProjects = await db.project.count();
    const doneProjects = await db.project.count({
      where: { status: "done" },
    });
    const analyzingProjects = await db.project.count({
      where: { status: { in: ["analyzing", "rendering", "queued"] } },
    });
    const totalClips = await db.clip.count();
    const readyClips = await db.clip.count({
      where: { status: { in: ["ready", "edited", "exported"] } },
    });

    // Puntuación media de clips listos
    const scoreAgg = await db.clip.aggregate({
      _avg: { viralScore: true },
      _max: { viralScore: true },
      where: { status: { in: ["ready", "edited", "exported"] } },
    });

    // Clips recientes
    const recentClips = await db.clip.findMany({
      take: 6,
      orderBy: { createdAt: "desc" },
      include: { project: { select: { title: true, platform: true } } },
    });

    // Proyectos recientes
    const recentProjects = await db.project.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      totals: {
        projects: totalProjects,
        doneProjects,
        analyzingProjects,
        clips: totalClips,
        readyClips,
      },
      score: {
        average: Math.round(scoreAgg._avg.viralScore ?? 0),
        best: scoreAgg._max.viralScore ?? 0,
      },
      recentClips,
      recentProjects,
    });
  } catch (err) {
    console.error("Error en stats:", err);
    return NextResponse.json(
      { error: "No se pudieron obtener las estadísticas." },
      { status: 500 }
    );
  }
}
