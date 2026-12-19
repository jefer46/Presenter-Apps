import { useEffect, useState, type Ref } from "react";
import { SlideRenderer } from "./SlideRenderer";
import { toLiveMedia } from "../lib/media";
import type { LiveState, Media } from "../lib/types";
import { formatRemaining } from "../lib/time";

interface Props {
  state: LiveState;
  /** Media logo dari pengaturan. */
  logo?: Media | null;
  churchName?: string;
  /** Tema untuk layar logo bila belum ada gambar logo. */
  theme: string;
  /** Jendela proyektor: putar video dan animasi. */
  playback?: boolean;
  animate?: boolean;
  /** Salinan diam untuk transisi keluar. */
  still?: boolean;
  scale?: number;
  videoRef?: Ref<HTMLVideoElement>;
}

/** Waktu sekarang yang diperbarui tiap 250 ms selama `active`. */

export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/** Durasi gulir pesan sebanding dengan panjangnya, agar kecepatan baca tetap. */
function messageDuration(message: string): string {
  return `${Math.max(10, Math.round(message.length * 0.28))}s`;
}

/** Menampilkan status Live apa adanya: dipakai proyektor dan panel Live operator. */
export function LiveView({ state, logo, churchName, theme, playback, still, animate, scale, videoRef }: Props) {
  const { mode, slide, message, countdown } = state;
  const now = useNow(mode === "countdown");

  const overlay =
    message && mode !== "black" ? (
      <div
        className={message.length <= 40 ? "slide__message slide__message--static" : "slide__message"}
        style={{ "--message-duration": messageDuration(message) } as React.CSSProperties}
      >
        <span>{message}</span>
      </div>
    ) : null;

  const common = { playback, still, animate, scale, videoRef };

  if (mode === "logo") {
    if (logo && !logo.missing) {
      return (
        <SlideRenderer mode="logo" theme={theme} background={toLiveMedia(logo, { fit: "contain", dim: 0 })} {...common}>
          {overlay}
        </SlideRenderer>
      );
    }
    return (
      <SlideRenderer mode="logo" theme={theme} layout="cover" text={`# ${churchName || "Selamat Datang"}`} {...common}>
        {overlay}
      </SlideRenderer>
    );
  }

  if (mode === "countdown" && countdown) {
    const left = countdown.until - now;
    return (
      <SlideRenderer
        mode="countdown"
        theme={countdown.theme ?? theme}
        layout="cover"
        background={countdown.background}
        text={`${countdown.title}\n# ${formatRemaining(left)}`}
        {...common}
        animate={false}
      >
        {overlay}
      </SlideRenderer>
    );
  }

  return (
    <SlideRenderer
      mode={mode === "countdown" ? "normal" : mode}
      text={slide?.text}
      caption={slide?.caption}
      songTitle={slide?.songTitle}
      songCode={slide?.songCode}
      theme={slide?.theme ?? theme}
      layout={slide?.layout}
      background={slide?.background}
      {...common}
    >
      {overlay}
    </SlideRenderer>
  );
}
