// Pembungkus bertipe untuk perintah Rust (lihat src-tauri/src/commands.rs).

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { DocParagraph } from "./liturgy";
import type {
  BibleInfo,
  BookInfo,
  LiveMode,
  LiveSlide,
  LiveState,
  PassageQuery,
  Service,
  ServiceInput,
  ServiceSummary,
  Song,
  SongInput,
  SongSummary,
  VerseRow,
} from "./types";

export const LIVE_EVENT = "live://changed";

export const api = {
  searchSongs: (query: string) => invoke<SongSummary[]>("songs_search", { query }),
  getSong: (id: number) => invoke<Song | null>("song_get", { id }),
  saveSong: (song: SongInput) => invoke<Song>("song_save", { song }),
  deleteSong: (id: number) => invoke<void>("song_delete", { id }),

  importBible: (path: string, name: string) => invoke<BibleInfo>("bible_import", { path, name }),
  listBibles: () => invoke<BibleInfo[]>("bibles_list"),
  deleteBible: (id: number) => invoke<void>("bible_delete", { id }),
  bibleBooks: (bibleId: number) => invoke<BookInfo[]>("bible_books", { bibleId }),
  biblePassage: (query: PassageQuery) => invoke<VerseRow[]>("bible_passage", { query }),
  bibleSearch: (bibleId: number, query: string) => invoke<VerseRow[]>("bible_search", { bibleId, query }),

  listServices: () => invoke<ServiceSummary[]>("services_list"),
  getService: (id: number) => invoke<Service | null>("service_get", { id }),
  saveService: (service: ServiceInput) => invoke<Service>("service_save", { service }),
  deleteService: (id: number) => invoke<void>("service_delete", { id }),
  duplicateService: (id: number, title: string, date: string | null) =>
    invoke<Service>("service_duplicate", { id, title, date }),
  readDocx: (path: string) => invoke<DocParagraph[]>("docx_read", { path }),

  getLive: () => invoke<LiveState>("live_get"),
  setLiveSlide: (slide: LiveSlide | null) => invoke<LiveState>("live_set_slide", { slide }),
  setLiveMode: (mode: LiveMode) => invoke<LiveState>("live_set_mode", { mode }),

  openOutput: () => invoke<void>("output_open"),
  closeOutput: () => invoke<void>("output_close"),
};

export function onLiveChange(handler: (state: LiveState) => void): Promise<UnlistenFn> {
  return listen<LiveState>(LIVE_EVENT, (event) => handler(event.payload));
}
