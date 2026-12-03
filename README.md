# ViralCut AI

Plataforma inteligente que transforma vídeos largos y retransmisiones en clips cortos con potencial viral.

## Despliegue en Vercel (¡súper fácil!)

La app guarda los datos en el navegador (localStorage), así que **NO necesitas base de datos**.

### Pasos:

1. **Sube el código a GitHub** (ya lo tienes hecho)

2. **Entra en Vercel**: ve a https://vercel.com y conecta tu repositorio de GitHub

3. **Importa el proyecto**: Vercel detectará que es Next.js automáticamente

4. **Pulsa "Deploy"** — no necesitas configurar ninguna variable de entorno

5. **¡Listo!** Tu app estará en `https://tu-proyecto.vercel.app`

### ¿Qué funciona en Vercel?

- **URLs de YouTube**: pega cualquier enlace de YouTube y se generarán clips
- **Previsualización**: los clips se ven con el reproductor de YouTube (con vídeo y audio)
- **Galería de clips**: miniaturas reales, puntuaciones, categorías
- **Editor**: previsualiza cada clip en su rango exacto

### ¿Qué NO funciona en Vercel?

- Subir archivos de vídeo (Vercel no permite guardar archivos)
- Transcripción automática (requiere Python/Vosk)
- Recorte real de clips (requiere FFmpeg)

Para esas funcionalidad, ejecuta la app en tu ordenador (ver abajo).

---

## Ejecución local (funcionalidad completa)

### Requisitos

- Node.js 18+ o Bun (https://bun.sh)
- FFmpeg (https://ffmpeg.org/download.html)
- Python 3.10+

### Instalación

```bash
git clone https://github.com/TU_USUARIO/viralcut-ai.git
cd viralcut-ai
bun install

# Instalar Python dependencies para transcripción
pip install vosk faster-whisper

# Descargar modelo de Vosk (español, 39MB)
mkdir -p models
cd models
wget https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip
unzip vosk-model-small-es-0.42.zip
mv vosk-model-small-es-0.42 vosk-model-es
cd ..

# Configurar base de datos SQLite local
bun run db:push
bun run db:seed

# Iniciar
bun run dev
```

Abre http://localhost:3000

---

## Tecnologías

- **Frontend**: Next.js 16, TypeScript, Tailwind CSS 4, shadcn/ui
- **Base de datos**: localStorage (Vercel) o SQLite (local)
- **Procesamiento**: FFmpeg, OpenCV (solo local)
- **Transcripción**: Vosk (solo local)
- **IA**: LLM via z-ai-web-dev-sdk

## Licencia

MIT
