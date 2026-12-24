import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { inTauri } from "../lib/bridge";
import { REMOTE_KEYS, api, onLiveChange, onMediaControl, onSettingsChange } from "../lib/api";
import { applyDisplay } from "../lib/display";
import { useSettings } from "../lib/settings";
import { useCustomThemes } from "../lib/customThemes";
import type { LiveState, Media } from "../lib/types";
import { SceneTransition } from "../components/SceneTransition";
import { liveSceneKey } from "../lib/transitions";
import { LiveView } from "../components/LiveView";

/** Logo dari pengaturan, dimuat ulang bila pengaturan atau media berubah. */
export function useLogo(logoId: number | null): Media | null {
  const [logo, setLogo] = useState<Media | null>(null);
  useEffect(() => {
    if (logoId == null) {
      setLogo(null);
      return;
    }
    let alive = true;
    const load = () =>
      api
        .listMedia()
        .then((list) => alive && setLogo(list.find((m) => m.id === logoId) ?? null))
        .catch(console.error);
    void load();
    const unlisten = onSettingsChange(load);
    return () => {
      alive = false;
      void unlisten.then((fn) => fn());
    };
  }, [logoId]);
  return logo;
}

/** Status Live dari Rust: daftarkan pendengar dulu, lalu ambil status awal. */
export function useLiveState(): LiveState {
  const [live, setLive] = useState<LiveState>({ mode: "black", slide: null });
  useEffect(() => {
    const unlisten = onLiveChange(setLive);
    unlisten.then(() => api.getLive()).then(setLive).catch(console.error);
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);
  return live;
}

/**
 * Tombol di jendela proyektor/panggung diteruskan ke operator. Pada mode satu
 * layar (Duplicate) proyektor menutupi operator, sehingga clicker tetap
 * berfungsi. Esc mengembalikan proyektor menjadi jendela.
 */
export function useForwardKeys(onEscape?: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onEscape) {
        onEscape();
        return;
      }
      // Cegah muat ulang halaman (F5/Ctrl+R) di layar ibadah.
      if (e.key === "F5" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "r")) e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.altKey || !REMOTE_KEYS.has(e.key)) return;
      e.preventDefault();
      void api.remoteKey(e.key).catch(console.error);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEscape]);
}

/** Jendela proyektor: hanya menampilkan status Live, tanpa kontrol apa pun. */
function leaveFullscreen() {
  void api.outputWindowed().catch(console.error);
}

export function OutputApp() {
  const live = useLiveState();
  const settings = useSettings(console.error);
  // Tema Saya: dimuat di setiap jendela agar proyektor dan panggung memakai gambar yang sama.
  useCustomThemes(console.error);
  applyDisplay(settings);
  const logo = useLogo(settings.logoMediaId);
  const logoBackground = useLogo(settings.logoBackground === "media" ? settings.logoBackgroundId : null);
  const cornerLogo = useLogo(settings.propLogoId);
  const videoRef = useRef<HTMLVideoElement>(null);
  useForwardKeys(leaveFullscreen);

  useEffect(() => {
    document.body.classList.add("output");
  }, []);

  // Kendali video tayangan dari operator.
  useEffect(() => {
    const unlisten = onMediaControl((action) => {
      const video = videoRef.current;
      if (!video) return;
      if (action === "restart") video.currentTime = 0;
      if (action === "pause") video.pause();
      else void video.play().catch(console.error);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  // Klik ganda: layar penuh / jendela (berguna bila hanya satu monitor).
  const toggleFullscreen = async () => {
    if (!inTauri) return; // Layar HDMI tablet selalu penuh.
    const win = getCurrentWindow();
    await win.setFullscreen(!(await win.isFullscreen()));
  };

  return (
    <main className="output-stage" onDoubleClick={() => void toggleFullscreen().catch(console.error)}>
      <SceneTransition
        className="scene--output"
        scene={live}
        sceneKey={liveSceneKey(live, settings.defaultTheme)}
        textEffect={settings.transition}
        textMs={settings.transitionMs}
        sceneEffect={settings.sceneTransition}
        sceneMs={settings.sceneTransitionMs}
        render={(state, leaving) => (
          <LiveView
            state={leaving ? { ...state, message: null } : state}
            logo={logo}
            logoBackground={logoBackground}
            cornerLogo={cornerLogo}
            churchName={settings.churchName}
            theme={settings.defaultTheme}
            playback
            still={leaving}
            animate={!leaving && settings.transition !== "none"}
            scale={settings.textScale}
            videoRef={leaving ? undefined : videoRef}
          />
        )}
      />
    </main>
  );
}
