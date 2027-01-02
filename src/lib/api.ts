// Pembungkus bertipe untuk perintah Rust (lihat src-tauri/src/commands.rs).

import type { PptxSlide } from "./pptx";
import { invoke, listen, type UnlistenFn } from "./bridge";
import type { DocParagraph } from "./liturgy";
import type {
  Audio,
  BibleInfo,
  CustomTheme,
  CustomThemeConfig,
  BookInfo,
  Countdown,
  SongImportReport,
  LiveMode,
  LiveSlide,
  LiveState,
  Media,
  MonitorInfo,
  PassageQuery,
  Service,
  ServiceInput,
  ServiceSummary,
  Song,
  SongInput,
  SongSource,
  SongSummary,
  VerseRow,
} from "./types";

export const LIVE_EVENT = "live://changed";
export const SETTINGS_EVENT = "settings://changed";
export const MENU_EVENT = "menu://action";
export const MEDIA_CONTROL_EVENT = "media://control";

export const DISPLAY_EVENT = "display://changed";
export const REMOTE_KEY_EVENT = "remote://key";

export type MediaControl = "play" | "pause" | "restart";

/** Keadaan monitor dan jendela proyektor (display.rs). */
export interface DisplayStatus {
  monitorCount: number;
  /** Lebih dari satu monitor: mode Extend. */
  extended: boolean;
  outputOpen: boolean;
  outputFullscreen: boolean;
  outputMonitor: string | null;
}

export const api = {
  /** `source`: "" = lagu manual, nama file = satu file impor, null = semua. */
  searchSongs: (query: string, source: string | null = null) => invoke<SongSummary[]>("songs_search", { query, source }),
  songSources: () => invoke<SongSource[]>("song_sources"),
  getSong: (id: number) => invoke<Song | null>("song_get", { id }),
  saveSong: (song: SongInput) => invoke<Song>("song_save", { song }),
  /** Hasilnya: id butir ibadah yang tertaut ke lagu itu (untuk urungkan). */
  deleteSong: (id: number) => invoke<number[]>("song_delete", { id }),
  restoreSong: (song: SongInput, linked: number[]) => invoke<Song>("song_restore", { song, linked }),
  /** Simpan banyak lagu; lagu yang sudah ada dilewati. */
  importSongs: (songs: SongInput[]) => invoke<SongImportReport>("songs_import", { songs }),
  /** Isi file PDF/PPTX pilihan pengguna. */
  readDocument: async (path: string) => new Uint8Array(await invoke<ArrayBuffer>("document_read", { path })),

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
  restoreService: (service: ServiceInput) => invoke<Service>("service_restore", { service }),
  duplicateService: (id: number, title: string, date: string | null) =>
    invoke<Service>("service_duplicate", { id, title, date }),
  readDocx: (path: string) => invoke<DocParagraph[]>("docx_read", { path }),

  getLive: () => invoke<LiveState>("live_get"),
  setLiveSlide: (slide: LiveSlide | null, next: LiveSlide | null = null) =>
    invoke<LiveState>("live_set_slide", { slide, next }),
  setLiveNext: (next: LiveSlide | null) => invoke<LiveState>("live_set_next", { next }),
  setLiveMode: (mode: LiveMode) => invoke<LiveState>("live_set_mode", { mode }),
  setLiveMessage: (message: string | null) => invoke<LiveState>("live_set_message", { message }),
  /** Lapisan Live: latar disembunyikan, logo pojok, jam pojok (yang tidak diisi tidak berubah). */
  setLiveLayers: (layers: { hideBackground?: boolean; logo?: boolean; clock?: boolean }) =>
    invoke<LiveState>("live_set_layers", { layers }),
  clearAllLive: () => invoke<LiveState>("live_clear_all"),
  setLiveCountdown: (countdown: Countdown | null) => invoke<LiveState>("live_set_countdown", { countdown }),
  mediaControl: (action: MediaControl) => invoke<void>("live_media_control", { action }),

  listMonitors: () => invoke<MonitorInfo[]>("monitors_list"),
  openOutput: () => invoke<void>("output_open"),
  closeOutput: () => invoke<void>("output_close"),
  openStage: () => invoke<void>("stage_open"),
  outputWindowed: () => invoke<void>("output_windowed"),
  outputReposition: () => invoke<void>("output_reposition"),
  displayStatus: () => invoke<DisplayStatus>("display_status"),
  remoteKey: (key: string) => invoke<void>("remote_key", { key }),
  remoteStatus: () => invoke<RemoteStatus>("remote_status"),
  remotePublish: (snapshot: string) => invoke<void>("remote_publish", { snapshot }),
  remoteNewPin: () => invoke<RemoteStatus>("remote_new_pin"),

  /** Pustaka lagu EasyWorship/OpenLP; disimpan lewat importSongs. */
  readSongLibrary: (paths: string[]) => invoke<ForeignLibrary>("song_library_read", { paths }),

  listAudio: () => invoke<Audio[]>("audio_list"),
  importAudio: (path: string) => invoke<Audio>("audio_import", { path }),
  renameAudio: (id: number, name: string) => invoke<void>("audio_rename", { id, name }),
  deleteAudio: (id: number) => invoke<void>("audio_delete", { id }),

  /** File template buatan sendiri .rwt (lihat templateFile.ts). */
  saveTemplates: (path: string, document: string) => invoke<void>("templates_save", { path, document }),
  readTemplates: (path: string) => invoke<string>("templates_read", { path }),

  obsStatus: () => invoke<ObsStatus>("obs_status"),

  listMedia: () => invoke<Media[]>("media_list"),
  importMedia: (path: string) => invoke<Media>("media_import", { path }),
  openPptx: (path: string) => invoke<{ slides: PptxSlide[]; media: Media[] }>("pptx_open", { path }),
  updateMedia: (id: number, name: string, dim: number) => invoke<void>("media_update", { id, name, dim }),
  setMediaThumb: (id: number, jpeg: Uint8Array) => invoke<void>("media_set_thumb", { id, jpeg: Array.from(jpeg) }),
  deleteMedia: (id: number) => invoke<void>("media_delete", { id }),

  /** File ibadah .rwp (lihat src/lib/rwp.ts). */
  saveRwp: (path: string, document: string, mediaIds: number[]) => invoke<void>("rwp_save", { path, document, mediaIds }),
  openRwp: (path: string) =>
    invoke<{ document: string; media: { oldId: number; media: Media }[]; skipped: number }>("rwp_open", { path }),

  listCustomThemes: () => invoke<CustomTheme[]>("custom_themes_list"),
  saveCustomTheme: (theme: { id?: number | null; name: string; config: CustomThemeConfig }) =>
    invoke<CustomTheme>("custom_theme_save", { theme }),
  deleteCustomTheme: (id: number) => invoke<void>("custom_theme_delete", { id }),

  getSettings: () => invoke<Record<string, string>>("settings_get"),
  setSetting: (key: string, value: string | null) => invoke<void>("settings_set", { key, value }),

  backupData: (path: string) => invoke<void>("data_backup", { path }),
  restoreData: (path: string) => invoke<void>("data_restore", { path }),
  openDataFolder: () => invoke<void>("data_folder_open"),
};

export function onSettingsChange(handler: () => void): Promise<UnlistenFn> {
  return listen(SETTINGS_EVENT, () => handler());
}

export function onMenuAction(handler: (id: string) => void): Promise<UnlistenFn> {
  return listen<string>(MENU_EVENT, (event) => handler(event.payload));
}

export function onMediaControl(handler: (action: MediaControl) => void): Promise<UnlistenFn> {
  return listen<MediaControl>(MEDIA_CONTROL_EVENT, (event) => handler(event.payload));
}

export function onLiveChange(handler: (state: LiveState) => void): Promise<UnlistenFn> {
  return listen<LiveState>(LIVE_EVENT, (event) => handler(event.payload));
}

export function onDisplayChange(handler: (status: DisplayStatus) => void): Promise<UnlistenFn> {
  return listen<DisplayStatus>(DISPLAY_EVENT, (event) => handler(event.payload));
}

/** Lagu dari aplikasi lain (songfile.rs). */
export interface ForeignLibrary {
  app: string;
  songs: SongInput[];
  /** Lagu tanpa judul atau lirik yang dilewati. */
  empty: number;
}

/** Halaman OBS di 127.0.0.1 (bridge.rs). */
export interface ObsStatus {
  running: boolean;
  connected: boolean;
  url: string;
  error: string | null;
}

export interface RemoteStatus {
  running: boolean;
  port: number;
  pin: string;
  addresses: string[];
  error: string | null;
}

/** Ponsel meminta slide tertentu ditayangkan. */
export function onRemoteShow(handler: (target: { key: string; index: number }) => void): Promise<UnlistenFn> {
  return listen<{ key: string; index: number }>("remote://show", (event) => handler(event.payload));
}

export function onRemoteKey(handler: (key: string) => void): Promise<UnlistenFn> {
  return listen<string>(REMOTE_KEY_EVENT, (event) => handler(event.payload));
}

/** Tombol yang diteruskan dari jendela proyektor/panggung ke operator. */
export const REMOTE_KEYS = new Set([
  "ArrowRight",
  "ArrowDown",
  "PageDown",
  " ",
  "ArrowLeft",
  "ArrowUp",
  "PageUp",
  "b",
  "B",
  ".",
  "c",
  "C",
  "l",
  "L",
]);
