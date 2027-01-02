import { useEffect } from "react";
import { ObsView } from "../components/ObsView";
import { applyDisplay, fontByName } from "../lib/display";
import { setLanguage } from "../lib/i18n";
import { useSettings } from "../lib/settings";
import { useLiveState } from "./OutputApp";

/** Halaman untuk OBS Browser Source: hanya teks, selebihnya transparan. */
export function ObsApp() {
  const live = useLiveState();
  const settings = useSettings(console.error);
  applyDisplay(settings);
  setLanguage(settings.uiLanguage);
  useEffect(() => {
    document.documentElement.classList.add("obs-page");
  }, []);
  return <ObsView live={live} look={settings.obsLook} font={fontByName(settings.slideFont)?.family} />;
}
