import { useEffect } from "react";
import { RichText } from "../components/RichText";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useNow } from "../components/LiveView";
import { formatRemaining } from "../lib/time";
import { useForwardKeys, useLiveState } from "./OutputApp";
import { splitRole } from "../lib/roles";
import { resolveDesign, roleVars } from "../lib/slideDesign";
import { applyDisplay } from "../lib/display";
import { useSettings } from "../lib/settings";
import { useCustomThemes } from "../lib/customThemes";
import { pagePlainText } from "../lib/warta";
import { locale, setLanguage, t } from "../lib/i18n";

const MODE_LABEL: Record<string, string> = {
  black: "LAYAR HITAM",
  clear: "TEKS DISEMBUNYIKAN",
  logo: "LOGO",
  countdown: "HITUNG MUNDUR",
};

/** Baris slide tanpa penanda "# " dan "P:"/"J:" yang diringkas. */
function StageText({ text, className }: { text: string; className: string }) {
  return (
    <div className={className}>
      {text.split("\n").map((line, i) => {
        if (line.startsWith("# ")) return <div key={i} className="stage__heading"><RichText text={line.slice(2)} /></div>;
        const r = splitRole(line);
        return r ? (
          <div key={i}>
            <span className={`stage__role slide__role--${r.kind}`}>{r.role}</span>
            <RichText text={r.text} />
          </div>
        ) : (
          <div key={i}>
            <RichText text={line} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * Layar panggung (confidence monitor) untuk pemusik, pemimpin pujian, dan
 * pengkhotbah: slide sekarang, slide berikutnya, jam, dan hitung mundur.
 * Teks tetap tampil walau proyektor sedang hitam.
 */
export function StageApp() {
  const live = useLiveState();
  const settings = useSettings(console.error);
  // Tema Saya: dimuat di setiap jendela agar proyektor dan panggung memakai gambar yang sama.
  useCustomThemes(console.error);
  applyDisplay(settings);
  setLanguage(settings.uiLanguage);
  const now = useNow(true);
  useForwardKeys();

  useEffect(() => {
    document.body.classList.add("output");
  }, []);

  const toggleFullscreen = async () => {
    const win = getCurrentWindow();
    await win.setFullscreen(!(await win.isFullscreen()));
  };

  const clock = new Date(now).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  // Sembunyikan 30 detik setelah waktu habis agar tidak terus menampilkan 00:00.
  const countdown =
    live.countdown && live.countdown.until - now > -30_000 ? formatRemaining(live.countdown.until - now) : null;
  const status = MODE_LABEL[live.mode] ? t(MODE_LABEL[live.mode]) : undefined;

  return (
    <main className="stage" style={roleVars(resolveDesign(live.slide?.style, live.slide?.layer).roles) as React.CSSProperties} onDoubleClick={() => void toggleFullscreen().catch(console.error)}>
      <header className="stage__bar">
        <span className="stage__clock">{clock}</span>
        {countdown && <span className="stage__countdown">⏱ {countdown}</span>}
        <span className="spacer" />
        {status && <span className="stage__status">{status}</span>}
        <span className="stage__title">
          {live.slide ? `${live.slide.title} — ${live.slide.label}` : t("Belum ada slide")}
        </span>
      </header>
      <section className="stage__current">
        {live.slide?.text ? (
          <StageText text={live.slide.layout === "warta" ? pagePlainText(live.slide.text) : live.slide.text} className="stage__text" />
        ) : (
          <p className="stage__empty">—</p>
        )}
      </section>
      <section className="stage__next">
        <h2>
          {t("Berikutnya")}
          {live.next ? ` · ${live.next.title} — ${live.next.label}` : ""}
        </h2>
        {live.next?.text ? <StageText text={live.next.layout === "warta" ? pagePlainText(live.next.text) : live.next.text} className="stage__next-text" /> : <p>—</p>}
      </section>
      {live.message && <footer className="stage__message">{t("Pesan di layar: {text}", { text: live.message })}</footer>}
    </main>
  );
}
