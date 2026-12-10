# ViralCut AI

## Instalación (3 pasos)

### Paso 1: Descargar el código
```bash
git clone https://github.com/gclcuentag-hub/ViralCut-IA.git
cd ViralCut-IA
```

### Paso 2: Ejecutar el instalador
```bash
bash setup.sh
```

### Paso 3: Iniciar la aplicación
```bash
bun run dev
```

Abre tu navegador en **http://localhost:3000**

## Uso

1. Ve a **Nuevo proyecto**
2. Pega una URL de YouTube (ej: `https://youtu.be/qQAD-Z7Zs2w`)
3. Pulsa **Analizar vídeo**
4. La app descarga el vídeo automáticamente con yt-dlp
5. Genera clips recortados con efectos virales
6. Descarga los clips como MP4

## Requisitos previos (instalados automáticamente por setup.sh)

- Node.js 18+ → https://nodejs.org
- Python 3.10+ → https://python.org
- yt-dlp (se instala automáticamente)
