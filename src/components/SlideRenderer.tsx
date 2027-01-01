import { useState, type CSSProperties, type ReactNode, type Ref } from "react";
import type { LiveMedia, LiveMode, SlideLayer, SlideLayout, SlideStyle } from "../lib/types";
import { SlideElements } from "./SlideElements";
import { RichText } from "./RichText";
import { stripInline } from "../lib/richText";
import { defaultSlideFont, fontByName, slideWidth, textOutlineCss } from "../lib/display";
import { parseCoverText, textWidthFactor, themeById } from "../lib/themes";
import { customLook } from "../lib/customThemes";
import { contentHeight, contentMaxSize, fitSize, parseLine, songTitleExtra, songTitleLayout, type SongTitleLayout } from "../lib/fit";
import { parsePraise, parseSermon } from "../lib/sermon";
import { t } from "../lib/i18n";
import { WartaSlide } from "./WartaSlide";
import { isLightColor, placeTemplate, resolveDesign, resolveTemplate, roleVars, songDesignById } from "../lib/slideDesign";
import { TemplateArt, TemplateText } from "./TemplateArt";

export { isLightColor };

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
  roles,
}: Omit<TextProps, "scale"> & { roles?: Record<string, string>; maxSize: number; caption?: string | null; song?: SongTitleLayout | null }) {
  const lines = text.split("\n").map(parseLine);
  // Judul lagu di atas memakai ±14cqh tinggi slide. Di mode ukuran seragam
  // teks memakai ukuran itu; hanya diperkecil bila (luar biasa) tetap tidak muat.
  const size = fitSize(lines, contentHeight(!!caption, song ?? null), charWidth, maxSize);
  const extra = songTitleExtra(song ?? null);
  // Warna kalimat per peran berlaku juga untuk baris lanjutan, sampai tanda atau judul berikutnya.
  let speaker: string | undefined;
  const lineColors = lines.map((line) => {
    if (line.heading) speaker = undefined;
    else if (line.roleKind) speaker = line.roleKind;
    return speaker ? roles?.[`${speaker}Line`] : undefined;
  });
  return (
    <div
      className={animate ? "slide__text slide__fade" : "slide__text"}
      style={{ fontSize: `${size.toFixed(2)}cqh`, ...(extra ? { marginTop: `${(11 + extra).toFixed(2)}cqh` } : {}) }}
    >
      {lines.map((line, i) => (
        <div
          key={i}
          className={line.heading ? "slide__heading" : line.people ? "slide__line slide__line--people" : "slide__line"}
          style={lineColors[i] ? { color: lineColors[i] } : undefined}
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

/** Ukuran huruf (cqh) terbesar agar teks muat dalam `rows` baris selebar `width` cqh. */
function fitRows(text: string, charWidth: number, width: number, rows: number, max: number): number {
  const len = Math.max(stripInline(text).length, 1);
  for (let size = max; size > 2; size -= 0.25) {
    const perRow = width / (charWidth * size);
    if (Math.ceil(len / perRow) <= rows) return size;
  }
  return 2;
}

function MicIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="17" y="4" width="14" height="24" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M11 22v3a13 13 0 0 0 26 0v-3M24 38v6M16 44h16" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M17 12h5M17 18h5" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}

function NotesIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M24 46V12l30-6v34" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="miter" />
      <path d="M24 20l30-6" stroke="currentColor" strokeWidth="4" />
      <rect x="10" y="40" width="14" height="11" fill="currentColor" />
      <rect x="40" y="34" width="14" height="11" fill="currentColor" />
    </svg>
  );
}

/**
 * Slide khotbah: "KHOTBAH" di paling atas, lalu referensi ayat, tema (besar;
 * hurufnya mengecil bila teks panjang), dan nama pelayan firman — selalu satu slide.
 */
function SermonTitle({ text, charWidth, scale, animate }: TextProps) {
  const f = parseSermon(text);
  const width = 0.8 * slideWidth();
  const refSize = Math.min(5.4 * scale, fitRows(f.reference, charWidth, width * 0.8, 1, 5.4 * scale));
  // Ruang tema cukup untuk 3 baris (4 tanpa pelayan firman); teks panjang memperkecil huruf.
  const themeSize = fitRows(f.theme, charWidth * 1.04, width, f.preacher ? 3 : 4, 8.6 * scale);
  return (
    <div className={animate ? "sermon reading--animate" : "sermon"}>
      <div className="sermon__top">
        <span className="sermon__rule" />
        <MicIcon className="sermon__icon" />
        <span className="sermon__heading">
          <RichText text={f.heading} />
        </span>
        <span className="sermon__rule" />
      </div>
      <div className="sermon__body">
        {f.reference && (
          <div className="sermon__ref" style={{ fontSize: `${refSize.toFixed(2)}cqh` }}>
            <BookIcon className="sermon__ref-icon" />
            <RichText text={f.reference} />
          </div>
        )}
        {f.theme && (
          <div className="sermon__theme-wrap">
            <span className="sermon__label">{t("Tema")}</span>
            <div className="sermon__theme" style={{ fontSize: `${themeSize.toFixed(2)}cqh` }}>
              <RichText text={f.theme} />
            </div>
          </div>
        )}
      </div>
      {f.preacher && (
        <div className="sermon__preacher">
          <span className="sermon__label">{t("Pelayan Firman")}</span>
          <span className="sermon__name">
            <RichText text={f.preacher} />
          </span>
        </div>
      )}
    </div>
  );
}

const EQ_BARS = [40, 72, 55, 92, 64, 100, 58, 80, 44];

/** Slide puji-pujian: ikon not balok, judul besar, bar ekualiser, keterangan (mis. Sebelum Khotbah). */
function PraiseTitle({ text, charWidth, scale, animate }: TextProps) {
  const f = parsePraise(text);
  const width = 0.86 * slideWidth();
  const headingSize = fitRows(f.heading, charWidth * 1.12, width, 1, 15 * scale);
  const subSize = fitRows(f.subtitle.toUpperCase(), charWidth * 1.35, width * 0.8, 1, 5 * scale);
  return (
    <div className={animate ? "praise praise--live reading--animate" : "praise"}>
      <div className="praise__badge">
        <NotesIcon className="praise__icon" />
      </div>
      <div className="praise__heading" style={{ fontSize: `${headingSize.toFixed(2)}cqh` }}>
        <RichText text={f.heading} />
      </div>
      <div className="praise__eq" aria-hidden="true">
        {EQ_BARS.map((h, i) => (
          <i key={i} style={{ "--i": i, "--h": `${h}%` } as CSSProperties} />
        ))}
      </div>
      {f.subtitle && (
        <div className="praise__sub" style={{ fontSize: `${subSize.toFixed(2)}cqh` }}>
          <RichText text={f.subtitle} />
        </div>
      )}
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

/** Slide apa pun: halaman Warta Jemaat digambar terpisah dari tema ibadah. */
export function SlideRenderer(props: Props) {
  if (props.layout === "warta") {
    return (
      <WartaSlide text={props.text ?? ""} mode={props.mode} animate={props.animate} bare={props.bare}>
        {props.children}
      </WartaSlide>
    );
  }
  return <ThemedSlide {...props} />;
}

function ThemedSlide({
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
  // Template, desain judul lagu, dan warna P/J/P+J. Saat latar dibersihkan, template ikut dilepas.
  const design = resolveDesign(textStyle, layer);
  const template =
    (mode === "normal" || mode === "clear") && !bare ? resolveTemplate(design.template, { text, layout, songTitle, caption }) : null;
  Object.assign(vars, roleVars(design.roles));
  const songDesign = songDesignById(design.song?.id);
  if (songDesign) {
    for (const [slot, value] of Object.entries({ ...songDesign.colors, ...design.song?.colors })) vars[`--song-${slot.toLowerCase()}`] = value;
  }
  const templateBg = template ? template.colors[(template.plain && template.def.page) || "bg"] : "";
  if (template) {
    const body = fontByName(textStyle?.font) ?? fontByName(template.def.font);
    const c = template.colors;
    Object.assign(vars, {
      "--slide-text": c.title,
      "--slide-title-color": c.title,
      "--slide-heading": c.text,
      "--slide-people": c.text,
      "--slide-accent": c.text,
      "--slide-caption": c.text,
      "--slide-subtitle": c.text,
      "--slide-shadow": "none",
      "--slide-bg": templateBg,
      ...(body ? { "--slide-font": body.family, "--slide-title-font": body.family } : {}),
    });
  }
  const outline = textOutlineCss(textStyle);
  if (outline) vars["--slide-outline"] = outline;
  // Slide judul pembacaan, khotbah, dan puji-pujian memakai latar dan hiasan tata letak isi.
  const fields = template && !template.plain;
  const placed = fields && mode === "normal" && !layer?.hideText ? placeTemplate(template, { text, caption, layout }, { scale: scale * sizeFactor, font: textStyle?.font }) : null;
  const reading = layout === "reading" || layout === "sermon" || layout === "praise";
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
  const media = visible && !bare && !template ? background ?? (wantsSolid ? null : customBg) : null;
  // Latar warna polos (gaya slide) bila tidak ada foto/video.
  const solid =
    visible && !bare && !template && !media && textStyle?.background && HEX.test(textStyle.background) ? textStyle.background : null;
  if (solid) vars["--slide-solid"] = solid;
  // Kunci berubah saat teks berganti: elemen dibuat ulang dan animasi pudar diputar.
  const key = animate ? `${kind}:${text}` : undefined;
  // Latar bergerak: fase animasi dihitung dari jam dinding saat slide dibuat,
  // sehingga salinan yang sedang ditransisikan tetap selaras.
  const [motionDelay] = useState(() => `${(-((Date.now() / 1000) % 3600)).toFixed(3)}s`);
  const moving = visible && !template && !media && !solid && t.animated && (playback || motion);
  // Ayat: keterangan (mis. "Ulangan 30:13 (TB)") tampil sebagai lencana di atas slide.
  const verse = showText && !fields && kind === "content" && !reading && !songTitle && caption ? splitVerseCaption(caption) : null;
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
      data-theme={visible && !template ? t.id : undefined}
      data-template={template ? template.def.id : undefined}
      data-song={songDesign?.id}
      data-layout={kind}
      data-tone={template ? (isLightColor(templateBg) ? "light" : "dark") : t.tone}
      data-group={visible && !template ? t.group : undefined}
      data-motion={moving ? "" : undefined}
      style={{ ...vars, ...(moving ? { "--md": motionDelay } : {}) } as CSSProperties}
      data-media={media ? media.fit ?? "cover" : undefined}
      data-bare={bare ? "" : undefined}
      data-solid={solid ? (isLightColor(solid) ? "light" : "dark") : undefined}
      data-outline={outline ? "" : undefined}
      data-pos={!template && cfg?.position && cfg.position !== "center" ? cfg.position : undefined}
      data-vpos={!template && cfg?.vertical && cfg.vertical !== "middle" ? cfg.vertical : undefined}
      data-noshadow={cfg && cfg.shadow === false ? "" : undefined}
    >
      {template ? (
        <TemplateArt tpl={template} />
      ) : media ? (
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
      {placed && <TemplateText key={key} placed={placed} animate={animate} />}
      {showText &&
        !fields &&
        (layout === "sermon" ? (
          <SermonTitle key={key} text={text} charWidth={font ? font.charWidth * 1.1 : t.titleCharWidth} scale={scale * sizeFactor} animate={animate} />
        ) : layout === "praise" ? (
          <PraiseTitle key={key} text={text} charWidth={font ? font.charWidth * 1.1 : t.titleCharWidth} scale={scale * sizeFactor} animate={animate} />
        ) : reading ? (
          <ReadingTitle
            key={key}
            text={text}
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
            roles={design.roles}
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
      {showText && !fields && kind === "content" && songTitle && (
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
        </div>
      )}
      {textMode && themeText && caption && !reading && !verse && !fields && <div className="slide__caption">{caption}</div>}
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
