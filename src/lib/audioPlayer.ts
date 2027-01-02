// Pemutar musik latar/iringan di layar operator. Satu elemen audio dipakai
// selama aplikasi berjalan, jadi musik tetap berbunyi saat berpindah tab.

import { useCallback, useEffect, useRef, useState } from "react";
import { mediaUrl } from "./media";
import { saveSetting } from "./settings";
import type { Audio as AudioTrack } from "./types";
import { t } from "./i18n";

export type AudioRepeat = "off" | "all" | "one";
const FADE_MS = 3000;

/** Lagu berikutnya/sebelumnya yang file-nya ada; null = selesai. */
export function neighbour(list: Pick<AudioTrack, "id" | "missing">[], id: number | null, delta: 1 | -1, wrap: boolean): number | null {
  const at = list.findIndex((a) => a.id === id);
  for (let n = 1; n <= list.length; n++) {
    const i = at + delta * n;
    if (!wrap && (i < 0 || i >= list.length)) return null;
    const track = list[((i % list.length) + list.length) % list.length];
    if (!track.missing) return track.id;
  }
  return null;
}

export interface AudioPlayer {
  current: AudioTrack | null;
  playing: boolean;
  fading: boolean;
  time: number;
  duration: number;
  volume: number;
  setVolume: (volume: number) => void;
  play: (track: AudioTrack) => void;
  toggle: () => void;
  skip: (delta: 1 | -1) => void;
  seek: (seconds: number) => void;
  fadeOut: () => void;
  stop: () => void;
}

export function useAudioPlayer(list: AudioTrack[], savedVolume: number, repeat: AudioRepeat, onError: (e: unknown) => void): AudioPlayer {
  const [el] = useState(() => new Audio());
  const [currentId, setCurrentId] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [fading, setFading] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setLevel] = useState(savedVolume);
  const saving = useRef<number | null>(null);
  useEffect(() => {
    // Selama penggeser digerakkan, nilai tersimpan yang lama diabaikan.
    if (saving.current === null) setLevel(savedVolume);
  }, [savedVolume]);
  const setVolume = useCallback(
    (v: number) => {
      setLevel(v);
      if (saving.current !== null) window.clearTimeout(saving.current);
      saving.current = window.setTimeout(() => {
        saving.current = null;
        void saveSetting("audioVolume", v).catch(onError);
      }, 400);
    },
    [onError],
  );
  const fade = useRef<number | null>(null);
  const current = list.find((a) => a.id === currentId) ?? null;
  const latest = useRef({ list, currentId, volume, repeat });
  latest.current = { list, currentId, volume, repeat };

  const endFade = useCallback(() => {
    if (fade.current !== null) window.clearInterval(fade.current);
    fade.current = null;
    setFading(false);
    el.volume = latest.current.volume;
  }, [el]);

  const play = useCallback(
    (track: AudioTrack) => {
      endFade();
      el.src = mediaUrl(track.path);
      setCurrentId(track.id);
      setTime(0);
      setDuration(0);
      el.play().catch((e: unknown) => {
        // Diganti lagu lain sebelum sempat berbunyi: bukan kesalahan.
        if (!(e instanceof DOMException && e.name === "AbortError")) onError(t("“{name}” tidak bisa diputar.", { name: track.name }));
      });
    },
    [el, endFade, onError],
  );

  const stop = useCallback(() => {
    endFade();
    el.pause();
    el.removeAttribute("src");
    el.load();
    setCurrentId(null);
    setTime(0);
    setDuration(0);
  }, [el, endFade]);

  const skip = useCallback(
    (delta: 1 | -1) => {
      const { list: all, currentId: id } = latest.current;
      const next = all.find((a) => a.id === neighbour(all, id, delta, true));
      if (next) play(next);
    },
    [play],
  );

  useEffect(() => {
    const onEnded = () => {
      const { list: all, currentId: id, repeat: mode } = latest.current;
      if (mode === "one") {
        el.currentTime = 0;
        void el.play().catch(onError);
        return;
      }
      const next = mode === "all" ? all.find((a) => a.id === neighbour(all, id, 1, true)) : undefined;
      if (next) play(next);
    };
    const sync = () => {
      setPlaying(!el.paused && !el.ended);
      setTime(el.currentTime);
      setDuration(Number.isFinite(el.duration) ? el.duration : 0);
    };
    const events = ["play", "pause", "ended", "timeupdate", "durationchange", "seeked"];
    events.forEach((name) => el.addEventListener(name, sync));
    el.addEventListener("ended", onEnded);
    return () => {
      events.forEach((name) => el.removeEventListener(name, sync));
      el.removeEventListener("ended", onEnded);
    };
  }, [el, play, onError]);

  useEffect(() => () => el.pause(), [el]);

  useEffect(() => {
    if (fade.current === null) el.volume = volume;
  }, [el, volume]);

  // Lagu yang sedang dimuat dihapus dari daftar.
  useEffect(() => {
    if (currentId !== null && !current) stop();
  }, [currentId, current, stop]);

  const toggle = useCallback(() => {
    endFade();
    if (el.paused) void el.play().catch(onError);
    else el.pause();
  }, [el, endFade, onError]);

  const seek = useCallback(
    (seconds: number) => {
      el.currentTime = seconds;
      setTime(seconds);
    },
    [el],
  );

  const fadeOut = useCallback(() => {
    if (el.paused || fade.current !== null) return;
    setFading(true);
    const from = el.volume;
    const started = Date.now();
    fade.current = window.setInterval(() => {
      const left = 1 - (Date.now() - started) / FADE_MS;
      if (left > 0) {
        el.volume = from * left;
        return;
      }
      el.pause();
      endFade();
    }, 50);
  }, [el, endFade]);

  return { current, playing, fading, time, duration, volume, setVolume, play, toggle, skip, seek, fadeOut, stop };
}

/** 75 → "1:15". */
export function clockOf(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(mm).padStart(2, "0")}` : mm}:${String(s % 60).padStart(2, "0")}`;
}
