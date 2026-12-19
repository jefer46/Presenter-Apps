// Logo RISEN (salib bercahaya dari tulisan RISEN) — dibuat ulang dari desain
// referensi "Animasi Logo layar pembuka": warna #0B0D14, #4338CA, #FFB020.
import { useEffect, useState } from "react";

/** Salib amber dengan cahaya (viewBox 44×96, sama dengan desain). */
function Cross({ animate }: { animate?: boolean }) {
  return (
    <>
      <circle className={animate ? "rz-glow" : undefined} cx="22" cy="14" r="12" fill="#FFB020" opacity="0.35" />
      <rect className={animate ? "rz-v" : undefined} x="15" y="6" width="14" height="86" rx="3" fill="#FFB020" />
      <rect className={animate ? "rz-h" : undefined} x="0" y="26" width="44" height="13" rx="3" fill="#FFB020" />
    </>
  );
}

/** Ikon aplikasi: kotak indigo membulat dengan salib. */
export function RisenMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="risen-mark" width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true">
      <rect x="0" y="0" width="1024" height="1024" rx="230" fill="#4338CA" />
      <g transform="translate(376 215) scale(6.19)">
        <Cross />
      </g>
    </svg>
  );
}

/** Tulisan "R✝SEN" dengan salib sebagai huruf I. */
export function RisenWordmark({ animate = false, tagline = true }: { animate?: boolean; tagline?: boolean }) {
  return (
    <div className={animate ? "rz rz--animate" : "rz"}>
      <h1 className="rz__word" aria-label="RISEN">
        <span className="rz-r" aria-hidden="true">
          R
        </span>
        <svg className="rz__cross" viewBox="0 0 44 96" aria-hidden="true">
          <Cross animate={animate} />
        </svg>
        <span className="rz-s" aria-hidden="true">
          SEN
        </span>
      </h1>
      {tagline && <p className="rz-t rz__tagline">Worship Presenter</p>}
    </div>
  );
}

const SPLASH_KEY = "risen.splash-shown";
/** Lama animasi; layar pembuka mulai memudar di 90% seperti desain. */
const SPLASH_MS = 4400;

/**
 * Layar pembuka saat aplikasi dibuka. Klik atau tekan tombol apa pun
 * untuk melewati. Hanya sekali per sesi (tidak muncul lagi saat muat ulang).
 */
export function Splash() {
  const [phase, setPhase] = useState<"show" | "leave" | "done">(() =>
    sessionStorage.getItem(SPLASH_KEY) ? "done" : "show",
  );

  useEffect(() => {
    if (phase === "done") return;
    sessionStorage.setItem(SPLASH_KEY, "1");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const leaveAt = phase === "show" ? (reduce ? 900 : SPLASH_MS * 0.9) : 0;
    const t1 = window.setTimeout(() => setPhase("leave"), leaveAt);
    const t2 = window.setTimeout(() => setPhase("done"), leaveAt + 450);
    const skip = () => setPhase((p) => (p === "show" ? "leave" : p));
    window.addEventListener("keydown", skip, { once: true });
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("keydown", skip);
    };
  }, [phase]);

  // Ruang kerja disembunyikan selama logo tampil (di Linux, bilah gulir
  // overlay WebKitGTK bisa tergambar di atas lapisan layar pembuka).
  useEffect(() => {
    document.body.classList.toggle("splash-on", phase === "show");
    return () => document.body.classList.remove("splash-on");
  }, [phase]);

  if (phase === "done") return null;
  return (
    <div
      className={phase === "leave" ? "splash is-leaving" : "splash"}
      onClick={() => setPhase("leave")}
      role="presentation"
    >
      <RisenWordmark animate />
    </div>
  );
}
