import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { detectPlatform, isInternalUrl } from "@/lib/format";
import type { AnalysisConfig, ContentType, Platform } from "@/lib/types";

/** GET /api/projects — lista todos los proyectos ordenados por reciente */
export async function GET() {
  try {
    const projects = await db.project.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ projects });
  } catch (err) {
    console.error("Error listando proyectos:", err);
    return NextResponse.json(
      { error: "No se pudieron listar los proyectos." },
      { status: 500 }
    );
  }
}

/** POST /api/projects — crea un nuevo proyecto desde URL o subida */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      title,
      sourceType,
      sourceUrl,
      sourceFile,
      platform: platformOverride,
      thumbnailUrl,
      duration,
      resolution,
      contentType,
      analysisConfig,
      language,
    } = body;

    if (!title || typeof title !== "string") {
      return NextResponse.json(
        { error: "El título es obligatorio." },
        { status: 400 }
      );
    }

    if (sourceType !== "url" && sourceType !== "upload") {
      return NextResponse.json(
        { error: "Tipo de origen no válido." },
        { status: 400 }
      );
    }

    let platform: Platform = "local";
    let validatedUrl: string | null = null;

    if (sourceType === "url") {
      if (!sourceUrl || typeof sourceUrl !== "string") {
        return NextResponse.json(
          { error: "La URL es obligatoria para importación por enlace." },
          { status: 400 }
        );
      }
      // Protección SSRF
      if (isInternalUrl(sourceUrl)) {
        return NextResponse.json(
          {
            error:
              "La URL apunta a una dirección interna no permitida por seguridad.",
          },
          { status: 400 }
        );
      }
      const detected = detectPlatform(sourceUrl);
      if (!detected.valid) {
        return NextResponse.json(
          { error: detected.reason ?? "URL no soportada." },
          { status: 400 }
        );
      }
      platform = (detected.platform as Platform) ?? "other";
      validatedUrl = sourceUrl;
    } else {
      // Subida: sourceFile es la ruta relativa dentro de storage/uploads
      if (!sourceFile) {
        return NextResponse.json(
          { error: "No se ha subido ningún archivo." },
          { status: 400 }
        );
      }
      platform = "local";
    }

    // Validar configuración de análisis
    let configJson: string | null = null;
    if (analysisConfig) {
      const config: AnalysisConfig = {
        contentType: (analysisConfig.contentType as ContentType) ?? "general",
        numClips: Math.min(Math.max(Number(analysisConfig.numClips) || 10, 1), 50),
        minDuration: Math.min(
          Math.max(Number(analysisConfig.minDuration) || 15, 5),
          300
        ),
        maxDuration: Math.min(
          Math.max(Number(analysisConfig.maxDuration) || 60, 15),
          600
        ),
        outputFormat: analysisConfig.outputFormat ?? "9:16",
        prioritize: Array.isArray(analysisConfig.prioritize)
          ? analysisConfig.prioritize
          : [],
        autoSubtitles: analysisConfig.autoSubtitles ?? true,
        language: analysisConfig.language ?? "es",
      };
      configJson = JSON.stringify(config);
    }

    const project = await db.project.create({
      data: {
        title: title.slice(0, 300),
        sourceType,
        sourceUrl: validatedUrl,
        sourceFile: sourceType === "upload" ? sourceFile : null,
        platform,
        thumbnailUrl: thumbnailUrl ?? null,
        duration: Number(duration) || 0,
        resolution: resolution ?? null,
        status: "queued",
        progress: 0,
        currentStage: "downloading",
        analysisConfig: configJson,
        contentType: contentType ?? "general",
        language: language ?? "es",
        momentsCount: 0,
        clipsCount: 0,
      },
    });

    return NextResponse.json({ project }, { status: 201 });
  } catch (err: any) {
    console.error("Error creando proyecto:", err);

    // Detectar errores específicos de Prisma/conexión
    const errorMsg = err?.message || "";
    let userError = "No se pudo crear el proyecto.";

    if (errorMsg.includes("DATABASE_URL") || errorMsg.includes("Can't reach database server")) {
      userError = "Error de base de datos. Si estás en Vercel, configura la variable de entorno DATABASE_URL con una conexión PostgreSQL (Neon, Supabase). Ver README.md.";
    } else if (errorMsg.includes("PrismaClientInitializationError")) {
      userError = "No se pudo conectar a la base de datos. Configura DATABASE_URL en las variables de entorno de Vercel.";
    } else if (errorMsg.includes("relation") && errorMsg.includes("does not exist")) {
      userError = "La base de datos no está inicializada. Ejecuta las migraciones de Prisma (npx prisma db push).";
    }

    return NextResponse.json(
      { error: userError, detail: process.env.NODE_ENV === 'development' ? errorMsg : undefined },
      { status: 500 }
    );
  }
}
