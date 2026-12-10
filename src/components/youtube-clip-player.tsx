"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Play, Pause } from "lucide-react";

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoading = false;
let apiLoaded = false;
const apiWaiters: Array<() => void> = [];

function loadYouTubeAPI(): Promise<void> {
  if (apiLoaded) return Promise.resolve();
  return new Promise((resolve) => {
    apiWaiters.push(resolve);
    if (!apiLoading) {
      apiLoading = true;
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);

      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        apiLoaded = true;
        if (prevReady) prevReady();
        apiWaiters.forEach((w) => w());
        apiWaiters.length = 0;
      };
    }
  });
}

interface YouTubeClipPlayerProps {
  videoId: string;
  startTime: number;
  endTime: number;
  className?: string;
  zoomScale?: number;
  shakeAnimation?: boolean;
  onClipTimeUpdate?: (clipTime: number) => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
}

/**
 * Reproductor de YouTube que SOLO reproduce el fragmento entre startTime y endTime.
 * - Sin controles nativos (controls=0)
 * - Overlay que bloquea toda interacción con el iframe
 * - Monitor que fuerza el tiempo de vuelta al rango del clip
 * - Controles propios simples (play/pausa)
 */
export function YouTubeClipPlayer({
  videoId,
  startTime,
  endTime,
  className,
  zoomScale = 1,
  shakeAnimation = false,
  onClipTimeUpdate,
  onPlayStateChange,
}: YouTubeClipPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const monitorRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1 dentro del clip

  const clipDuration = endTime - startTime;

  // Crear el player
  useEffect(() => {
    let mounted = true;

    loadYouTubeAPI().then(() => {
      if (!mounted || !containerRef.current) return;

      const div = document.createElement("div");
      div.style.width = "100%";
      div.style.height = "100%";
      containerRef.current.innerHTML = "";
      containerRef.current.appendChild(div);

      const player = new window.YT.Player(div, {
        videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          controls: 0,
          disablekb: 1,
          iv_load_policy: 3,
          fs: 0,
          start: Math.floor(startTime),
          end: Math.ceil(endTime),
          autoplay: 0,
        },
        events: {
          onReady: (e: any) => {
            if (!mounted) return;
            setIsReady(true);
            e.target.seekTo(startTime, true);
            e.target.pauseVideo();
          },
          onStateChange: (e: any) => {
            if (!mounted) return;
            const YT = window.YT;
            if (e.data === YT.PlayerState.PLAYING) {
              setIsPlaying(true);
              onPlayStateChange?.(true);
            } else if (e.data === YT.PlayerState.PAUSED) {
              setIsPlaying(false);
              onPlayStateChange?.(false);
            } else if (e.data === YT.PlayerState.ENDED) {
              e.target.seekTo(startTime, true);
              e.target.pauseVideo();
              setIsPlaying(false);
              onPlayStateChange?.(false);
              setProgress(0);
            }
          },
        },
      });

      playerRef.current = player;
    });

    return () => {
      mounted = false;
      if (monitorRef.current) {
        clearInterval(monitorRef.current);
        monitorRef.current = null;
      }
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, [videoId, startTime, endTime]);

  // Monitor: bloquear seeking fuera del rango del clip
  useEffect(() => {
    if (!isReady) return;

    monitorRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player || !player.getCurrentTime) return;

      try {
        const t = player.getCurrentTime();

        if (t < startTime - 1) {
          // Seeking antes del clip: forzar al inicio
          player.seekTo(startTime, true);
        } else if (t >= endTime - 0.3) {
          // Llegó al final del clip: pausar y reiniciar
          player.pauseVideo();
          player.seekTo(startTime, true);
          setIsPlaying(false);
          onPlayStateChange?.(false);
          setProgress(0);
        } else {
          // Dentro del rango: actualizar progreso
          const clipTime = t - startTime;
          const pct = Math.max(0, Math.min(1, clipTime / clipDuration));
          setProgress(pct);
          onClipTimeUpdate?.(clipTime);
        }
      } catch {
        // ignore
      }
    }, 150);

    return () => {
      if (monitorRef.current) {
        clearInterval(monitorRef.current);
        monitorRef.current = null;
      }
    };
  }, [isReady, startTime, endTime, clipDuration, onClipTimeUpdate, onPlayStateChange]);

  const togglePlay = useCallback(() => {
    const player = playerRef.current;
    if (!player || !isReady) return;

    try {
      const t = player.getCurrentTime();
      if (t < startTime || t >= endTime - 0.3) {
        player.seekTo(startTime, true);
      }
      if (isPlaying) {
        player.pauseVideo();
      } else {
        player.playVideo();
      }
    } catch {
      // ignore
    }
  }, [isReady, isPlaying, startTime, endTime]);

  return (
    <div className={className} style={{ position: "relative", overflow: "hidden", background: "#000" }}>
      {/* Contenedor del player con zoom */}
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `scale(${zoomScale})`,
          animation: shakeAnimation ? "shake 0.3s infinite" : "none",
          transition: "transform 0.3s ease",
          pointerEvents: "none", // Bloquear interacción con el iframe
        }}
      >
        <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
      </div>

      {/* Overlay que bloquea TODA interacción */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 10,
          background: "transparent",
        }}
      />

      {/* Botón play/pausa centrado (solo cuando está pausado) */}
      {!isPlaying && isReady && (
        <button
          onClick={togglePlay}
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 20,
            background: "rgba(168, 85, 247, 0.9)",
            border: "none",
            borderRadius: "50%",
            width: "56px",
            height: "56px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
          aria-label="Reproducir clip"
        >
          <Play className="h-6 w-6 translate-x-0.5 fill-white text-white" />
        </button>
      )}

      {/* Barra de progreso del clip (no del vídeo completo) */}
      {isReady && (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 20,
            padding: "8px 12px",
            background: "linear-gradient(transparent, rgba(0,0,0,0.7))",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <button
            onClick={togglePlay}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "white",
              padding: 0,
            }}
            aria-label={isPlaying ? "Pausar" : "Reproducir"}
          >
            {isPlaying ? (
              <Pause className="h-5 w-5 fill-white" />
            ) : (
              <Play className="h-5 w-5 translate-x-0.5 fill-white" />
            )}
          </button>

          <div
            style={{
              flex: 1,
              height: "4px",
              background: "rgba(255,255,255,0.2)",
              borderRadius: "2px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progress * 100}%`,
                height: "100%",
                background: "linear-gradient(90deg, #a855f7, #3b82f6)",
                borderRadius: "2px",
              }}
            />
          </div>

          <span
            style={{
              color: "rgba(255,255,255,0.8)",
              fontSize: "11px",
              fontFamily: "monospace",
              minWidth: "40px",
              textAlign: "right",
            }}
          >
            {Math.floor(progress * clipDuration)}s / {Math.ceil(clipDuration)}s
          </span>
        </div>
      )}

      {/* Loading */}
      {!isReady && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 15,
            background: "rgba(0,0,0,0.6)",
          }}
        >
          <div
            style={{
              width: "36px",
              height: "36px",
              border: "3px solid rgba(168, 85, 247, 0.2)",
              borderTopColor: "#a855f7",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
        </div>
      )}
    </div>
  );
}
