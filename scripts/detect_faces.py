#!/usr/bin/env python3
"""
ViralCut AI — Detección de rostros con OpenCV para crop inteligente 9:16.
Uso: python3 detect_faces.py <video_path> <output_json>
Salida JSON: {"faces": [{"time": 1.5, "x": 320, "y": 180, "w": 120, "h": 120}, ...],
              "width": 1280, "height": 720, "duration": 25.3}
"""
import sys
import json
import os
import warnings

warnings.filterwarnings("ignore")


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Argumentos insuficientes"}))
        sys.exit(1)

    video_path = sys.argv[1]
    output_path = sys.argv[2]

    if not os.path.exists(video_path):
        print(json.dumps({"error": f"Archivo no encontrado: {video_path}"}))
        sys.exit(1)

    try:
        import cv2

        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            print(json.dumps({"error": "No se pudo abrir el vídeo"}))
            sys.exit(1)

        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        duration = frame_count / fps if fps > 0 else 0

        # Clasificador de rostros Haar Cascade (incluido en OpenCV)
        cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        face_cascade = cv2.CascadeClassifier(cascade_path)

        faces = []
        sample_interval = max(1, int(fps))  # muestrear 1 frame por segundo
        frame_idx = 0

        while True:
            ret, frame = cap.read()
            if not ret:
                break
            if frame_idx % sample_interval == 0:
                time = frame_idx / fps
                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                detected = face_cascade.detectMultiScale(
                    gray, scaleFactor=1.1, minNeighbors=5, minSize=(60, 60)
                )
                for (x, y, w, h) in detected:
                    faces.append({
                        "time": round(time, 2),
                        "x": int(x),
                        "y": int(y),
                        "w": int(w),
                        "h": int(h),
                    })
            frame_idx += 1

        cap.release()

        result = {
            "faces": faces,
            "face_count": len(faces),
            "width": width,
            "height": height,
            "duration": round(duration, 2),
            "fps": round(fps, 2),
        }

        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)

        print(json.dumps({
            "ok": True,
            "face_count": len(faces),
            "width": width,
            "height": height,
            "duration": round(duration, 2),
        }, ensure_ascii=False))

    except Exception as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
