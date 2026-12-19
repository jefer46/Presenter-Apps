// Pembungkus bertipe untuk perintah Rust (lihat src-tauri/src/commands.rs).

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { LiveMode, LiveSlide, LiveState, Song, SongInput, SongSummary } from "./types";

export const LIVE_EVENT = "live://changed";

export const api = {
  searchSongs: (query: string) => invoke<SongSummary[]>("songs_search", { query }),
  getSong: (id: number) => invoke<Song | null>("song_get", { id }),
  saveSong: (song: SongInput) => invoke<Song>("song_save", { song }),
  deleteSong: (id: number) => invoke<void>("song_delete", { id }),

  getLive: () => invoke<LiveState>("live_get"),
  setLiveSlide: (slide: LiveSlide | null) => invoke<LiveState>("live_set_slide", { slide }),
  setLiveMode: (mode: LiveMode) => invoke<LiveState>("live_set_mode", { mode }),

  openOutput: () => invoke<void>("output_open"),
  closeOutput: () => invoke<void>("output_close"),
};

export function onLiveChange(handler: (state: LiveState) => void): Promise<UnlistenFn> {
  return listen<LiveState>(LIVE_EVENT, (event) => handler(event.payload));
}
