#!/usr/bin/env python3
"""
ViralCut AI — Script de transcripción con Vosk (offline, gratuito)
Uso: python3 transcribe.py <audio_path> <model_size> <language> <output_json>
  - audio_path: ruta al archivo de audio (wav 16kHz mono)
  - model_size: se ignora (Vosk usa modelo fijo) — mantenido por compatibilidad
  - language: es | en | auto (selecciona el modelo de Vosk)
  - output_json: ruta donde guardar el resultado JSON

Salida JSON: {"language": "es", "segments": [{"start": 0.0, "end": 2.5, "text": "..."}], "duration": 123.4}
"""
import sys
import json
import os
import wave
import warnings

warnings.filterwarnings("ignore")

# Ruta base para los modelos de Vosk
MODELS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "models")
MODEL_PATHS = {
    "es": os.path.join(MODELS_DIR, "vosk-model-es"),
    "en": os.path.join(MODELS_DIR, "vosk-model-en"),
}


def get_model_path(language):
    """Devuelve la ruta del modelo para el idioma dado."""
    if language in MODEL_PATHS and os.path.isdir(MODELS_PATHS[language] if False else MODEL_PATHS[language]):
        return MODEL_PATHS[language]
    # Fallback: intentar español si el idioma solicitado no está disponible
    if os.path.isdir(MODEL_PATHS["es"]):
        return MODEL_PATHS["es"]
    return None


def main():
    if len(sys.argv) < 5:
        print(json.dumps({"error": "Argumentos insuficientes"}))
        sys.exit(1)

    audio_path = sys.argv[1]
    # model_size = sys.argv[2]  # ignorado en Vosk
    language_arg = sys.argv[3]
    output_path = sys.argv[4]

    if not os.path.exists(audio_path):
        print(json.dumps({"error": f"Archivo no encontrado: {audio_path}"}))
        sys.exit(1)

    # Determinar idioma
    language = language_arg if language_arg in MODEL_PATHS else "es"

    model_path = get_model_path(language)
    if not model_path:
        print(json.dumps({"error": "No se encontró ningún modelo de Vosk. Descarga un modelo en models/vosk-model-es"}))
        sys.exit(1)

    try:
        from vosk import Model, KaldiRecognizer

        model = Model(model_path)

        # Abrir el WAV
        wf = wave.open(audio_path, "rb")
        if wf.getnchannels() != 1 or wf.getsampwidth() != 2:
            # Re-codificar si no es 16kHz mono 16-bit
            wf.close()
            print(json.dumps({"error": "El audio debe ser WAV 16kHz mono 16-bit"}))
            sys.exit(1)

        sample_rate = wf.getframerate()
        duration = wf.getnframes() / float(sample_rate)

        rec = KaldiRecognizer(model, sample_rate)
        rec.SetWords(True)

        # Procesar en chunks y acumular segmentos
        segments = []
        chunk_size = 4000  # frames por chunk
        while True:
            data = wf.readframes(chunk_size)
            if len(data) == 0:
                break
            if rec.AcceptWaveform(data):
                result = json.loads(rec.Result())
                if result.get("text", "").strip():
                    # Extraer timestamps de las palabras
                    words = result.get("result", [])
                    if words:
                        start = words[0]["start"]
                        end = words[-1]["end"]
                        text = result["text"].strip()
                        segments.append({"start": round(start, 2), "end": round(end, 2), "text": text})

        # Resultado final
        final = json.loads(rec.FinalResult())
        if final.get("text", "").strip():
            words = final.get("result", [])
            if words:
                start = words[0]["start"]
                end = words[-1]["end"]
                segments.append({"start": round(start, 2), "end": round(end, 2), "text": final["text"].strip()})

        wf.close()

        result = {
            "language": language,
            "language_probability": 1.0,
            "duration": round(duration, 2),
            "segments": segments,
            "segment_count": len(segments),
        }

        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)

        print(
            json.dumps(
                {
                    "ok": True,
                    "language": result["language"],
                    "duration": result["duration"],
                    "segment_count": result["segment_count"],
                    "output": output_path,
                },
                ensure_ascii=False,
            )
        )

    except Exception as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
