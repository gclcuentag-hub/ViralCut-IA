#!/usr/bin/env python3
"""
ViralCut AI — Descargador de YouTube con yt-dlp
Uso: python3 scripts/yt_download.py <url> <output_path> [quality]
"""
import sys
import json
import os
import subprocess

def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Faltan argumentos"}))
        sys.exit(1)

    url = sys.argv[1]
    output_path = sys.argv[2]
    quality = sys.argv[3] if len(sys.argv) > 3 else "720"

    try:
        cmd = [
            "yt-dlp",
            "-f", f"best[height<={quality}][ext=mp4]/best[height<={quality}]",
            "--merge-output-format", "mp4",
            "-o", output_path,
            "--no-playlist",
            "--no-warnings",
            url
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)

        if result.returncode != 0:
            cmd2 = ["yt-dlp", "-f", f"best[height<={quality}]", "-o", output_path, "--no-playlist", url]
            result2 = subprocess.run(cmd2, capture_output=True, text=True, timeout=300)
            if result2.returncode != 0:
                print(json.dumps({"error": f"yt-dlp falló: {(result.stderr or result2.stderr)[:200]}"}))
                sys.exit(1)

        if not os.path.exists(output_path):
            d = os.path.dirname(output_path)
            base = os.path.basename(output_path).rsplit(".", 1)[0]
            for f in os.listdir(d):
                if f.startswith(base) and f.endswith(".mp4"):
                    os.rename(os.path.join(d, f), output_path)
                    break

        if not os.path.exists(output_path):
            print(json.dumps({"error": "Archivo no encontrado"}))
            sys.exit(1)

        # Metadatos
        info_cmd = ["yt-dlp", "--dump-json", "--no-playlist", url]
        info_result = subprocess.run(info_cmd, capture_output=True, text=True, timeout=30)
        title = "Vídeo de YouTube"
        duration = 0
        if info_result.returncode == 0 and info_result.stdout.strip():
            try:
                info = json.loads(info_result.stdout.strip().split("\n")[0])
                title = info.get("title", title)
                duration = info.get("duration", 0)
            except:
                pass

        print(json.dumps({"ok": True, "file": output_path, "title": title, "duration": duration}))
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)

if __name__ == "__main__":
    main()
