# Task 6 — NewProjectView (ViralCut AI)

**Agente:** view-builder
**Archivo creado:** `/home/z/my-project/src/components/views/new-project-view.tsx`
**Archivo modificado:** `/home/z/my-project/src/components/ui/sonner.tsx` (añadido `export { toast }`)
**Estado:** Completado · ESLint limpio (exit 0) · TypeScript OK (sin errores en el archivo)

## Qué se construyó

Vista NUEVO PROYECTO (`NewProjectView`) como client component para el shell de ViralCut AI. Texto en español, tema oscuro, paleta violeta/azul/esmeralda (sin índigo).

### Layout general

- Encabezado con badge "NUEVO PROYECTO", título "Crea un nuevo análisis" y descripción.
- Grid `lg:grid-cols-5` con dos columnas:
  - **IZQ (col-span-3)**: tarjetas "Importar vídeo" + "Configuración del análisis".
  - **DER (col-span-2)**: panel sticky (`lg:sticky lg:top-20`) con resumen, nota de privacidad y nota legal.

### Tarjeta "Importar vídeo"

Tabs shadcn con dos pestañas:
- **URL** (icono `Link`): Input con placeholder `https://youtube.com/watch?v=...`, fila de badges de plataformas soportadas (YouTube/Twitch/Kick/MP4-MOV-MKV-WebM con iconos y colores), detección en vivo con `detectPlatform(url)` (vía `useEffect` sobre `url`):
  - Verde con `CheckCircle2` y "Plataforma detectada: {label}" cuando es válida.
  - Ámbar con `AlertTriangle` y el `reason` cuando no es válida.
  - Botón outline "Obtener información" que lanza `toast.info` con mensaje "La obtención automática de metadatos estará disponible en la FASE 2".
- **Subir archivo** (icono `Upload`): dropzone (label con input oculto) borde discontinuo, icono `UploadCloud`, textos requeridos. Soporta click + drag&drop (`onDrop`). Validación cliente de extensión y tamaño (toast error). Subida con `fetch("/api/upload", { method: "POST", body: formData })` (sin Content-Type). Barra `Progress` simulada mientras sube. Chip de éxito con `CheckCircle2`, nombre truncado, `formatBytes`, botón X para limpiar. El título se autoderiva del nombre del archivo (`deriveTitleFromFilename`).

### Tarjeta "Configuración del análisis"

- **Título del proyecto** (Input, required, con asterisco rojo).
- **Tipo de contenido**: grid responsive (2/3 cols) de botones para cada `CONTENT_TYPES`. El seleccionado tiene `ring-1 ring-violet-500/30` + fondo violeta. `aria-pressed` para accesibilidad. Default `general`.
- **Número de clips**: `Slider` 1-30 (default 10) con valor mostrado en un badge violeta y etiquetas 1/30.
- **Duración de los clips**: dos `Select` (mínima/máxima) con opciones de `RECOMMENDED_DURATIONS` (15/30/45/60/90 s). Defaults 15/60. Toast `warning` si la mínima > máxima o viceversa.
- **Formato de salida**: `RadioGroup` con 3 opciones (9:16 default, 1:1, 16:9) renderizadas como tarjetas clicables (Label que envuelve RadioGroupItem) con icono, etiqueta y descripción.
- **Subtítulos automáticos**: `Switch` (default on) con descripción "Transcribir con Whisper y generar subtítulos sincronizados."
- **Idioma del audio**: `Select` con Español/Inglés/Auto-detectar. Default `es`.

### Panel derecho (sticky)

- **Card "Resumen del proyecto"**: lista de filas (`SummaryRow`) con icono + label + valor: Origen, Referencia (truncate con title), Contenido, Clips, Duración, Formato, Subtítulos, Idioma. Valores derivados con `useMemo` implícito.
- **Botón "Analizar vídeo"** (primario, gradiente violeta, full width, icono `Sparkles`):
  - Disabled mientras submitting, sin fuente, o sin título.
  - Spinner `Loader2` mientras envía.
  - `handleSubmit` valida fuente + título + coherencia de duración, POST a `/api/projects` con el body exacto pedido (`title, sourceType, sourceUrl, sourceFile, contentType, analysisConfig: { contentType, numClips, minDuration, maxDuration, outputFormat, autoSubtitles, language }`).
  - En éxito: `upsertProject(project)`, `navigate("processing", { projectId })`, `toast.success`.
  - En error: `toast.error` con el mensaje del API.
- **Card de privacidad** (borde esmeralda): icono `ShieldCheck`, "Procesamiento local", texto exacto "Tus vídeos se procesan localmente en tu equipo. No se suben a servidores externos."
- **Nota legal**: "Solo analiza contenido del que tengas derechos o autorización."

### Detalles técnicos

- `"use client"` en la parte superior.
- `useState` para: `activeTab, url, urlPlatform, uploadFile, uploadProgress, uploading, sourceFile, originalName, title, contentType, numClips, minDuration, maxDuration, outputFormat, autoSubtitles, language, submitting`.
- `useEffect` para detección de plataforma en vivo al cambiar `url` y para prefill del título cuando `urlPlatform` es válido (sin sobrescribir si el usuario ya escribió).
- Import `toast` desde `@/components/ui/sonner` (tuve que añadir `export { toast }` al archivo sonner.tsx porque solo exportaba `Toaster`).
- Componente `SummaryRow` extraído para mantener legibilidad.
- `cn` de `@/lib/utils` para clases condicionales.
- Mapas `PLATFORM_BADGES`, `PLATFORM_LABEL`, `OUTPUT_FORMATS`, `LANGUAGES` para configuración visual.
- `processFile` compartido entre click (vía input change) y drag&drop (vía onDrop), con reset del input (`e.target.value = ""`) para permitir re-selección del mismo archivo.
- Subida con fetch (sin Content-Type) + simulación de progreso con `setInterval` (fetch no expone progreso real de subida).
- Todas las superficies interactivas usan elementos semánticos (button, label, input) y ARIA donde corresponde (`aria-label`, `aria-pressed`, `aria-invalid`, `role="status|alert"`).
- Export con nombre `NewProjectView` y export default.

## Validación

- `bunx eslint src/components/views/new-project-view.tsx src/components/ui/sonner.tsx` → exit 0, sin output.
- `bunx tsc --noEmit --skipLibCheck` → mi archivo sin errores. (Hubo un error inicial `Type 'string | null' is not assignable to type 'string'` en `sourceDetail`, corregido con `originalName ?? "Archivo subido"`).
- Dev server sigue sirviendo `/` con 200 OK.

## Notas

- El botón "Obtener información" es un placeholder intencional (FASE 2) — siempre habilitado, solo lanza toast info.
- El botón "Analizar vídeo" crea el proyecto en la BD y navega a "processing" (FASE 1 = solo creación; el análisis IA real es FASE 3).
- El tipo `OutputFormat` se definió localmente como `"9:16" | "1:1" | "16:9"` para coincidir con `AnalysisConfig.outputFormat`.
