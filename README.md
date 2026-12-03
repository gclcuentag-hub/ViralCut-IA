# ViralCut AI

Plataforma gratuita que transforma vídeos largos, retransmisiones y grabaciones en **clips cortos verticales (9:16)** con potencial viral, usando IA para detectar los mejores momentos.

## Arquitectura (100% compatible con Vercel)

```
┌─────────────────────────────────────────────────────┐
│  NAVEGADOR (cliente)                                 │
│  ├── IndexedDB: blobs de vídeo/audio/clips          │
│  ├── localStorage: metadatos de proyectos/clips     │
│  ├── ffmpeg.wasm: recorte + 9:16 + blur bg         │
│  └── React + Zustand + shadcn/ui (UI en español)     │
└───────────────────────┬─────────────────────────────┘
                        │ (solo IA)
┌───────────────────────▼─────────────────────────────┐
│  VERCEL (serverless)                                 │
│  ├── /api/transcribe → z-ai ASR (audio→texto)        │
│  └── /api/analyze    → z-ai LLM (texto→momentos)     │
└──────────────────────────────────────────────────────┘
```

**No requiere base de datos ni variables de entorno.** Todo el procesamiento de vídeo ocurre en el navegador del usuario con ffmpeg.wasm; la IA se invoca mediante API routes con el SDK gratuito z-ai-web-dev-sdk.

## Flujo de uso

1. **Importar**: sube un vídeo (MP4/MOV/MKV/WebM, hasta 2GB) → se guarda en IndexedDB
2. **Configurar**: tipo de contenido, nº de clips (3-8), duración (15-90s), estilo de subtítulos, idioma, calidad
3. **Analizar**: ffmpeg.wasm extrae el audio y lo trocea en chunks de 25s → ASR transcribe → LLM detecta los mejores momentos con puntuación 0-100
4. **Renderizar**: ffmpeg.wasm recorta cada momento, lo convierte a 9:16 vertical con fondo difuminado (estilo OpusClip), y genera miniaturas
5. **Editar**: editor con previsualización vertical 9:16, recorte, 7 estilos de subtítulos, encuadre, exportación
6. **Exportar**: descarga MP4 individual o ZIP con todos los clips seleccionados

## Características orientadas a viralidad

- **Formato 9:16 vertical** (720×1280 o 1080×1920)
- **Fondo difuminado** (estilo OpusClip) — no recorta contenido
- **IA con prompt experto en viralidad** que prioriza:
  - Gancho potente en el primer segundo (pregunta, revelación, reacción, tensión, curiosidad, estadística, contradicción, cliffhanger)
  - Retención (densidad informativa, loop narrativo, micro-revelaciones)
  - Independencia narrativa (se entiende sin contexto)
- **Puntuación 0-100** con categorías (sorpresa, humor, emoción, acción, frase, reacción, tensión)
- **7 estilos de subtítulos virales**: TikTok Pro, HUD Gaming, Minimalista, Bold Amarillo, Neón Morado, Gancho Rojo, Podcast Sobrio
- **Resaltado de palabras de impacto** (NUNCA, NADIE, SECRETO, INCREÍBLE, etc.) en mayúsculas dentro de los cues
- **Karaoke palabra a palabra** para los estilos que lo soportan

## Tecnologías

- **Next.js 16** (App Router, Turbopack)
- **React 19** + **TypeScript 5**
- **Tailwind CSS 4** + **shadcn/ui** (New York)
- **ffmpeg.wasm** (procesamiento de vídeo en el navegador)
- **z-ai-web-dev-sdk** (ASR + LLM gratuitos, server-side)
- **idb-keyval** (IndexedDB wrapper)
- **JSZip** (exportación de clips en lote)
- **Zustand** (estado del cliente)

## Desarrollo local

```bash
bun install
bun run dev
# abre http://localhost:3000
```

## Despliegue en Vercel

1. Sube el repo a GitHub
2. Conecta el repo en Vercel
3. **No necesitas variables de entorno** (el SDK z-ai se auto-configura)
4. Vercel detecta Next.js automáticamente y ejecuta `next build`
5. Despliegue listo

> Nota: la primera vez que proceses un vídeo, ffmpeg.wasm se descarga desde un CDN (~30MB, tarda ~30s). Después queda cacheado en el navegador.

## Limitaciones conocidas

- **ASR limita a 30s por chunk**: el cliente trocea el audio en segmentos de 25s (con margen) y reconstruye los timestamps.
- **Rate limiting 429**: el LLM y el ASR pueden devolver 429 si hay muchos requests rápidos. El cliente y el servidor implementan reintentos con backoff exponencial.
- **ffmpeg.wasm single-thread**: el filtro `subtitles=` (quemar subtítulos ASS) puede causar `memory access out of bounds` en ciertos vídeos. Por eso, los subtítulos se muestran como overlay HTML/CSS en el editor en lugar de quemarse en el MP4. El usuario puede activar el quemado manualmente por clip si lo necesita.
- **Descarga desde YouTube/Twitch**: no es posible en el navegador (CORS/ToS). El usuario debe descargar el vídeo y subirlo como archivo.

## Estructura del proyecto

```
src/
├── app/
│   ├── api/
│   │   ├── transcribe/route.ts    # ASR (z-ai SDK)
│   │   ├── analyze/route.ts       # LLM detección de momentos (z-ai SDK)
│   │   └── route.ts               # Health check
│   ├── layout.tsx
│   ├── page.tsx                   # AppShell
│   └── globals.css                # Tema oscuro + utilidades
├── components/
│   ├── views/                     # 6 vistas: dashboard, new-project, processing, clips, editor, settings
│   ├── ui/                        # shadcn/ui components
│   ├── app-shell.tsx              # Layout principal
│   ├── sidebar.tsx, top-bar.tsx, footer.tsx
│   └── shared.tsx                 # ViralScoreBadge, StatCard, EmptyState
├── hooks/
│   └── use-projects.ts            # Hooks de carga de proyectos/clips
└── lib/
    ├── ffmpeg-wasm.ts             # Cliente ffmpeg.wasm (recorte, 9:16, blur, thumbnail)
    ├── ai-moments.ts              # Orquestación transcripción + análisis IA
    ├── subtitles.ts               # Generación de cues, SRT, ASS con estilos virales
    ├── idb-storage.ts             # IndexedDB wrapper (robusto a bloqueos)
    ├── local-db.ts                # localStorage para metadatos
    ├── store.ts                   # Zustand store
    ├── types.ts                   # Tipos + constantes (estilos, categorías, etc.)
    └── ...                        # format, env, media, utils, youtube
```

## Licencia

Proyecto open source. Procesamiento 100% en el navegador. IA gratuita vía z-ai-web-dev-sdk.
