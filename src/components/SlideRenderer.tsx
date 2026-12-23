import { useState, type CSSProperties, type ReactNode, type Ref } from "react";
import type { LiveMedia, LiveMode, SlideLayer, SlideLayout, SlideStyle } from "../lib/types";
import { SlideElements } from "./SlideElements";
import { RichText } from "./RichText";
import { stripInline } from "../lib/richText";
import { defaultSlideFont, fontByName, slideWidth, textOutlineCss } from "../lib/display";
import { parseCoverText, textWidthFactor, themeById } from "../lib/themes";
import { customLook } from "../lib/customThemes";
import { contentHeight, contentMaxSize, fitSize, parseLine, songTitleExtra, songTitleLayout, type SongTitleLayout } from "../lib/fit";

interface Props {
  text?: string;
  caption?: string | null;
  mode?: LiveMode;
  /** Id tema; tanpa nilai = tema bawaan. */
  theme?: string | null;
  /** Bagian template: sampul, isi (bawaan), atau penutup. */
  layout?: SlideLayout | null;
  /** Foto/video latar; menggantikan latar tema. */
  background?: LiveMedia | null;
  /**
   * Putar video sungguhan (hanya jendela proyektor). Di thumbnail dan
   * pratinjau, video diwakili gambar kecilnya agar ringan.
   */
  playback?: boolean;
  /** Jalankan latar bergerak tema meski bukan proyektor (pratinjau besar). */
  motion?: boolean;
  /** Salinan diam (adegan yang sedang ditransisikan keluar): foto tajam, video diwakili gambarnya. */
  still?: boolean;
  /** Teks muncul dengan efek pudar saat berganti (proyektor). */
  animate?: boolean;
  /** Pengali ukuran teks maksimum (pengaturan). */
  scale?: number;
  videoRef?: Ref<HTMLVideoElement>;
  /** Judul lagu yang disorot di atas lirik, dan nomornya. */
  songTitle?: string | null;
  songCode?: string | null;
  /** Gaya teks khusus (huruf, ukuran, warna) di atas tema dan pengaturan. */
  textStyle?: SlideStyle | null;
  /** Lapisan latar dibersihkan: latar hitam polos tanpa foto/video atau hiasan tema. */
  bare?: boolean;
  /** Lapisan bebas: kotak teks, gambar/video, bentuk (editor slide bebas). */
  layer?: SlideLayer | null;
  /** Lapisan tambahan di atas slide, mis. pesan berjalan. */
  children?: ReactNode;
}

/**
 * Ukuran judul sampul: sebesar mungkin, maksimal 3 baris. Tinggi yang
 * tersedia dikurangi baris label dan subjudul agar tidak menabrak tanggal.
 */
function fitTitle(title: string, charWidth: number, width: number, otherLines: number, maxSize: number): number {
  const budget = Math.max(18, 42 - 6.5 * otherLines);
  for (let size = maxSize; size > 4; size -= 0.5) {
    const rows = Math.max(1, Math.ceil((title.length * charWidth * size) / width));
    if (rows <= 3 && rows * 1.1 * size <= budget) return size;
  }
  return 4;
}

interface TextProps {
  text: string;
  charWidth: number;
  scale: number;
  animate: boolean;
}

function ContentText({
  text,
  caption,
  charWidth,
  maxSize,
  animate,
  song,
}: Omit<TextProps, "scale"> & { maxSize: number; caption?: string | null; song?: SongTitleLayout | null }) {
  const lines = text.split("\n").map(parseLine);
  // Judul lagu di atas memakai ±14cqh tinggi slide. Di mode ukuran seragam
  // teks memakai ukuran itu; hanya diperkecil bila (luar biasa) tetap tidak muat.
  const size = fitSize(lines, contentHeight(!!caption, song ?? null), charWidth, maxSize);
  const extra = songTitleExtra(song ?? null);
  return (
    <div
      className={animate ? "slide__text slide__fade" : "slide__text"}
      style={{ fontSize: `${size.toFixed(2)}cqh`, ...(extra ? { marginTop: `${(11 + extra).toFixed(2)}cqh` } : {}) }}
    >
      {lines.map((line, i) => (
        <div
          key={i}
          className={line.heading ? "slide__heading" : line.people ? "slide__line slide__line--people" : "slide__line"}
        >
          {line.role && <span className={`slide__role slide__role--${line.roleKind}`}>{line.role}</span>}
          <RichText text={line.text} />
        </div>
      ))}
    </div>
  );
}

/** "Ulangan 30:13 (TB)" → referensi + terjemahan, untuk lencana ayat di atas slide. */
export function splitVerseCaption(caption: string): { reference: string; version: string | null } {
  const m = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(caption.trim());
  return m && m[1] ? { reference: m[1], version: m[2] } : { reference: caption.trim(), version: null };
}

function BookIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 64 48" aria-hidden="true">
      <path d="M32 10c-7-5-17-6-28-4v34c11-2 21-1 28 4 7-5 17-6 28-4V6c-11-2-21-1-28 4Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <path d="M32 10v34" stroke="currentColor" strokeWidth="3" />
      <path d="M32 0v8M28 3h8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Slide judul pembacaan Alkitab: ikon kitab, judul besar, garis hias,
 * referensi sangat besar, dan nama terjemahan. Semua warna dari tema.
 */
function ReadingTitle({ text, version, charWidth, scale, animate }: TextProps & { version?: string | null }) {
  const [first = "", ...rest] = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const heading = first.replace(/^#+\s*/, "");
  const reference = rest.join(" ");
  const width = 0.84 * slideWidth();
  const fit = (chars: number, max: number) => Math.min(max, width / Math.max(chars * charWidth * 1.08, 1));
  const headingSize = fit(stripInline(heading).length, 10.5 * scale);
  const refSize = fit(stripInline(reference).length, 15 * scale);
  return (
    <div className={animate ? "reading reading--animate" : "reading"}>
      <BookIcon className="reading__icon" />
      <div className="reading__heading" style={{ fontSize: `${headingSize.toFixed(2)}cqh` }}>
        <RichText text={heading} />
      </div>
      <div className="reading__divider" aria-hidden="true">
        <span />
        <i />
        <span />
      </div>
      {reference && (
        <div className="reading__ref" style={{ fontSize: `${refSize.toFixed(2)}cqh` }}>
          <RichText text={reference} />
        </div>
      )}
      {version && <div className="reading__version">{version}</div>}
    </div>
  );
}

function CoverText({ text, charWidth, width, scale, animate }: TextProps & { width: number }) {
  const { kicker, title, subtitle } = parseCoverText(text);
  const size = fitTitle(stripInline(title), charWidth, (width / 100) * slideWidth(), kicker.length + subtitle.length, 15 * scale);
  const subtitleSize = Math.min(4.6, 16 / Math.max(subtitle.length, 1));
  return (
    <div className={animate ? "slide__cover slide__fade" : "slide__cover"}>
      {kicker.map((k, i) => (
        <div key={i} className="slide__kicker">
          <RichText text={k} />
        </div>
      ))}
      <div className="slide__title" style={{ fontSize: `${size.toFixed(2)}cqh` }}>
        <RichText text={title} />
      </div>
      {subtitle.map((s, i) => (
        <div key={i} className="slide__subtitle" style={{ fontSize: `${subtitleSize.toFixed(2)}cqh` }}>
          <RichText text={s} />
        </div>
      ))}
    </div>
  );
}

/**
 * Satu komponen untuk semua tampilan slide: proyektor, pratinjau, dan
 * thumbnail. Ukuran huruf memakai satuan container (cqh) sehingga tata
 * letaknya identik di layar sebesar apa pun.
 */
const HEX = /^#[0-9a-f]{6}$/i;

/** Warna terang (luminans tinggi) memakai teks gelap. */
export function isLightColor(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}

export function SlideRenderer({
  text = "",
  caption,
  mode = "normal",
  theme,
  layout,
  background,
  playback = false,
  still = false,
  motion = false,
  animate = false,
  scale = 1,
  videoRef,
  songTitle,
  songCode,
  textStyle,
  bare = false,
  layer,
  children,
}: Props) {
  const t = themeById(theme);
  // Tema Saya: gambar sendiri sebagai latar, dengan warna dan letak teks pilihan.
  const custom = customLook(t.id);
  const cfg = custom?.config;
  // Huruf: gaya butir > huruf Tema Saya > huruf bawaan pengaturan > huruf tema.
  const font = fontByName(textStyle?.font) ?? fontByName(cfg?.font) ?? fontByName(defaultSlideFont());
  const sizeFactor = Math.min(1.6, Math.max(0.6, textStyle?.size ?? 1));
  const color = textStyle?.color && HEX.test(textStyle.color) ? textStyle.color : null;
  const vars: Record<string, string> = {};
  if (cfg?.textColor) {
    vars["--slide-text"] = cfg.textColor;
    vars["--slide-title-color"] = cfg.textColor;
    vars["--slide-caption"] = cfg.textColor;
  }
  if (cfg?.headingColor) {
    vars["--slide-heading"] = cfg.headingColor;
    vars["--slide-title-color"] = cfg.headingColor;
  }
  if (cfg?.accentColor) vars["--slide-accent"] = cfg.accentColor;
  if (font) {
    vars["--slide-font"] = font.family;
    vars["--slide-title-font"] = font.family;
  }
  const titleFont = textStyle?.font ? null : fontByName(cfg?.titleFont);
  if (titleFont) vars["--slide-title-font"] = titleFont.family;
  if (color) {
    vars["--slide-text"] = color;
    vars["--slide-title-color"] = color;
  }
  const outline = textOutlineCss(textStyle);
  if (outline) vars["--slide-outline"] = outline;
  // Slide judul pembacaan memakai latar dan hiasan tata letak isi.
  const reading = layout === "reading";
  const kind: SlideLayout = reading ? "content" : layout ?? "content";
  const visible = mode !== "black";
  // Mode logo dan hitung mundur juga menampilkan teks (nama gereja, sisa waktu).
  const textMode = mode === "normal" || mode === "logo" || mode === "countdown";
  const themeText = !layer?.hideText;
  const showText = textMode && themeText && text.trim() !== "";
  const elements = mode === "normal" && layer?.elements.length ? layer.elements : null;
  const wantsSolid = !!textStyle?.background && HEX.test(textStyle.background);
  const customBg = custom ? (kind === "content" ? custom.content : custom.cover) : null;
  // Latar khusus (butir/slide) > warna polos > gambar Tema Saya.
  const media = visible && !bare ? background ?? (wantsSolid ? null : customBg) : null;
  // Latar warna polos (gaya slide) bila tidak ada foto/video.
  const solid =
    visible && !bare && !media && textStyle?.background && HEX.test(textStyle.background) ? textStyle.background : null;
  if (solid) vars["--slide-solid"] = solid;
  // Kunci berubah saat teks berganti: elemen dibuat ulang dan animasi pudar diputar.
  const key = animate ? `${kind}:${text}` : undefined;
  // Latar bergerak: fase animasi dihitung dari jam dinding saat slide dibuat,
  // sehingga salinan yang sedang ditransisikan tetap selaras.
  const [motionDelay] = useState(() => `${(-((Date.now() / 1000) % 3600)).toFixed(3)}s`);
  const moving = visible && !media && !solid && t.animated && (playback || motion);
  // Ayat: keterangan (mis. "Ulangan 30:13 (TB)") tampil sebagai lencana di atas slide.
  const verse = showText && kind === "content" && !reading && !songTitle && caption ? splitVerseCaption(caption) : null;
  const songLayout = showText && kind === "content" && songTitle ? songTitleLayout(songTitle, songCode, cfg?.position === "left" || cfg?.position === "right") : null;

  return (
    <div
      className={
        showText && kind === "content" && songTitle && !reading
          ? `slide slide--${mode} slide--song`
          : verse
            ? `slide slide--${mode} slide--verse`
            : `slide slide--${mode}`
      }
      data-theme={visible ? t.id : undefined}
      data-layout={kind}
      data-tone={t.tone}
      data-group={visible ? t.group : undefined}
      data-motion={moving ? "" : undefined}
      style={{ ...vars, ...(moving ? { "--md": motionDelay } : {}) } as CSSProperties}
      data-media={media ? media.fit ?? "cover" : undefined}
      data-bare={bare ? "" : undefined}
      data-solid={solid ? (isLightColor(solid) ? "light" : "dark") : undefined}
      data-outline={outline ? "" : undefined}
      data-pos={cfg?.position && cfg.position !== "center" ? cfg.position : undefined}
      data-vpos={cfg?.vertical && cfg.vertical !== "middle" ? cfg.vertical : undefined}
      data-noshadow={cfg && cfg.shadow === false ? "" : undefined}
    >
      {media ? (
        <MediaLayer media={media} playback={playback && !still} sharp={playback || still} videoRef={videoRef} />
      ) : (
        visible &&
        !bare &&
        !solid && (
          <div className="slide__decor" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        )
      )}
      {showText &&
        (reading ? (
          <ReadingTitle
            key={key}
            text={text}
            version={caption}
            charWidth={font ? font.charWidth * 1.1 : t.titleCharWidth}
            scale={scale * sizeFactor}
            animate={animate}
          />
        ) : kind === "content" ? (
          <ContentText
            key={key}
            text={text}
            caption={caption}
            charWidth={(font?.charWidth ?? t.charWidth) * textWidthFactor(t)}
            maxSize={contentMaxSize(scale, sizeFactor)}
            animate={animate}
            song={songLayout}
          />
        ) : (
          <CoverText
            key={key}
            text={text}
            charWidth={font ? font.charWidth * 1.1 : t.titleCharWidth}
            width={t.coverWidth}
            scale={scale * sizeFactor}
            animate={animate}
          />
        ))}
      {showText && kind === "content" && songTitle && (
        <div
          className={songLayout && songLayout.lines > 1 ? "slide__song slide__song--wrap" : "slide__song"}
          style={songLayout && songLayout.size !== 5.6 ? { fontSize: `${songLayout.size}cqh` } : undefined}
          key={animate ? `song:${songTitle}` : undefined}
        >
          {songCode && <span className="slide__song-code">{songCode}</span>}
          <span className="slide__song-name">{songTitle}</span>
        </div>
      )}
      {verse && (
        <div className="slide__verse" key={animate ? `verse:${caption}` : undefined}>
          <BookIcon className="slide__verse-icon" />
          <span className="slide__verse-ref">{verse.reference}</span>
          {verse.version && <span className="slide__verse-version">{verse.version}</span>}
        </div>
      )}
      {textMode && themeText && caption && !reading && !verse && <div className="slide__caption">{caption}</div>}
      {elements && <SlideElements elements={elements} playback={playback && !still} sharp={playback || still} />}
      {children}
    </div>
  );
}

function MediaLayer({
  media,
  playback,
  sharp,
  videoRef,
}: {
  media: LiveMedia;
  playback: boolean;
  /** Foto memakai berkas aslinya, bukan gambar kecil. */
  sharp: boolean;
  videoRef?: Ref<HTMLVideoElement>;
}) {
  const dim = Math.min(90, Math.max(0, media.dim)) / 100;
  return (
    <div className="slide__media" style={{ "--dim": dim } as React.CSSProperties} aria-hidden="true">
      {media.kind === "video" && playback ? (
        // key = src: slide berganti dengan latar yang sama tidak memutar ulang video.
        <video
          key={media.src}
          ref={videoRef}
          src={media.src}
          poster={media.poster ?? undefined}
          autoPlay
          muted={!media.sound}
          loop={media.loop ?? true}
          playsInline
        />
      ) : media.kind === "video" ? (
        media.poster && <img src={media.poster} alt="" />
      ) : (
        <img src={sharp || !media.poster ? media.src : media.poster} alt="" />
      )}
    </div>
  );
}
