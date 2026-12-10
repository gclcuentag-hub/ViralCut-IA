"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";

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
    if (!apiLoading) {
      apiLoading = true;
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName("script")[0];
      firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);

      window.onYouTubeIframeAPIReady = () => {
        apiLoaded = true;
        apiWaiters.forEach((w) => w());
        apiWaiters.length = 0;
      };
    } else {
      // Already loading, wait
      apiWaiters.push(resolve);
      return;
    }
    apiWaiters.push(resolve);
  });
}

interface YouTubeClipPlayerProps {
  videoId: string;
  startTime: number;
  endTime: number;
  className?: string;
  /** Efectos visuales a aplicar (zoom, etc.) */
  zoomScale?: number;
  shakeAnimation?: boolean;
}

/**
 * Reproductor de YouTube controlado que SOLO reproduce el fragmento
 * entre startTime y endTime. Bloquea el seeking fuera del rango del clip.
 *
 * - Oculta los controles nativos de YouTube (controls=0)
 * - Monitoriza el tiempo continuamente
 * - Si el tiempo pasa de endTime, pausa y reinicia al inicio del clip
 * - Si el tiempo va antes de startTime, salta a startTime
 * - Proporciona controles propios (play/pausa/reiniciar)
 */
export function YouTubeClipPlayer({
  videoId,
  startTime,
  endTime,
  className,
  zoomScale = 1,
  shakeAnimation = false,
}: YouTubeClipPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const monitorRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(startTime);

  // Crear el player cuando el componente se monta
  useEffect(() => {
    let mounted = true;
    let createdPlayer: any = null;

    loadYouTubeAPI().then(() => {
      if (!mounted || !containerRef.current) return;

      // Crear un div para el player
      const playerDiv = document.createElement("div");
      playerDiv.style.width = "100%";
      playerDiv.style.height = "100%";
      containerRef.current.innerHTML = "";
      containerRef.current.appendChild(playerDiv);

      createdPlayer = new window.YT.Player(playerDiv, {
        videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          controls: 0, // Sin controles nativos
          disablekb: 1, // Sin teclado
          iv_load_policy: 3,
          fs: 0, // Sin pantalla completa
          start: Math.floor(startTime),
          end: Math.ceil(endTime),
          autoplay: 0,
        },
        events: {
          onReady: (e: any) => {
            if (!mounted) return;
            setIsReady(true);
            // Posicionar al inicio del clip
            e.target.seekTo(startTime, true);
            e.target.pauseVideo();
          },
          onStateChange: (e: any) => {
            if (!mounted) return;
            const YT = window.YT;
            if (e.data === YT.PlayerState.PLAYING) {
              setIsPlaying(true);
            } else if (e.data === YT.PlayerState.PAUSED) {
              setIsPlaying(false);
            } else if (e.data === YT.PlayerState.ENDED) {
              // Si termina (llegó al end), reiniciar al inicio del clip
              e.target.seekTo(startTime, true);
              e.target.pauseVideo();
              setIsPlaying(false);
            }
          },
          onError: () => {
            if (!mounted) return;
            setIsReady(false);
          },
        },
      });

      playerRef.current = createdPlayer;
    });

    return () => {
      mounted = false;
      if (monitorRef.current) {
        clearInterval(monitorRef.current);
        monitorRef.current = null;
      }
      if (createdPlayer) {
        try {
          createdPlayer.destroy();
        } catch {
          // ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, startTime, endTime]);

  // Monitorizar el tiempo continuamente para bloquear seeking
  useEffect(() => {
    if (!isReady) return;

    monitorRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player || !player.getCurrentTime) return;

      try {
        const t = player.getCurrentTime();

        // Si el tiempo está fuera del rango del clip, forzar de vuelta
        if (t < startTime - 0.5) {
          player.seekTo(startTime, true);
        } else if (t >= endTime) {
          // Llegó al final del clip: pausar y reiniciar
          player.pauseVideo();
          player.seekTo(startTime, true);
          setIsPlaying(false);
        } else {
          setCurrentTime(t);
        }
      } catch {
        // player not ready
      }
    }, 200); // cada 200ms

    return () => {
      if (monitorRef.current) {
        clearInterval(monitorRef.current);
        monitorRef.current = null;
      }
    };
  }, [isReady, startTime, endTime]);

  // Controles
  const handlePlayPause = useCallback(() => {
    const player = playerRef.current;
    if (!player || !isReady) return;

    try {
      const state = player.getPlayerState();
      const YT = window.YT;
      if (state === YT.PlayerState.PLAYING) {
        player.pauseVideo();
      } else {
        // Verificar que estamos dentro del rango
        const t = player.getCurrentTime();
        if (t < startTime || t >= endTime) {
          player.seekTo(startTime, true);
        }
        player.playVideo();
      }
    } catch {
      // ignore
    }
  }, [isReady, startTime, endTime]);

  const handleRestart = useCallback(() => {
    const player = playerRef.current;
    if (!player || !isReady) return;
    try {
      player.seekTo(startTime, true);
      player.playVideo();
    } catch {
      // ignore
    }
  }, [isReady, startTime]);

  const clipDuration = endTime - startTime;
  const progressInClip = isReady
    ? Math.max(0, Math.min(1, (currentTime - startTime) / clipDuration))
    : 0;

  return (
    <div className={className} style={{ position: "relative", overflow: "hidden" }}>
      {/* Contenedor del player con zoom/shake */}
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `scale(${zoomScale})`,
          animation: shakeAnimation ? "shake 0.3s infinite" : "none",
          transition: "transform 0.3s ease",
        }}
      >
        <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
      </div>

      {/* Overlay para bloquear interacción directa con el iframe de YouTube */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 5,
          pointerEvents: "all",
        }}
      />

      {/* Controles propios (play/pausa/reiniciar) */}
      {isReady && (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 20,
            padding: "8px 12px",
            background: "linear-gradient(transparent, rgba(0,0,0,0.8))",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <button
            onClick={handlePlayPause}
            style={{
              background: "rgba(168, 85, 247, 0.9)",
              border: "none",
              borderRadius: "50%",
              width: "36px",
              height: "36px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "white",
            }}
            aria-label={isPlaying ? "Pausar" : "Reproducir"}
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-white" />
            ) : (
              <Play className="h-4 w-4 translate-x-px fill-white" />
            )}
          </button>

          <button
            onClick={handleRestart}
            style={{
              background: "rgba(0,0,0,0.5)",
              border: "none",
              borderRadius: "50%",
              width: "32px",
              height: "32px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "white",
            }}
            aria-label="Reiniciar clip"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          {/* Barra de progreso del clip (no del vídeo completo) */}
          <div
            style={{
              flex: 1,
              height: "4px",
              background: "rgba(255,255,255,0.3)",
              borderRadius: "2px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progressInClip * 100}%`,
                height: "100%",
                background: "linear-gradient(90deg, #a855f7, #3b82f6)",
                borderRadius: "2px",
                transition: "width 0.2s linear",
              }}
            />
          </div>

          {/* Tiempo del clip */}
          <span
            style={{
              color: "white",
              fontSize: "11px",
              fontFamily: "monospace",
              minWidth: "50px",
              textAlign: "right",
            }}
          >
            {formatTime(currentTime - startTime)} / {formatTime(clipDuration)}
          </span>
        </div>
      )}

      {/* Indicador de carga */}
      {!isReady && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.5)",
            zIndex: 15,
          }}
        >
          <div
            style={{
              width: "32px",
              height: "32px",
              border: "3px solid rgba(168, 85, 247, 0.3)",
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

function formatTime(seconds: number): string {
  if (seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
