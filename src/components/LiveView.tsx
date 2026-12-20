import { useEffect, useState, type Ref } from "react";
import { SlideRenderer } from "./SlideRenderer";
import { mediaUrl, toLiveMedia } from "../lib/media";
import type { LiveState, Media } from "../lib/types";
import { formatRemaining } from "../lib/time";
import { formatClock, logoScreen, messageDuration, propCorners } from "../lib/display";
import type { Corner } from "../lib/settings";

interface Props {
  state: LiveState;
  /** Media logo dari pengaturan. */
  logo?: Media | null;
  /** Foto/video latar layar logo (pengaturan). */
  logoBackground?: Media | null;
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


/** Menampilkan status Live apa adanya: dipakai proyektor dan panel Live operator. */
export function LiveView({ state, logo, logoBackground, churchName, theme, playback, still, animate, scale, videoRef }: Props) {
  const { mode, slide, message, countdown } = state;
  const now = useNow(mode === "countdown");

  const overlay =
    message && mode !== "black" ? (
      <div
        className={message.length <= 40 ? "slide__message slide__message--short" : "slide__message"}
        style={{ "--message-duration": messageDuration(message) } as React.CSSProperties}
      >
        <span>{message}</span>
      </div>
    ) : null;

  // Props (logo/jam kecil di pojok) di atas semua mode kecuali layar hitam.
  const props = state.props ?? { logo: false, clock: false };
  const propsLayer =
    mode !== "black" && (props.logo || props.clock) ? (
      <PropsLayer logo={props.logo && mode !== "logo"} clock={props.clock} media={logo} churchName={churchName} />
    ) : null;
  const layers = (
    <>
      {propsLayer}
      {overlay}
    </>
  );

  const common = { playback, still, animate, scale, videoRef };

  if (mode === "logo") {
    return (
      <LogoScreenView logo={logo} background={logoBackground} churchName={churchName} theme={theme} common={common}>
        {layers}
      </LogoScreenView>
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
        {layers}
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
      textStyle={slide?.style}
      bare={!!state.hideBackground}
      {...common}
    >
      {layers}
    </SlideRenderer>
  );
}

/** Logo dan jam kecil di pojok slide; dua props di pojok yang sama berjajar. */
function PropsLayer({ logo, clock, media, churchName }: { logo: boolean; clock: boolean; media?: Media | null; churchName?: string }) {
  const now = useNow(clock);
  const corners = propCorners();
  const image = media && !media.missing ? toLiveMedia(media, { fit: "contain", dim: 0 }) : null;
  const src = image ? (image.kind === "video" ? image.poster : image.src) : null;
  const items: { corner: Corner; node: React.ReactNode; key: string }[] = [];
  if (logo) {
    items.push({
      corner: corners.logo,
      key: "logo",
      node: src ? (
        <img className="slide__prop slide__prop--logo" src={src} alt="" />
      ) : (
        <span className="slide__prop slide__prop--name">{churchName || "RISEN"}</span>
      ),
    });
  }
  if (clock) {
    items.push({ corner: corners.clock, key: "clock", node: <span className="slide__prop slide__prop--clock">{formatClock(new Date(now))}</span> });
  }
  const used = [...new Set(items.map((i) => i.corner))];
  return (
    <>
      {used.map((corner) => (
        <div key={corner} className={`slide__props slide__props--${corner}`}>
          {items.filter((i) => i.corner === corner).map((i) => (
            <span key={i.key}>{i.node}</span>
          ))}
        </div>
      ))}
    </>
  );
}

/**
 * Layar logo (tombol L) sesuai pengaturan: latar tema, hitam, atau foto/video;
 * gambar logo dengan ukuran pilihan; nama gereja dan teks tambahan di bawahnya.
 * Tanpa gambar logo, nama gereja tampil besar.
 */
export function LogoScreenView({
  logo,
  background,
  churchName,
  theme,
  common,
  children,
}: {
  logo?: Media | null;
  background?: Media | null;
  churchName?: string;
  theme: string;
  common: Omit<React.ComponentProps<typeof SlideRenderer>, "mode" | "theme">;
  children?: React.ReactNode;
}) {
  const cfg = logoScreen();
  const image = logo && !logo.missing ? logo : null;
  const media = cfg.background === "media" && background && !background.missing ? toLiveMedia(background) : null;
  const name = churchName?.trim() || (image ? "" : "Selamat Datang");
  const showName = !!name && (!image || cfg.showName);
  return (
    <SlideRenderer mode="logo" theme={theme} background={media} bare={cfg.background === "black"} {...common}>
      <div className={`logo-screen logo-screen--${cfg.size}${image ? "" : " logo-screen--text"}`}>
        {image && <img className="logo-screen__img" src={mediaUrl(image.path)} alt="" />}
        {showName && <div className="logo-screen__name">{name}</div>}
        {cfg.caption && <div className="logo-screen__caption">{cfg.caption}</div>}
      </div>
      {children}
    </SlideRenderer>
  );
}
