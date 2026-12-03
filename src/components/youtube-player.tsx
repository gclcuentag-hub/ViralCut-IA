"use client";

import { useEffect, useRef, useState } from "react";

interface YouTubePlayerProps {
  videoId: string;
  start?: number;
  end?: number;
  onDuration?: (duration: number) => void;
  onReady?: () => void;
  className?: string;
  autoplay?: boolean;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoading = false;
let apiLoaded = false;

/** Carga la YouTube IFrame API una sola vez. */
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
        resolve();
      };
    } else {
      // Ya cargando, esperar
      const check = setInterval(() => {
        if (apiLoaded) {
          clearInterval(check);
          resolve();
        }
      }, 100);
    }
  });
}

/** Reproductor de YouTube embebido con control vía IFrame API. */
export function YouTubePlayer({
  videoId,
  start = 0,
  end,
  onDuration,
  onReady,
  className,
  autoplay = false,
}: YouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    loadYouTubeAPI().then(() => {
      if (!mounted || !containerRef.current) return;
      // Limpiar contenedor
      containerRef.current.innerHTML = "";
      const div = document.createElement("div");
      containerRef.current.appendChild(div);

      playerRef.current = new window.YT.Player(div, {
        videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          start: Math.floor(start),
          ...(end ? { end: Math.ceil(end) } : {}),
        },
        events: {
          onReady: (e: any) => {
            setReady(true);
            const dur = e.target.getDuration();
            if (onDuration && dur > 0) onDuration(dur);
            if (autoplay) e.target.playVideo();
            onReady?.();
          },
          onStateChange: (e: any) => {
            // Actualizar duración cuando empiece a reproducir
            if (e.data === window.YT.PlayerState.PLAYING) {
              const d = e.target.getDuration();
              if (onDuration && d > 0) onDuration(d);
            }
          },
        },
      });
    });

    return () => {
      mounted = false;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, [videoId]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ width: "100%", height: "100%" }}
    />
  );
}
