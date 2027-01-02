import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { AudioBar, AudioPanel } from "../components/AudioPanel";
import { MediaItemEditor } from "../components/MediaItemEditor";
import { SongAppImportDialog } from "../components/SongAppImportDialog";
import { useAudioPlayer } from "../lib/audioPlayer";
import { mediaItemBackground, mediaItemInput } from "../lib/mediaItem";
import { SongbookImportDialog } from "../components/SongbookImportDialog";
import { Splash } from "../components/Brand";
import { open as openDialog, saveFile, ask } from "../lib/dialog";
import { isTablet } from "../lib/bridge";
import { TabletMenu } from "../components/TabletMenu";
import {
  api,
  onDisplayChange,
  onLiveChange,
  onMenuAction,
  onRemoteKey,
  onRemoteShow,
  type DisplayStatus,
} from "../lib/api";
import { getLyricLines, setLyricLines, setSongTitles, songDeck, songDisplayTitle, slideLook, type Deck } from "../lib/deck";
import { parseLiturgy } from "../lib/liturgy";
import { makeThumbnail, toLiveMedia } from "../lib/media";
import { pptxToItems, titleFromFile } from "../lib/pptx";
import { applyDisplay } from "../lib/display";
import { saveSetting, useSettings } from "../lib/settings";
import { useCustomThemes } from "../lib/customThemes";
import { HandleMap, UndoHistory, historyKey, type Handle } from "../lib/history";
import {
  CLOSING_KEY,
  COVER_KEY,
  closingDeck,
  coverDeck,
  itemKey,
  nextSunday,
  readingTextTemplate,
  resolveBibleItems,
  serviceItemDeck,
  toItemInput,
  toServiceInput,
} from "../lib/service";
import { themeById } from "../lib/themes";
import type {
  Audio as AudioTrack,
  LiveMode,
  LiveSlide,
  LiveState,
  Media,
  Service,
  ServiceItem,
  ServiceItemInput,
  ServiceInput,
  ServiceSummary,
  Song,
  SongInput,
  SongSource,
  SongSummary,
  SlideBackground,
  SlideLayer,
} from "../lib/types";
import { BiblePanel } from "../components/BiblePanel";
import { CountdownDialog } from "../components/CountdownDialog";
import { HelpDialog, type HelpTab } from "../components/HelpDialog";
import { LiveView } from "../components/LiveView";
import { MediaPanel } from "../components/MediaPanel";
import { MediaPreview } from "../components/MediaPreview";
import { MessageDialog } from "../components/MessageDialog";
import { SettingsDialog, type SettingsSection } from "../components/SettingsDialog";
import { TransitionDialog } from "../components/TransitionDialog";
import { ServiceItemEditor, type NewItemTemplate } from "../components/ServiceItemEditor";
import { WartaEditor } from "../components/WartaEditor";
import { setWartaKeywordLogos, setWartaLogo } from "../lib/warta";
import { praiseBody, sermonBody } from "../lib/sermon";
import { ServicePanel } from "../components/ServicePanel";
import { SlideGrid } from "../components/SlideGrid";
import { SlideRenderer } from "../components/SlideRenderer";
import { SongEditor } from "../components/SongEditor";
import { RICH_EDITOR_ATTR, RICH_HISTORY_EVENT } from "../components/RichTextEditor";
import { SongLibrary } from "../components/SongLibrary";
import { ThemePicker, type ThemeChoice } from "../components/ThemePicker";
import { CoverEditor, type CoverEdit } from "../components/CoverEditor";
import { SlideTextEditor, type SlideEdit } from "../components/SlideTextEditor";
import { LogoScreenEditor } from "../components/LogoScreenEditor";
import { nextSelection, slidesToBody, type Slide, type SlideLook } from "../lib/lyrics";
import { applySlideBackground, currentBackground, shiftAfterDelete, type BackgroundTarget } from "../lib/slideBackground";
import { applySlideLayer, applyLayerDesign, currentLayer, resolveLayer, type LayerScope } from "../lib/slideLayer";
import { FreeSlideEditor } from "../components/FreeSlideEditor";
import { closingText, coverCaption, coverText, renameSongTitle } from "../lib/service";
import { fitDeck } from "../lib/fit";
import { isOver, registerDropTarget, useDragState } from "../lib/pointerDrag";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { AUDIO_EXTENSIONS, IMAGE_EXTENSIONS, VIDEO_EXTENSIONS } from "../lib/media";
import { WordImportDialog } from "../components/WordImportDialog";
import { ServiceLibraryDialog } from "../components/ServiceLibraryDialog";
import { WorkTabs } from "../components/WorkTabs";
import { LyricsSearchDialog } from "../components/LyricsSearchDialog";
import { AddSongDialog, type SongPick } from "../components/AddSongDialog";
import { useAppVersion } from "../lib/version";
import { onMediaDeleted } from "../lib/mediaEvents";
import { buildRwpDocument, restoreService, rwpFileName, serviceMediaIds, RWP_EXTENSION, type RwpDocument } from "../lib/rwp";
import { useLogo } from "./OutputApp";
import { setLanguage, t } from "../lib/i18n";

type Tab = "service" | "songs" | "bible" | "media" | "audio";

const TAB_OF_MENU: Record<string, Tab> = {
  "view.service": "service",
  "view.songs": "songs",
  "view.bible": "bible",
  "view.media": "media",
  "view.audio": "audio",
};

const SERVICE_KEY = "presenter.serviceId";
const OPEN_KEY = "presenter.openServices";

function storedOpenIds(): number[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id): id is number => Number.isInteger(id) && id > 0) : [];
  } catch {
    return [];
  }
}

/** Deck yang sedang tampil di proyektor, untuk navigasi maju/mundur. */
interface LiveDeck {
  deck: Deck;
  index: number;
  /** Berasal dari susunan ibadah: di akhir butir, lanjut ke butir berikutnya. */
  fromService: boolean;
  /** Ibadah asal slide live; tetap berlaku walau operator pindah ke tab lain. */
  serviceId: number | null;
  /** Semua deck ibadah asal, untuk lanjut ke butir berikutnya. */
  decks: Deck[];
  theme: string;
}

function songInputOf(song: Song): SongInput {
  return {
    id: song.id,
    title: song.title,
    book: song.book,
    number: song.number,
    author: song.author,
    lyrics: song.lyrics,
    sequence: song.sequence,
    source: song.source,
  };
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** id butir dari kunci "item:12"; null untuk sampul/penutup. */
function itemIdOf(key: string | null): number | null {
  return key?.startsWith("item:") ? Number(key.slice("item:".length)) : null;
}

/**
 * Sampul, semua butir, lalu penutup: urutan tampil satu ibadah. Latar
 * foto/video: milik butir bila ada, bila tidak milik ibadah.
 */
function buildServiceDecks(
  service: Service | null,
  bibleItems: Map<number, Deck>, media: Map<number, Media>,
  fallbackTheme: string,
  textScale: number,
): Deck[] {
  if (!service) return [];
  const background = (id: number | null) => {
    const m = id == null ? undefined : media.get(id);
    return m && !m.missing ? toLiveMedia(m) : null;
  };
  const serviceBackground = background(service.backgroundId);
  const lookOf = (bg: SlideBackground | null | undefined): SlideLook | undefined => {
    if (!bg) return undefined;
    if (bg.kind === "color") return { background: null, color: bg.color };
    if (bg.kind === "theme") return { background: null, color: null };
    const m = background(bg.mediaId);
    return m ? { background: m, color: null } : undefined;
  };
  const withLooks = (deck: Deck, looks: (SlideLook | undefined)[]): Deck =>
    looks.some(Boolean) ? { ...deck, slides: deck.slides.map((s, i) => (looks[i] ? { ...s, look: looks[i] } : s)) } : deck;
  // Lapisan bebas (kotak teks, gambar, bentuk) per slide, dengan media yang sudah dibuka.
  const withLayers = (deck: Deck, layers: (SlideLayer | null | undefined)[]): Deck => {
    const resolved = layers.map((l) => resolveLayer(l, background));
    return resolved.some(Boolean)
      ? { ...deck, slides: deck.slides.map((s, i) => (resolved[i] ? { ...s, layer: resolved[i] } : s)) }
      : deck;
  };
  // Slide yang akan tampil di bawah ukuran huruf minimum dipecah (Pengaturan).
  const theme = service.theme ?? fallbackTheme;
  return [
    withLayers(withLooks({ ...coverDeck(service), background: serviceBackground }, [lookOf(service.coverBackground)]), [
      service.coverLayer,
    ]),
    ...service.items.map((item) => {
      if (item.kind === "media") {
        const shown = mediaItemBackground(item.backgroundId == null ? undefined : media.get(item.backgroundId), item.body);
        const deck = serviceItemDeck(item);
        return shown ? { ...deck, background: shown } : { ...deck, slides: [] };
      }
      const deck = fitDeck(
        {
          ...serviceItemDeck(item, bibleItems.get(item.id)),
          background: item.backgroundId != null ? background(item.backgroundId) ?? serviceBackground : serviceBackground,
        },
        theme,
        textScale,
      );
      // Latar per slide memakai nomor slide yang tampil (setelah dipecah).
      const map = item.slideBackgrounds;
      const looked = map ? withLooks(deck, deck.slides.map((_, i) => lookOf(map[String(i)]))) : deck;
      const layers = item.slideLayers;
      return layers ? withLayers(looked, looked.slides.map((_, i) => layers[String(i)])) : looked;
    }),
    withLayers(withLooks({ ...closingDeck(service), background: serviceBackground }, [lookOf(service.closingBackground)]), [
      service.closingLayer,
    ]),
  ];
}

/** Terapkan tampilan gelap/terang ke dokumen; "system" mengikuti Windows. */
function useUiTheme(choice: "dark" | "light" | "system"): "dark" | "light" {
  const query = "(prefers-color-scheme: light)";
  const [systemLight, setSystemLight] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setSystemLight(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const resolved = choice === "system" ? (systemLight ? "light" : "dark") : choice;
  useEffect(() => {
    document.documentElement.dataset.ui = resolved;
  }, [resolved]);
  return resolved;
}

type DroppedKind = "media" | "audio" | "pptx" | "docx" | "pdf" | "ewb" | "rwp" | "songapp";

function fileKind(path: string): DroppedKind | null {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (IMAGE_EXTENSIONS.includes(ext) || VIDEO_EXTENSIONS.includes(ext)) return "media";
  if (AUDIO_EXTENSIONS.includes(ext)) return "audio";
  if (["db", "mb", "sqlite", "xml"].includes(ext)) return "songapp";
  return (["pptx", "docx", "pdf", "ewb", "rwp"] as const).find((k) => k === ext) ?? null;
}

/** Keterangan di lapisan "Lepaskan untuk impor" sesuai jenis file yang diseret. */
function dropDescription(paths: string[], tab: Tab): string {
  const kinds = new Set(paths.map(fileKind));
  if (kinds.size === 1 && kinds.has(null)) return t("Jenis file ini tidak didukung.");
  const parts: string[] = [];
  if (kinds.has("docx")) parts.push(tab === "songs" ? t("Word → lagu ke pustaka") : t("Word → tata ibadah"));
  if (kinds.has("rwp")) parts.push(t("File ibadah RISEN → buka di tab baru"));
  if (kinds.has("pptx")) parts.push(t("PowerPoint → ibadah baru"));
  if (kinds.has("pdf")) parts.push(t("PDF → buku lagu"));
  if (kinds.has("ewb")) parts.push(t("Alkitab EasyWorship"));
  if (kinds.has("songapp")) parts.push(t("Lagu EasyWorship/OpenLP → pustaka"));
  if (kinds.has("media")) parts.push(t("foto/video → Media"));
  if (kinds.has("audio")) parts.push(t("musik → Audio"));
  return parts.join(" · ");
}

function liveSlideOf(deck: Deck, index: number, theme: string): LiveSlide | null {
  const slide = deck.slides[index];
  if (!slide) return null;
  const look = slideLook(deck, slide);
  return {
    text: slide.text,
    label: slide.label,
    title: deck.title,
    caption: slide.caption ?? null,
    theme,
    layout: slide.layout ?? "content",
    background: look.background,
    songTitle: slide.songTitle ?? null,
    songCode: slide.songCode ?? null,
    style: look.style,
    layer: slide.layer ?? null,
  };
}

function sameSlides(a: Deck, b: Deck): boolean {
  return (
    a.title === b.title &&
    JSON.stringify(a.slides) === JSON.stringify(b.slides) &&
    JSON.stringify(a.style ?? null) === JSON.stringify(b.style ?? null) &&
    JSON.stringify(a.background ?? null) === JSON.stringify(b.background ?? null)
  );
}

export function OperatorApp() {
  const [tab, setTab] = useState<Tab>("service");
  const [previewKind, setPreviewKind] = useState<Tab>("service");
  const [error, setError] = useState<string | null>(null);
  const report = useCallback((e: unknown) => setError(String(e)), []);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);
  const settings = useSettings(report);
  // Tema Saya: dimuat di setiap jendela agar proyektor dan panggung memakai gambar yang sama.
  const customThemes = useCustomThemes(report);
  applyDisplay(settings);

  // ---- Urungkan / ulangi
  const history = useRef(new UndoHistory()).current;
  const serviceHandles = useRef(new HandleMap()).current;
  const songHandles = useRef(new HandleMap()).current;
  const logo = useLogo(settings.logoMediaId);
  const logoBackground = useLogo(settings.logoBackground === "media" ? settings.logoBackgroundId : null);
  const cornerLogo = useLogo(settings.propLogoId);
  // Batas baris lirik dipakai saat membangun deck; perbarui sebelum render.
  if (getLyricLines() !== settings.lyricLines) setLyricLines(settings.lyricLines);
  setSongTitles(settings.songTitle);
  setLanguage(settings.uiLanguage);
  // Logo gereja di sampul dan slide ibadah Warta Jemaat.
  setWartaLogo(logo?.path ?? null);

  // ---- Media
  const [media, setMedia] = useState<Media[]>([]);
  // Logo Warta per kata kunci (Pengaturan → Logo Warta): "IBADAH WKI" memakai logo WKI.
  const wartaKeywordLogos = settings.wartaLogos
    .map((r) => ({ keyword: r.keyword, path: media.find((m) => m.id === r.mediaId && !m.missing)?.path ?? "" }))
    .filter((r) => r.keyword && r.path);
  setWartaKeywordLogos(wartaKeywordLogos);
  const wartaKeywordKey = wartaKeywordLogos.map((r) => `${r.keyword}=${r.path}`).join("|");
  const [selectedMediaId, setSelectedMediaId] = useState<number | null>(null);
  const refreshMedia = useCallback(() => api.listMedia().then(setMedia).catch(report), [report]);
  // File unggahan dihapus dari pemilih latar (tema, editor slide, dsb.).
  const serviceIdRef = useRef<number | null>(null);
  useEffect(
    () =>
      onMediaDeleted((id) => {
        void refreshMedia();
        setSelectedMediaId((current) => (current === id ? null : current));
        const sid = serviceIdRef.current;
        if (sid !== null) void api.getService(sid).then(setService).catch(report);
      }),
    [refreshMedia, report],
  );
  useEffect(() => {
    void refreshMedia();
  }, [refreshMedia]);
  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const selectedMedia = selectedMediaId == null ? null : mediaById.get(selectedMediaId) ?? null;

  // ---- Audio: musik latar dan iringan
  const [tracks, setTracks] = useState<AudioTrack[]>([]);
  const refreshAudio = useCallback(() => api.listAudio().then(setTracks).catch(report), [report]);
  useEffect(() => {
    void refreshAudio();
  }, [refreshAudio]);
  const player = useAudioPlayer(tracks, settings.audioVolume, settings.audioRepeat, report);
  const [droppedAudio, setDroppedAudio] = useState<{ paths: string[]; n: number } | null>(null);

  // ---- Dialog dan permintaan dari menu
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Bagian pengaturan yang dibuka dari menu (undefined = bagian terakhir dilihat).
  const [settingsSection, setSettingsSection] = useState<SettingsSection | undefined>(undefined);
  const [logoEditorOpen, setLogoEditorOpen] = useState(false);
  const [transitionsOpen, setTransitionsOpen] = useState(false);
  const [countdownOpen, setCountdownOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [help, setHelp] = useState<HelpTab | null>(null);
  const [formRequest, setFormRequest] = useState<{ mode: "new" | "duplicate" | "rename"; n: number }>({ mode: "new", n: 0 });
  const [bibleImportRequest, setBibleImportRequest] = useState(0);
  const [mediaImportRequest, setMediaImportRequest] = useState(0);
  const [display, setDisplay] = useState<DisplayStatus | null>(null);
  useEffect(() => {
    api.displayStatus().then(setDisplay).catch(report);
    const unlisten = onDisplayChange(setDisplay);
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [report]);

  // ---- Lagu
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Song | null>(null);
  const [editingSong, setEditingSong] = useState<Song | "new" | null>(null);
  const [songsVersion, setSongsVersion] = useState(0);

  // ---- Alkitab
  const [bibleDeck, setBibleDeck] = useState<Deck | null>(null);
  const [biblesVersion, setBiblesVersion] = useState(0);

  // ---- Susunan ibadah
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [serviceId, setServiceId] = useState<number | null>(() => Number(localStorage.getItem(SERVICE_KEY)) || null);
  const [service, setService] = useState<Service | null>(null);
  serviceIdRef.current = service?.id ?? null;
  /** Lembar kerja: ibadah yang terbuka sebagai tab. */
  const [openIds, setOpenIds] = useState<number[]>(() => {
    const ids = storedOpenIds();
    return serviceId != null && !ids.includes(serviceId) ? [...ids, serviceId] : ids;
  });
  /** Butir terpilih terakhir per tab, agar pilihan kembali saat pindah tab. */
  const tabSelection = useRef(new Map<number, string | null>());
  const [bibleItems, setBibleItems] = useState<Map<number, Deck>>(new Map());
  /** Jumlah Alkitab terpasang (null = belum diketahui), untuk pesan butir bacaan tanpa slide. */
  const [bibleCount, setBibleCount] = useState<number | null>(null);
  /** Butir terpilih: "item:12", atau kunci sampul/penutup. */
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selectedItemId = itemIdOf(selectedKey);
  const [editingItem, setEditingItem] = useState<ServiceItem | NewItemTemplate | null>(null);
  /** Impor Word: true = dialog memilih file sendiri, string = file sudah dipilih. */
  const [importingWord, setImportingWord] = useState<string | boolean>(false);
  /** Impor buku lagu PDF: true = dialog memilih file, string = file sudah dipilih. */
  const [importingBook, setImportingBook] = useState<string | boolean>(false);
  /** Impor dari EasyWorship/OpenLP: true = dialog memilih file, daftar = file yang dijatuhkan. */
  const [importingApp, setImportingApp] = useState<string[] | boolean>(false);
  /** Pencarian lirik di internet; nilainya kata kunci awal. */
  const [lyricsSearch, setLyricsSearch] = useState<string | null>(null);
  // Pencarian internet dibuka dari "+ Lagu" di susunan ibadah: hasil pilihan langsung masuk ibadah.
  const [lyricsAdd, setLyricsAdd] = useState(false);
  const [addingSong, setAddingSong] = useState(false);
  /**
   * Posisi butir baru dari tombol + di sebuah butir (tepat di bawahnya);
   * null = tombol bawah daftar (di bawah butir terakhir).
   */
  const insertAtRef = useRef<number | null>(null);
  // Lagu baru ditulis dari "+ Lagu": disimpan ke daftar lagu lalu ditambahkan ke ibadah.
  const [newSongForService, setNewSongForService] = useState<{ title: string } | null>(null);
  const appVersion = useAppVersion();
  const [libraryOpen, setLibraryOpen] = useState(false);

  // ---- Tema
  const defaultTheme = settings.defaultTheme;

  // Pratinjau langsung di editor butir/lagu: dibuat persis seperti saat ditayangkan.
  const itemPreview = useMemo(() => {
    if (!service) return undefined;
    const deckOf = (input: ServiceItemInput, bibleDeck?: Deck | null): Deck | null => {
      const base = service.items.find((i) => i.id === input.id);
      const item: ServiceItem = {
        slideBackgrounds: base?.slideBackgrounds ?? null,
        slideLayers: base?.slideLayers ?? null,
        id: input.id ?? -1,
        kind: input.kind,
        title: input.title,
        subtitle: input.subtitle ?? null,
        body: input.body,
        songId: input.songId ?? base?.songId ?? null,
        sequence: input.sequence ?? null,
        backgroundId: input.backgroundId ?? null,
        song: base?.song ?? null,
        style: input.style ?? null,
      };
      // Ayat dari editor (dicari langsung), atau yang sudah tersimpan untuk referensi yang sama.
      const bible = bibleDeck
        ? new Map([[item.id, bibleDeck]])
        : base && base.body === input.body
          ? bibleItems
          : new Map<number, Deck>();
      return buildServiceDecks({ ...service, items: [item] }, bible, mediaById, defaultTheme, settings.textScale)[1] ?? null;
    };
    return { deckOf, theme: service.theme ?? defaultTheme, scale: settings.textScale };
  }, [service, bibleItems, mediaById, defaultTheme, settings.textScale]);
  const songPreview = useMemo(
    () => ({
      deckOf: (input: SongInput): Deck | null =>
        fitDeck(
          songDeck({
            id: input.id ?? -1,
            title: input.title,
            book: input.book ?? null,
            number: input.number ?? null,
            author: input.author ?? null,
            lyrics: input.lyrics,
            sequence: input.sequence ?? null,
            source: null,
            updatedAt: "",
          } as Song),
          defaultTheme,
          settings.textScale,
        ),
      theme: defaultTheme,
      scale: settings.textScale,
    }),
    [defaultTheme, settings.textScale],
  );
  const [pickingTheme, setPickingTheme] = useState(false);
  const [editingCover, setEditingCover] = useState<"cover" | "closing" | null>(null);
  // Lagu yang diseret dari pustaka: tahan di atas tab Ibadah untuk membukanya,
  // atau lepaskan di tab itu untuk menambah lagu di akhir susunan.
  const serviceTabRef = useRef<HTMLButtonElement>(null);
  const drag = useDragState();
  const dropSongAtEndRef = useRef<(id: number, title: string, code: string | null) => void>(() => {});
  useEffect(() => {
    const el = serviceTabRef.current;
    if (!el) return;
    return registerDropTarget(el, {
      accepts: (p) => p.kind === "song",
      onHover: () => setTab("service"),
      onDrop: (p) => p.kind === "song" && dropSongAtEndRef.current(p.id, p.title, p.code),
    });
  }, []);
  // File yang diseret dari Explorer ke jendela (Tauri file drop).
  const [fileDrag, setFileDrag] = useState<string[] | null>(null);
  const [droppedMedia, setDroppedMedia] = useState<{ paths: string[]; n: number } | null>(null);
  const [droppedBible, setDroppedBible] = useState<{ path: string; n: number } | null>(null);
  const dropFilesRef = useRef<(paths: string[]) => void>(() => {});
  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent((e) => {
      const p = e.payload;
      if (p.type === "enter") setFileDrag(p.paths);
      else if (p.type === "leave") setFileDrag(null);
      else if (p.type === "drop") {
        setFileDrag(null);
        dropFilesRef.current(p.paths);
      }
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);
  /** Slide yang diubah lewat tombol ✎ di pojok slide (indeks di pratinjau butir terpilih). */
  const [editingSlide, setEditingSlide] = useState<number | null>(null);
  /** Slide yang sedang dibuka di editor slide bebas. */
  const [freeEditing, setFreeEditing] = useState<BackgroundTarget | null>(null);
  // Tema Saya dikenali setelah daftarnya dimuat (useCustomThemes di atas).
  const serviceTheme = themeById(service?.theme ?? defaultTheme).id;

  // ---- Live
  const [live, setLive] = useState<LiveState>({ mode: "normal", slide: null });
  const [liveDeck, setLiveDeck] = useState<LiveDeck | null>(null);

  // Kelompok pustaka lagu per file impor (tab di atas daftar lagu).
  // null = semua, "" = lagu manual, nama file = lagu dari file itu.
  const [songSource, setSongSource] = useState<string | null>(null);
  const [songSources, setSongSources] = useState<SongSource[]>([]);
  useEffect(() => {
    api
      .songSources()
      .then((list) => {
        setSongSources(list);
        // Kelompok yang sudah kosong (semua lagunya dihapus) kembali ke "Semua".
        setSongSource((current) =>
          current === null || list.some((s) => (s.source ?? "") === current) ? current : null,
        );
      })
      .catch(report);
  }, [songsVersion, report]);

  // Pencarian lagu (dengan jeda singkat saat mengetik).
  useEffect(() => {
    const timer = setTimeout(() => {
      api.searchSongs(query, songSource).then(setSongs).catch(report);
    }, 120);
    return () => clearTimeout(timer);
  }, [query, songSource, songsVersion, report]);

  // Lagu terpilih = pratinjau. Memilih lagu tidak mengubah layar proyektor.
  useEffect(() => {
    if (selectedId == null) {
      setSelected(null);
      return;
    }
    let cancelled = false;
    api
      .getSong(selectedId)
      .then((song) => !cancelled && setSelected(song))
      .catch(report);
    return () => {
      cancelled = true;
    };
  }, [selectedId, songsVersion, report]);

  const refreshServices = useCallback(
    () =>
      api
        .listServices()
        .then((list) => {
          setServices(list);
          setOpenIds((ids) => {
            const kept = ids.filter((id) => list.some((s) => s.id === id));
            return kept.length === ids.length ? ids : kept;
          });
        })
        .catch(report),
    [report],
  );

  // Ibadah yang dibuka selalu punya tab; daftar tab diingat antar sesi.
  useEffect(() => {
    if (serviceId != null) setOpenIds((ids) => (ids.includes(serviceId) ? ids : [...ids, serviceId]));
  }, [serviceId]);
  useEffect(() => {
    localStorage.setItem(OPEN_KEY, JSON.stringify(openIds));
  }, [openIds]);
  useEffect(() => {
    void refreshServices();
  }, [refreshServices]);

  // Ibadah yang dibuka (diingat antar sesi).
  useEffect(() => {
    if (serviceId == null) {
      setService(null);
      return;
    }
    localStorage.setItem(SERVICE_KEY, String(serviceId));
    let cancelled = false;
    api
      .getService(serviceId)
      .then((s) => {
        if (cancelled) return;
        setService(s);
        if (!s) setServiceId(null);
      })
      .catch(report);
    return () => {
      cancelled = true;
    };
  }, [serviceId, songsVersion, report]);

  useEffect(() => {
    let alive = true;
    api
      .listBibles()
      .then((list) => alive && setBibleCount(list.length))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [biblesVersion]);

  // Ayat untuk butir Alkitab diambil dari Alkitab yang diimpor.
  useEffect(() => {
    if (!service) {
      setBibleItems(new Map());
      return;
    }
    let cancelled = false;
    resolveBibleItems(service)
      .then((decks) => !cancelled && setBibleItems(decks))
      .catch(report);
    return () => {
      cancelled = true;
    };
  }, [service, biblesVersion, report]);

  // Cermin status Live dari Rust.
  useEffect(() => {
    const unlisten = onLiveChange(setLive);
    unlisten.then(() => api.getLive()).then(setLive).catch(report);
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [report]);

  const serviceDecks = useMemo(
    () => buildServiceDecks(service, bibleItems, mediaById, defaultTheme, settings.textScale),
    // settings.lyricLines: deck dibangun ulang bila batas baris berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      service,
      bibleItems,
      mediaById,
      defaultTheme,
      settings.textScale,
      settings.lyricLines,
      settings.songTitle,
      settings.uiLanguage,
      settings.minFontSize,
      logo?.path,
      wartaKeywordKey,
      settings.fontMode,
      settings.uniformFontSize,
      settings.aspectRatio,
      settings.slideFont,
    ],
  );

  const preview: Deck | null = useMemo(() => {
    const fit = (deck: Deck) => fitDeck(deck, defaultTheme, settings.textScale);
    if (previewKind === "bible") return bibleDeck && fit(bibleDeck);
    if (previewKind === "songs") return selected ? fit(songDeck(selected)) : null;
    if (previewKind === "media") return null;
    return serviceDecks.find((d) => d.key === selectedKey) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    previewKind,
    bibleDeck,
    selected,
    serviceDecks,
    selectedKey,
    defaultTheme,
    settings.textScale,
    settings.uiLanguage,
    settings.minFontSize,
    settings.fontMode,
    settings.uniformFontSize,
    settings.aspectRatio,
    settings.slideFont,
  ]);
  const previewTheme = previewKind === "service" ? serviceTheme : defaultTheme;

  // Bila isi deck yang sedang live berubah (lagu/butir diedit), perbarui slidenya
  // tanpa mengubah layar proyektor.
  useEffect(() => {
    setLiveDeck((current) => {
      if (!current) return current;
      if (current.fromService && current.serviceId !== service?.id) return current;
      const decks = current.fromService ? serviceDecks : current.decks;
      const fresh = current.fromService
        ? serviceDecks.find((d) => d.key === current.deck.key)
        : selected && songDeck(selected).key === current.deck.key
          ? songDeck(selected)
          : undefined;
      if (!fresh || sameSlides(fresh, current.deck)) return decks === current.decks ? current : { ...current, decks };
      return { ...current, decks, deck: fresh, index: Math.min(current.index, Math.max(fresh.slides.length - 1, 0)) };
    });
    // service?.id cukup lewat serviceDecks: deck dibangun ulang saat ibadah berganti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceDecks, selected]);

  const present = useCallback(
    (next: LiveDeck) => {
      const slide = liveSlideOf(next.deck, next.index, next.theme);
      if (!slide) return;
      setLiveDeck(next);
      api.setLiveSlide(slide).catch(report);
    },
    [report],
  );

  const showSlide = useCallback(
    (deck: Deck, index: number, fromService: boolean, theme = fromService ? serviceTheme : defaultTheme) =>
      present({
        deck,
        index,
        fromService,
        serviceId: fromService ? (service?.id ?? null) : null,
        decks: fromService ? serviceDecks : [],
        theme,
      }),
    [present, service?.id, serviceDecks, serviceTheme, defaultTheme],
  );

  const showFromPreview = useCallback(
    (index: number) => preview && showSlide(preview, index, previewKind === "service"),
    [preview, previewKind, showSlide],
  );

  const step = useCallback(
    (delta: number) => {
      if (!liveDeck) {
        if (preview && delta > 0) showFromPreview(0);
        return;
      }
      const next = liveDeck.index + delta;
      if (next >= 0 && next < liveDeck.deck.slides.length) {
        present({ ...liveDeck, index: next });
        return;
      }
      if (!liveDeck.fromService) return;
      // Lanjut ke butir berikutnya/sebelumnya yang punya slide, di ibadah asal slide live.
      const decks = liveDeck.decks;
      let position = decks.findIndex((d) => d.key === liveDeck.deck.key);
      if (position < 0) return;
      for (position += delta; position >= 0 && position < decks.length; position += delta) {
        const deck = decks[position];
        if (deck.slides.length === 0) continue;
        present({ ...liveDeck, deck, index: delta > 0 ? 0 : deck.slides.length - 1 });
        // Pratinjau ikut pindah bila operator sedang melihat butir yang live.
        if (previewKind === "service" && selectedKey === liveDeck.deck.key) setSelectedKey(deck.key);
        return;
      }
    },
    [liveDeck, preview, previewKind, selectedKey, showFromPreview, present],
  );

  const toggleMode = useCallback(
    (mode: LiveMode) => {
      api.setLiveMode(live.mode === mode ? "normal" : mode).catch(report);
    },
    [live.mode, report],
  );

  const modalOpen =
    editingSong !== null ||
    editingItem !== null ||
    importingWord ||
    importingBook ||
    importingApp ||
    lyricsSearch !== null ||
    addingSong ||
    libraryOpen ||
    pickingTheme ||
    editingCover !== null ||
    editingSlide !== null ||
    freeEditing !== null ||
    settingsOpen ||
    transitionsOpen ||
    countdownOpen ||
    messageOpen ||
    logoEditorOpen ||
    help !== null;

  /**
   * Tombol kendali (keyboard operator, clicker, atau diteruskan dari jendela
   * proyektor). Mengembalikan true bila tombol dipakai.
   */
  const handleKey = useCallback(
    (key: string): boolean => {
      switch (key) {
        // ↑/↓ tidak mengganti Live: di layar operator keduanya memilih butir (lihat onKey).
        case "ArrowRight":
        case "PageDown":
        case " ":
          step(1);
          return true;
        case "ArrowLeft":
        case "PageUp":
          step(-1);
          return true;
        case "b":
        case "B":
        case ".":
          toggleMode("black");
          return true;
        case "c":
        case "C":
          toggleMode("clear");
          return true;
        case "l":
        case "L":
          toggleMode("logo");
          return true;
        default:
          return false;
      }
    },
    [step, toggleMode],
  );

  // Ctrl+Z bisa datang dua jalan: dari menu (akselerator) atau dari keydown di
  // webview. Lihat historyRequest di bawah.
  const historyRequestRef = useRef<(kind: "undo" | "redo", source: "key" | "menu") => boolean>(() => false);

  /** ↑/↓: pilih butir sebelumnya/berikutnya di susunan ibadah (pratinjau saja, Live tetap). */
  const moveSelectionRef = useRef<(delta: number) => boolean>(() => false);
  moveSelectionRef.current = (delta) => {
    if (previewKind !== "service" || serviceDecks.length === 0) return false;
    const keys = serviceDecks.map((d) => d.key);
    const at = selectedKey ? keys.indexOf(selectedKey) : -1;
    const next = at < 0 ? (delta > 0 ? 0 : keys.length - 1) : Math.min(keys.length - 1, Math.max(0, at + delta));
    setSelectedKey(keys[next]);
    requestAnimationFrame(() => document.querySelector(".item-row.is-selected")?.scrollIntoView({ block: "nearest" }));
    return true;
  };

  // Pintasan keyboard. PageUp/PageDown/B juga dikirim oleh clicker presentasi.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const history = historyKey(e);
      if (history) {
        if (historyRequestRef.current(history, "key")) e.preventDefault();
        return;
      }
      // Cegah muat ulang halaman (F5/Ctrl+R) di tengah ibadah.
      if (e.key === "F5" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "r")) {
        e.preventDefault();
        if (e.key === "F5") void api.openOutput().catch(report);
        return;
      }
      if (e.key === "F6") {
        e.preventDefault();
        void api.openStage().catch(report);
        return;
      }
      if (e.key === "F1") {
        e.preventDefault();
        setHelp("shortcuts");
        return;
      }
      if (e.ctrlKey && e.key === "Tab" && !modalOpen) {
        e.preventDefault();
        menuRef.current(e.shiftKey ? "tab.prev" : "tab.next");
        return;
      }
      if (modalOpen || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      // preventDefault: huruf pintasan jangan ikut terketik di kotak isian dialog yang langsung fokus.
      if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        setCountdownOpen(true);
        return;
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setMessageOpen(true);
        return;
      }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        if (moveSelectionRef.current(e.key === "ArrowDown" ? 1 : -1)) e.preventDefault();
        return;
      }
      if (handleKey(e.key)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, handleKey, report]);

  // Tombol dari jendela proyektor/panggung (mode satu layar, clicker).
  // Pendaftaran sekali saja (lewat ref): tombol yang datang saat listener
  // didaftar ulang tidak boleh hilang.
  const remoteKeyRef = useRef<(key: string) => void>(() => undefined);
  remoteKeyRef.current = (key) => {
    if (!modalOpen) handleKey(key);
  };
  useEffect(() => {
    const unlisten = onRemoteKey((key) => remoteKeyRef.current(key));
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  // ---- Remote HP: susunan ibadah dikirim ke ponsel; ponsel bisa memilih slide.
  useEffect(() => {
    if (!settings.remoteEnabled) return;
    const timer = setTimeout(() => {
      const kindOf = (key: string) =>
        key === COVER_KEY ? "cover" : key === CLOSING_KEY ? "closing" : (service?.items.find((i) => itemKey(i) === key)?.kind ?? "text");
      const liveHere = liveDeck && (!liveDeck.fromService || liveDeck.serviceId === service?.id);
      const snapshot = {
        lang: settings.uiLanguage,
        title: service?.title ?? null,
        liveKey: liveHere ? liveDeck.deck.key : null,
        liveIndex: liveHere ? liveDeck.index : null,
        items: serviceDecks.map((d) => ({
          key: d.key,
          title: d.title,
          subtitle: d.subtitle ?? null,
          kind: kindOf(d.key),
          slides: d.slides.map((s) => ({ label: t(s.label), text: s.text.slice(0, 400) })),
        })),
      };
      api.remotePublish(JSON.stringify(snapshot)).catch(() => undefined);
    }, 150);
    return () => clearTimeout(timer);
  }, [settings.remoteEnabled, settings.uiLanguage, service, serviceDecks, liveDeck]);

  const remoteShowRef = useRef<(target: { key: string; index: number }) => void>(() => undefined);
  remoteShowRef.current = ({ key, index }) => {
    const deck = serviceDecks.find((d) => d.key === key);
    if (deck && index < deck.slides.length) showSlide(deck, index, true);
  };
  useEffect(() => {
    const unlisten = onRemoteShow((target) => remoteShowRef.current(target));
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  // ---- Aksi lagu
  const selectSong = (id: number) => {
    setSelectedId(id);
    setPreviewKind("songs");
  };

  const previewBible = useCallback((deck: Deck) => {
    setBibleDeck(deck);
    setPreviewKind("bible");
  }, []);

  const saveSong = async (input: SongInput) => {
    const before = editingSong && editingSong !== "new" ? songInputOf(editingSong) : null;
    const saved = await api.saveSong(input);
    setEditingSong(null);
    setSongsVersion((v) => v + 1);
    if (newSongForService && !before) {
      setNewSongForService(null);
      await addSongToService(saved);
    } else {
      selectSong(saved.id);
    }
    const handle = songHandles.get(saved.id);
    const after = songInputOf(saved);
    if (before) {
      history.push({
        label: t("Ubah lagu “{title}”", { title: saved.title }),
        undo: () => historyActions.current.putSong(handle, before),
        redo: () => historyActions.current.putSong(handle, after),
      });
    } else {
      // Lagu baru: urungkan = hapus lagi, ulangi = pulihkan.
      let linked: number[] = [];
      history.push({
        label: t("Tambah lagu “{title}”", { title: saved.title }),
        undo: async () => {
          linked = await historyActions.current.removeSong(handle);
        },
        redo: () => historyActions.current.reviveSong(handle, after, linked),
      });
    }
  };

  const deleteSong = async (id: number) => {
    const song = editingSong && editingSong !== "new" && editingSong.id === id ? editingSong : await api.getSong(id).catch(() => null);
    let linked: number[];
    try {
      linked = await api.deleteSong(id);
    } catch (e) {
      report(e);
      return;
    }
    setEditingSong(null);
    afterSongRemoved(id);
    if (song) {
      const handle = songHandles.get(id);
      songHandles.forget(handle);
      const snapshot = songInputOf(song);
      history.push({
        label: t("Hapus lagu “{title}”", { title: song.title }),
        undo: () => historyActions.current.reviveSong(handle, snapshot, linked),
        redo: async () => {
          linked = await historyActions.current.removeSong(handle);
        },
      });
    }
  };

  const afterSongRemoved = (id: number) => {
    if (selectedId === id) setSelectedId(null);
    setLiveDeck((current) => (current?.deck.key === `song:${id}` ? null : current));
    setSongsVersion((v) => v + 1);
  };

  // ---- Lembar kerja (tab)
  const switchTab = (id: number | null) => {
    if (serviceId != null) tabSelection.current.set(serviceId, selectedKey);
    setTab("service");
    setPreviewKind("service");
    if (id === serviceId) return;
    if (id == null) {
      localStorage.removeItem(SERVICE_KEY);
      setServiceId(null);
      setSelectedKey(null);
      return;
    }
    setServiceId(id);
    setSelectedKey(tabSelection.current.get(id) ?? null);
  };

  /** Tab tetangga yang aktif setelah tab `id` ditutup. */
  const neighbourOf = (id: number) => {
    const index = openIds.indexOf(id);
    const rest = openIds.filter((x) => x !== id);
    return rest[Math.min(Math.max(index, 0), rest.length - 1)] ?? null;
  };

  const closeTab = (id: number) => {
    tabSelection.current.delete(id);
    if (id === serviceId) switchTab(neighbourOf(id));
    setOpenIds((ids) => ids.filter((x) => x !== id));
  };

  const cycleTab = (delta: number) => {
    if (openIds.length < 2 || serviceId == null) return;
    const index = openIds.indexOf(serviceId);
    switchTab(openIds[(index + delta + openIds.length) % openIds.length]);
  };

  const [openingPptx, setOpeningPptx] = useState(false);
  /** Membuka PowerPoint sebagai ibadah baru di tab baru; teksnya bisa diubah per butir. */
  /**
   * Tombol Import di tab Lagu: PDF buku lagu, atau lagu-lagu di dalam dokumen
   * Word. Lagu baru dikelompokkan dalam tab bernama file asalnya.
   */
  const importSongsFile = async () => {
    const path = await openDialog({
      title: t("Import lagu"),
      filters: [
        { name: t("Buku lagu PDF atau Word"), extensions: ["pdf", "docx"] },
        { name: "PDF", extensions: ["pdf"] },
        { name: t("Dokumen Word"), extensions: ["docx"] },
      ],
    }).catch(report);
    if (typeof path === "string") await importSongsPath(path);
  };

  const importSongsPath = async (path: string) => {
    if (/\.pdf$/i.test(path)) {
      setImportingBook(path);
      return;
    }
    const source = path.split(/[\\/]/).pop() ?? path;
    try {
      const draft = parseLiturgy(await api.readDocx(path));
      const songs = draft.items.filter((i) => i.kind === "song" && i.body.trim());
      if (songs.length === 0) {
        report(t("Tidak ada lagu berlirik yang dikenali di {file}.", { file: source }));
        return;
      }
      const result = await api.importSongs(
        songs.map((i) => ({
          title: songDisplayTitle(i.title),
          book: i.songBook ?? null,
          number: i.songNumber ?? null,
          lyrics: i.body,
          sequence: i.sequence,
          source,
        })),
      );
      showImportedSongs(source, result.added, result.skipped);
    } catch (e) {
      report(e);
    }
  };

  /** Setelah impor lagu: buka tab kelompok file itu di pustaka. */
  const showImportedSongs = (source: string, added: number, existing: number) => {
    setSongsVersion((v) => v + 1);
    setTab("songs");
    setQuery("");
    if (added > 0) setSongSource(source);
    setNotice(
      t("{file}: {n} lagu baru disimpan", { file: source, n: added }) +
        (existing ? t(", {n} sudah ada (tidak ditambahkan).", { n: existing }) : "."),
    );
  };

  /** Satu tombol Import: Word (.docx) atau PowerPoint (.pptx), masing-masing menjadi tab baru. */
  const importFile = async () => {
    const path = await openDialog({
      title: t("Import tata ibadah"),
      filters: [
        { name: t("File ibadah, Word, atau PowerPoint"), extensions: ["rwp", "docx", "pptx"] },
        { name: t("File ibadah RISEN"), extensions: ["rwp"] },
        { name: t("Dokumen Word"), extensions: ["docx"] },
        { name: "PowerPoint", extensions: ["pptx"] },
      ],
    }).catch(report);
    if (typeof path !== "string") return;
    if (/\.rwp$/i.test(path)) void openRwpFile(path);
    else if (/\.pptx$/i.test(path)) void openPptx(path);
    else if (/\.docx$/i.test(path)) setImportingWord(path);
    else report(t("Pilih file Word (.docx) atau PowerPoint (.pptx)."));
  };

  // ---- File ibadah .rwp (untuk dibuka di komputer lain)
  const saveRwpFile = async () => {
    if (!service) {
      setNotice(t("Buka ibadah yang ingin disimpan dulu."));
      return;
    }
    const doc = buildRwpDocument(service, { bibleDecks: bibleItems, customThemes, appVersion });
    const mediaIds = serviceMediaIds(service);
    const file = await saveFile(
      {
        title: t("Simpan ibadah ke file"),
        defaultPath: rwpFileName(service),
        filters: [{ name: t("File ibadah RISEN"), extensions: [RWP_EXTENSION] }],
        extension: RWP_EXTENSION,
      },
      (path) => api.saveRwp(path, JSON.stringify(doc), mediaIds),
    );
    if (!file) return;
    const name = file.split(/[\\/]/).pop() ?? file;
    setNotice(
      doc.theme.custom
        ? t("Ibadah tersimpan di “{name}”. Tema Saya “{theme}” tidak ikut di file: di komputer yang tidak punya tema itu, latarnya hitam.", {
            name,
            theme: doc.theme.name ?? "",
          })
        : t("Ibadah tersimpan di “{name}” (dengan {n} foto/video). Buka file ini di komputer lain lewat Import atau Berkas → Buka File Ibadah.", {
            name,
            n: mediaIds.length,
          }),
    );
  };

  const openRwpFile = async (path: string) => {
    try {
      const opened = await api.openRwp(path);
      for (const { media: m } of opened.media) {
        await makeThumbnail(m)
          .then((jpeg) => api.setMediaThumb(m.id, jpeg))
          .catch(() => undefined);
      }
      if (opened.media.length > 0) void refreshMedia();
      const doc = JSON.parse(opened.document) as RwpDocument;
      if (!doc.service || !Array.isArray(doc.service.items)) throw new Error(t("Isi file ibadah rusak."));
      doc.songs = Array.isArray(doc.songs) ? doc.songs : [];

      // Lagu masuk daftar lagu komputer ini (tanpa duplikat).
      const songs = new Map<number, { id: number; sameLyrics: boolean }>();
      const valid = doc.songs.filter((s) => s && typeof s.id === "number" && s.title?.trim() && s.lyrics?.trim());
      if (valid.length > 0) {
        const imported = await api.importSongs(valid.map(({ id: _id, ...song }) => ({ ...song, source: null })));
        setSongsVersion((v) => v + 1);
        for (let i = 0; i < valid.length; i++) {
          const localId = imported.ids[i];
          if (!localId) continue;
          const local = await api.getSong(localId).catch(() => null);
          const norm = (text: string | undefined | null) => (text ?? "").replace(/\s+/g, " ").trim();
          songs.set(valid[i].id, { id: localId, sameLyrics: !!local && norm(local.lyrics) === norm(valid[i].lyrics) });
        }
      }
      const hasBible = (await api.listBibles().catch(() => [])).length > 0;
      const { service: input, themeMissing } = restoreService(doc, {
        media: new Map(opened.media.map((m) => [m.oldId, m.media.id])),
        songs,
        customThemes,
        hasBible,
      });
      const name = path.split(/[\\/]/).pop() ?? path;
      openService(await api.saveService({ ...input, source: name }));
      const notes = [t("File ibadah “{name}” dibuka di tab baru.", { name })];
      if (themeMissing) {
        notes.push(t("Tema “{theme}” tidak ada di komputer ini, jadi latarnya hitam. Pilih tema lain lewat tombol Tema bila perlu.", { theme: doc.theme?.name ?? doc.service.theme ?? "" }));
      }
      if (opened.skipped > 0) notes.push(t("{n} foto/video tidak bisa dibuka dan diganti latar tema.", { n: opened.skipped }));
      setNotice(notes.join(" "));
    } catch (e) {
      report(e);
    }
  };

  const openRwpDialog = async () => {
    const path = await openDialog({
      title: t("Buka file ibadah"),
      multiple: false,
      filters: [{ name: t("File ibadah RISEN"), extensions: [RWP_EXTENSION] }],
    });
    if (typeof path === "string") await openRwpFile(path);
  };

  const openPptx = async (path: string) => {
    setOpeningPptx(true);
    try {
      const opened = await api.openPptx(path);
      for (const m of opened.media) {
        // Tanpa gambar kecil, latar tetap bisa dipakai.
        await makeThumbnail(m)
          .then((jpeg) => api.setMediaThumb(m.id, jpeg))
          .catch(() => undefined);
      }
      if (opened.media.length > 0) void refreshMedia();
      const items = pptxToItems(opened.slides);
      if (items.length === 0) {
        report(t("Tidak ada slide yang bisa dibaca dari file ini."));
        return;
      }
      openService(await api.saveService({ title: titleFromFile(path), date: null, items, source: path.split(/[\\/]/).pop() ?? path }));
      setNotice(
        t("PowerPoint dibuka di tab baru: {n} slide menjadi {m} butir. Pilih butir lalu klik Ubah untuk mengedit teksnya.", {
          n: opened.slides.length,
          m: items.length,
        }),
      );
    } catch (e) {
      report(e);
    } finally {
      setOpeningPptx(false);
    }
  };

  /** Tombol "+": ibadah kosong langsung dibuat sebagai tab baru, lalu namanya bisa diketik. */
  const newServiceTab = async () => {
    const base = t("Ibadah baru");
    const taken = new Set(services.map((s) => s.title));
    let title = base;
    for (let n = 2; taken.has(title); n++) title = `${base} ${n}`;
    try {
      openService(await api.saveService({ title, date: nextSunday(), items: [] }));
      setFormRequest((r) => ({ mode: "rename", n: r.n + 1 }));
    } catch (e) {
      report(e);
    }
  };

  const renameService = (title: string, date: string | null) => {
    if (!service) return;
    void commitService({ ...toServiceInput(service), title, date }, t("Ubah nama ibadah"));
  };

  // ---- Aksi ibadah
  const openService = (s: Service) => {
    if (serviceId != null) tabSelection.current.set(serviceId, selectedKey);
    setService(s);
    setServiceId(s.id);
    setTab("service");
    setPreviewKind("service");
    setSelectedKey(s.items[0] ? itemKey(s.items[0]) : null);
    void refreshServices();
  };

  /** Menyimpan perubahan ibadah yang terbuka dan mencatatnya di riwayat urungkan. */
  const commitService = async (input: ServiceInput, label: string) => {
    if (!service) return;
    const before = service;
    try {
      const saved = await api.saveService(input);
      setService(saved);
      void refreshServices();
      const handle = serviceHandles.get(saved.id);
      history.push({
        label,
        undo: () => historyActions.current.restoreService(handle, before),
        redo: () => historyActions.current.restoreService(handle, saved),
      });
      return saved;
    } catch (e) {
      report(e);
    }
  };

  const saveItems = (items: ServiceItemInput[], label: string) =>
    service ? commitService(toServiceInput(service, items), label) : Promise.resolve(undefined);

  const createService = async (title: string, date: string | null) => {
    try {
      openService(await api.saveService({ title, date, items: [] }));
    } catch (e) {
      report(e);
    }
  };

  const duplicateService = async (title: string, date: string | null) => {
    if (!service) return;
    try {
      openService(await api.duplicateService(service.id, title, date));
    } catch (e) {
      report(e);
    }
  };

  const deleteService = async () => {
    if (service) await deleteServices([service.id]);
  };

  /**
   * Menghapus satu atau beberapa ibadah (dari panel atau pustaka tata ibadah),
   * dicatat sebagai satu langkah urungkan.
   */
  const deleteServices = async (ids: number[]) => {
    const removed: { handle: Handle; snapshot: Service }[] = [];
    for (const id of ids) {
      try {
        const snapshot = id === service?.id ? service : await api.getService(id);
        if (!snapshot) continue;
        await api.deleteService(id);
        const handle = serviceHandles.get(id);
        serviceHandles.forget(handle);
        removed.push({ handle, snapshot });
      } catch (e) {
        report(e);
        break;
      }
    }
    if (removed.length === 0) return;
    afterServicesRemoved(removed.map((r) => r.snapshot.id));
    history.push({
      label:
        removed.length === 1
          ? t("Hapus ibadah “{title}”", { title: removed[0].snapshot.title })
          : t("Hapus {n} ibadah", { n: removed.length }),
      undo: async () => {
        for (const r of removed) await historyActions.current.reviveService(r.handle, r.snapshot);
      },
      redo: async () => {
        for (const r of removed) {
          await api.deleteService(r.handle.id);
          serviceHandles.forget(r.handle);
        }
        historyActions.current.afterServicesRemoved(removed.map((r) => r.handle.id));
      },
    });
  };

  const afterServicesRemoved = (ids: number[]) => {
    const gone = new Set(ids);
    if (serviceId != null && gone.has(serviceId)) {
      const index = openIds.indexOf(serviceId);
      const rest = openIds.filter((x) => !gone.has(x));
      switchTab(rest[Math.min(Math.max(index, 0), rest.length - 1)] ?? null);
    }
    setOpenIds((open) => open.filter((x) => !gone.has(x)));
    for (const id of ids) tabSelection.current.delete(id);
    setLiveDeck((current) => (current?.fromService && current.serviceId != null && gone.has(current.serviceId) ? null : current));
    void refreshServices();
  };

  /** Menampilkan ibadah hasil urungkan/ulangi (berpindah ke tabnya bila perlu). */
  const showRestoredService = (saved: Service) => {
    void refreshServices();
    setOpenIds((ids) => (ids.includes(saved.id) ? ids : [...ids, saved.id]));
    if (saved.id === serviceId) {
      setService(saved);
      if (selectedKey?.startsWith("item:") && !saved.items.some((i) => itemKey(i) === selectedKey)) setSelectedKey(null);
    } else {
      openService(saved);
    }
  };

  // Langkah riwayat dibuat jauh sebelum dijalankan: lewat ref ini mereka
  // selalu memakai state terbaru, bukan state saat langkah dicatat.
  const historyActions = useRef({
    restoreService: async (_handle: Handle, _snapshot: Service) => undefined as void,
    reviveService: async (_handle: Handle, _snapshot: Service) => undefined as void,
    afterServicesRemoved: (_ids: number[]) => undefined as void,
    putSong: async (_handle: Handle, _song: SongInput) => undefined as void,
    removeSong: async (_handle: Handle) => [] as number[],
    reviveSong: async (_handle: Handle, _song: SongInput, _linked: number[]) => undefined as void,
  });
  historyActions.current = {
    restoreService: async (handle, snapshot) => {
      showRestoredService(await api.saveService(toServiceInput({ ...snapshot, id: handle.id })));
    },
    reviveService: async (handle, snapshot) => {
      const saved = await api.restoreService(toServiceInput({ ...snapshot, id: handle.id }));
      serviceHandles.adopt(handle, saved.id);
      showRestoredService(saved);
    },
    afterServicesRemoved,
    putSong: async (handle, song) => {
      const saved = await api.saveSong({ ...song, id: handle.id });
      setSongsVersion((v) => v + 1);
      selectSong(saved.id);
    },
    removeSong: async (handle) => {
      const linked = await api.deleteSong(handle.id);
      songHandles.forget(handle);
      afterSongRemoved(handle.id);
      return linked;
    },
    reviveSong: async (handle, song, linked) => {
      const saved = await api.restoreSong({ ...song, id: handle.id }, linked);
      songHandles.adopt(handle, saved.id);
      setSongsVersion((v) => v + 1);
      selectSong(saved.id);
    },
  };

  /**
   * Di kolom teks: urungkan teks bawaan. Di luar kolom teks: riwayat aplikasi.
   * Bila menu dan keydown sama-sama datang untuk satu tekanan tombol, yang
   * kedua diabaikan. Hasil true = keydown sudah ditangani (cegah bawaan).
   */
  const lastHistory = useRef({ key: 0, menu: 0 });
  historyRequestRef.current = (kind, source) => {
    const now = Date.now();
    const other = source === "key" ? "menu" : "key";
    const duplicate = now - lastHistory.current[other] < 300;
    lastHistory.current[source] = now;
    if (isTyping(document.activeElement)) {
      // keydown dibiarkan ke kolom teks; dari menu, teruskan ke urungkan teks.
      if (source === "menu" && !duplicate) {
        const rich = (document.activeElement as HTMLElement).closest(`[${RICH_EDITOR_ATTR}]`);
        // Editor berformat punya riwayatnya sendiri.
        if (rich) rich.dispatchEvent(new CustomEvent(RICH_HISTORY_EVENT, { detail: kind }));
        else document.execCommand(kind);
      }
      return source === "key" && duplicate;
    }
    if (!duplicate && !modalOpen) void runHistory(kind);
    return true;
  };

  /** Ctrl+Z / Ctrl+Shift+Z di luar kolom teks. */
  const runHistory = async (kind: "undo" | "redo") => {
    try {
      const entry = kind === "undo" ? await history.undo() : await history.redo();
      setNotice(
        entry
          ? kind === "undo"
            ? t("Diurungkan: {action}", { action: entry.label })
            : t("Diulangi: {action}", { action: entry.label })
          : kind === "undo"
            ? t("Tidak ada yang bisa diurungkan.")
            : t("Tidak ada yang bisa diulangi."),
      );
    } catch (e) {
      report(e);
    }
  };

  const moveItem = (index: number, delta: number) => {
    if (!service) return;
    const items = service.items.map(toItemInput);
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    void saveItems(items, t("Pindahkan butir “{title}”", { title: items[target].title }));
  };

  /** Seret butir: `to` adalah posisi sisip di daftar lama (0..n). */
  const moveItemTo = (from: number, to: number) => {
    if (!service) return;
    const items = service.items.map(toItemInput);
    const dest = to > from ? to - 1 : to;
    if (dest === from || from < 0 || from >= items.length) return;
    const [moved] = items.splice(from, 1);
    items.splice(dest, 0, moved);
    void saveItems(items, t("Pindahkan butir “{title}”", { title: moved.title }));
  };

  /** Salinan butir disisipkan tepat di bawah aslinya. */
  const duplicateItem = (index: number) => {
    if (!service) return;
    const item = service.items[index];
    if (!item) return;
    void insertItem({ ...toItemInput(item), id: null }, index + 1);
  };

  /** Sampul/penutup disalin menjadi slide liturgi biasa (di bawah sampul / di atas penutup). */
  const duplicateSpecial = (key: string) => {
    if (!service) return;
    const cover = key === COVER_KEY;
    const caption = cover ? coverCaption(service) : "";
    const body = [cover ? coverText(service) : closingText(service), caption].filter((s) => s.trim()).join("\n");
    void insertItem(
      {
        kind: "text",
        title: cover ? t("Sampul (salinan)") : t("Penutup (salinan)"),
        body,
        style: (cover ? service.coverStyle : service.closingStyle) ?? null,
      },
      cover ? 0 : service.items.length,
    );
  };

  const removeItem = (index: number) => {
    if (!service) return;
    const items = service.items.map(toItemInput);
    const [removed] = items.splice(index, 1);
    if (removed.id === selectedItemId) setSelectedKey(null);
    void saveItems(items, t("Hapus butir “{title}”", { title: removed.title }));
  };

  /** Butir baru disisipkan setelah butir yang dipilih (sampul: di awal), atau di akhir. */
  /** Menampilkan lagu pustaka di pratinjau (dan bila diminta, menambahkannya ke ibadah). */
  const showLibrarySong = async (id: number, addToService: boolean, pick: SongPick = null) => {
    setLyricsSearch(null);
    setTab("songs");
    selectSong(id);
    if (addToService && service) {
      const song = await api.getSong(id).catch(report);
      if (song) {
        await insertItem({
          kind: "song",
          title: song.title,
          subtitle: [song.book, song.number].filter(Boolean).join(" ") || null,
          body: pick?.body ?? "",
          songId: song.id,
          sequence: pick?.sequence ?? null,
        });
        setNotice(t("“{title}” ditambahkan ke {service}.", { title: song.title, service: service.title }));
      }
    }
  };

  /** Referensi bacaan Alkitab terakhir sebelum posisi ini (untuk slide khotbah baru). */
  const lastReadingBefore = (at: number): string =>
    [...(service?.items ?? []).slice(0, at)].reverse().find((i) => i.kind === "bible")?.title ?? "";

  /** "+ Lagu": lagu masuk di bawah butir yang dipilih lewat tombol +, atau di bawah butir terakhir. */
  const addSongToService = async (song: Pick<SongSummary, "id" | "title" | "book" | "number">, pick: SongPick = null) => {
    if (!service) return;
    const at = insertAtRef.current ?? Number.POSITIVE_INFINITY;
    insertAtRef.current = null;
    await insertItem(
      {
        kind: "song",
        title: song.title,
        subtitle: [song.book, song.number].filter(Boolean).join(" ") || null,
        body: pick?.body ?? "",
        songId: song.id,
        sequence: pick?.sequence ?? null,
      },
      at,
    );
    setNotice(t("“{title}” ditambahkan ke {service}.", { title: song.title, service: service.title }));
  };

  /** Lagu dari internet: disimpan ke pustaka bila belum ada, lalu langsung dimuat ke slide. */
  const pickOnlineSong = async (input: SongInput, addToService: boolean, pick: SongPick = null) => {
    try {
      if (lyricsAdd) {
        const result = await api.importSongs([{ ...input, source: input.source ?? "Internet" }]);
        const id = result.ids[0];
        if (!id) throw new Error(t("Lagu tidak dapat disimpan."));
        setSongsVersion((v) => v + 1);
        const song = await api.getSong(id);
        setLyricsSearch(null);
        setLyricsAdd(false);
        if (song) await addSongToService(song, pick);
        return;
      }
      // Lagu dari internet dikelompokkan dalam satu tab "Internet" di pustaka.
      const result = await api.importSongs([{ ...input, source: input.source ?? "Internet" }]);
      const id = result.ids[0];
      if (!id) throw new Error(t("Lagu tidak dapat disimpan."));
      setSongsVersion((v) => v + 1);
      await showLibrarySong(id, addToService, pick);
      if (!addToService) {
        setNotice(
          result.added > 0
            ? t("“{title}” disimpan ke pustaka lagu dan dimuat ke slide.", { title: input.title })
            : t("“{title}” sudah ada di pustaka; lagu yang tersimpan dimuat ke slide.", { title: input.title }),
        );
      }
    } catch (e) {
      report(e);
    }
  };

  const insertItem = async (input: ServiceItemInput, at?: number) => {
    if (!service) return;
    const items = service.items.map(toItemInput);
    const selectedAt = service.items.findIndex((i) => i.id === selectedItemId);
    const position =
      at !== undefined
        ? Math.max(0, Math.min(at, items.length))
        : selectedKey === COVER_KEY
          ? 0
          : selectedAt >= 0
            ? selectedAt + 1
            : items.length;
    items.splice(position, 0, input);
    const saved = await saveItems(items, t("Tambah butir “{title}”", { title: input.title }));
    const added = saved?.items[position];
    if (added) setSelectedKey(itemKey(added));
  };

  const saveItem = (input: ServiceItemInput) => {
    setEditingItem(null);
    if (!service) return;
    if (input.id) {
      void (async () => {
        const saved = await saveItems(
          service.items.map((i) => (i.id === input.id ? input : toItemInput(i))),
          t("Ubah butir “{title}”", { title: input.title }),
        );
        // Butir yang sedang tayang langsung berubah di proyektor.
        if (saved && liveDeck?.fromService) refreshLive(buildServiceDecks(saved, bibleItems, mediaById, defaultTheme, settings.textScale));
      })();
    } else {
      // "+ Teks liturgi": selalu tepat di bawah butir terakhir (di atas penutup).
      const at = insertAtRef.current ?? Number.POSITIVE_INFINITY;
      insertAtRef.current = null;
      void insertItem(input, at);
    }
  };

  dropFilesRef.current = (paths) => {
    if (modalOpen) {
      setNotice(t("Tutup dialog yang terbuka dulu, lalu jatuhkan file lagi."));
      return;
    }
    const media = paths.filter((p) => fileKind(p) === "media");
    if (media.length) {
      setTab("media");
      setDroppedMedia((d) => ({ paths: media, n: (d?.n ?? 0) + 1 }));
    }
    const music = paths.filter((p) => fileKind(p) === "audio");
    if (music.length) {
      setTab("audio");
      setDroppedAudio((d) => ({ paths: music, n: (d?.n ?? 0) + 1 }));
    }
    const others = paths.filter((p) => !["media", "audio"].includes(fileKind(p) ?? ""));
    const unknown = others.filter((p) => fileKind(p) === null);
    if (unknown.length) {
      report(t("Jenis file tidak didukung: {files}", { files: unknown.map((p) => p.split(/[\\/]/).pop()).join(", ") }));
    }
    // Dokumen dan buku lagu dibuka satu per satu lewat dialognya: hanya yang pertama.
    const doc = others.find((p) => fileKind(p) !== null);
    if (!doc) return;
    switch (fileKind(doc)) {
      case "rwp":
        void openRwpFile(doc);
        break;
      case "pptx":
        void openPptx(doc);
        break;
      case "docx":
        if (tab === "songs") void importSongsPath(doc);
        else setImportingWord(doc);
        break;
      case "pdf":
        setTab("songs");
        setImportingBook(doc);
        break;
      case "songapp":
        // Songs.db dan SongWords.db (atau banyak XML) dibuka bersama.
        setImportingApp(others.filter((p) => fileKind(p) === "songapp"));
        break;
      case "ewb":
        setTab("bible");
        setDroppedBible((d) => ({ path: doc, n: (d?.n ?? 0) + 1 }));
        break;
    }
  };

  dropSongAtEndRef.current = (id, title, code) => {
    if (!service) {
      setNotice(t("Buka atau buat ibadah dulu."));
      return;
    }
    void insertItem({ kind: "song", title, subtitle: code, body: "", songId: id }, service.items.length);
  };

  const addPreviewToService = () => {
    if (!service || !preview) return;
    if (previewKind === "songs" && selected) {
      // Slide yang dipilih dengan Ctrl+klik saja; tanpa pilihan = lagu utuh.
      const chosen = preview.slides.filter((s) => previewPicked.has(s.index));
      void insertItem({
        kind: "song",
        title: selected.title,
        subtitle: [selected.book, selected.number].filter(Boolean).join(" ") || null,
        body: chosen.length > 0 && chosen.length < preview.slides.length ? slidesToBody(chosen) : "",
        songId: selected.id,
      });
      setPreviewPicked(new Set());
    } else if (previewKind === "bible") {
      void insertItem({ kind: "bible", title: preview.title, subtitle: null, body: preview.title });
    }
  };

  // Pilihan slide (Ctrl/Shift+klik) di pratinjau lagu pustaka; hilang bila pratinjau berganti.
  const [previewPicked, setPreviewPicked] = useState<Set<number>>(new Set());
  const pickAnchor = useRef<number | null>(null);
  const previewPickKey = previewKind === "songs" ? (preview?.key ?? null) : null;
  useEffect(() => {
    setPreviewPicked(new Set());
    pickAnchor.current = null;
  }, [previewPickKey]);

  const liveIndexInPreview = liveDeck && preview && liveDeck.deck.key === preview.key ? liveDeck.index : null;
  const nextSlide = useMemo(() => {
    if (!liveDeck) return undefined;
    const inDeck = liveDeck.deck.slides[liveDeck.index + 1];
    if (inDeck || !liveDeck.fromService) return inDeck ? { slide: inDeck, deck: liveDeck.deck } : undefined;
    const position = liveDeck.decks.findIndex((d) => d.key === liveDeck.deck.key);
    const deck = liveDeck.decks.slice(position + 1).find((d) => d.slides.length > 0);
    return deck ? { slide: deck.slides[0], deck } : undefined;
  }, [liveDeck]);

  const slideCounts = useMemo(
    () =>
      new Map(
        serviceDecks.flatMap((d) => {
          const id = itemIdOf(d.key);
          return id === null ? [] : [[id, d.slides.length] as const];
        }),
      ),
    [serviceDecks],
  );

  /** Contoh slide isi untuk pemilih tema: utamakan liturgi berbalas. */
  const themeSample = useMemo(() => {
    const slides = serviceDecks.flatMap((d) => (d.key.startsWith("item:") ? d.slides : []));
    const slide =
      slides.find((s) => /^P:/m.test(s.text) && /^J:/m.test(s.text) && s.text.length < 220) ??
      slides.find((s) => s.text.split("\n").length >= 2 && s.text.length < 200);
    return slide ? { text: slide.text, caption: slide.caption } : undefined;
  }, [serviceDecks]);

  /** Kirim ulang slide yang sedang tampil dengan tema/latar terbaru. */
  const refreshLive = (decks: Deck[], theme?: string) => {
    if (!liveDeck || live.mode !== "normal") return;
    if (liveDeck.fromService && liveDeck.serviceId !== service?.id) return;
    const deck = liveDeck.fromService ? decks.find((d) => d.key === liveDeck.deck.key) : liveDeck.deck;
    if (!deck) return;
    present({
      ...liveDeck,
      deck,
      decks: liveDeck.fromService ? decks : [],
      index: Math.min(liveDeck.index, deck.slides.length - 1),
      theme: theme ?? (liveDeck.fromService ? liveDeck.theme : defaultTheme),
    });
  };

  /** Butir ibadah terpilih yang slidenya bisa dihapus/diubah satu per satu (teks dan lagu). */
  const slideEditableItem =
    previewKind === "service" ? service?.items.find((i) => i.id === selectedItemId && i.kind !== "bible" && i.kind !== "warta" && i.kind !== "media") ?? null : null;
  /** Butir Warta Jemaat terpilih: slidenya diubah lewat editor warta. */
  const selectedWartaItem =
    previewKind === "service" ? service?.items.find((i) => i.id === selectedItemId && i.kind === "warta") ?? null : null;
  const selectedMediaItem =
    previewKind === "service" ? service?.items.find((i) => i.id === selectedItemId && i.kind === "media") ?? null : null;
  const selectedBibleItem =
    previewKind === "service" ? service?.items.find((i) => i.id === selectedItemId && i.kind === "bible") ?? null : null;

  /** Butir bacaan tanpa slide: alasan yang jelas dan jalan keluarnya. */
  const bibleItemEmpty = selectedBibleItem ? (
    <div className="bible-missing">
      <p>
        {bibleCount === 0
          ? t("Belum ada Alkitab di komputer ini, jadi ayat {ref} belum bisa ditampilkan. Impor Alkitab (.ewb) sekali saja, atau ketik ayatnya sendiri.", {
              ref: selectedBibleItem.body || selectedBibleItem.title,
            })
          : t("Ayat {ref} tidak ditemukan di Alkitab yang terpasang. Klik Ubah untuk memeriksa referensinya, atau ketik ayatnya sendiri.", {
              ref: selectedBibleItem.body || selectedBibleItem.title,
            })}
      </p>
      <div className="row">
        {bibleCount === 0 && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              setTab("bible");
              setBibleImportRequest((n) => n + 1);
            }}
          >
            {t("Impor Alkitab (.ewb)…")}
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            setEditingItem({
              ...selectedBibleItem,
              kind: "text",
              subtitle: selectedBibleItem.subtitle?.trim() ? selectedBibleItem.subtitle : selectedBibleItem.body,
              body: readingTextTemplate(selectedBibleItem.body || selectedBibleItem.title),
            })
          }
        >
          {t("Ketik ayat sendiri")}
        </button>
      </div>
    </div>
  ) : null;

  /** Menyimpan butir dengan isi yang disusun ulang dari slide yang tersisa/diubah. */
  const saveItemSlides = (
    item: ServiceItem,
    slides: Slide[],
    label: string,
    patch: (input: ServiceInput) => ServiceInput = (input) => input,
    removedIndex?: number,
  ) => {
    if (!service) return;
    const body = slidesToBody(slides);
    if (!body.trim() && item.backgroundId == null) {
      removeItem(service.items.findIndex((i) => i.id === item.id));
      return;
    }
    const items = service.items.map((i) =>
      i.id === item.id
        ? {
            ...toItemInput(i),
            body,
            sequence: null,
            // Latar per slide ikut bergeser bila sebuah slide dihapus.
            slideBackgrounds: removedIndex == null ? i.slideBackgrounds ?? null : shiftAfterDelete(i.slideBackgrounds, removedIndex),
            slideLayers: removedIndex == null ? i.slideLayers ?? null : shiftAfterDelete(i.slideLayers, removedIndex),
          }
        : toItemInput(i),
    );
    void commitService(patch(toServiceInput(service, items)), label).then((saved) => {
      if (saved && liveDeck?.fromService) refreshLive(buildServiceDecks(saved, bibleItems, mediaById, defaultTheme, settings.textScale));
    });
  };

  const deleteSlide = (index: number) => {
    if (!slideEditableItem || !preview) return;
    saveItemSlides(
      slideEditableItem,
      preview.slides.filter((s) => s.index !== index),
      t("Hapus slide {n} dari “{title}”", { n: index + 1, title: slideEditableItem.title }),
      undefined,
      index,
    );
  };

  const saveSlideText = (index: number, edit: SlideEdit) => {
    setEditingSlide(null);
    if (!slideEditableItem || !preview || !service) return;
    const item = slideEditableItem;
    const { text, background: bg, songTitle, design } = edit;
    const patch = (input: ServiceInput): ServiceInput => {
      let out = input;
      if (songTitle) out = renameSongTitle(out, songTitle.from, songTitle.to);
      if (bg) out = applySlideBackground(out, { kind: "item", itemId: item.id, index }, bg.value, bg.scope);
      if (design) out = applyLayerDesign(out, { kind: "item", itemId: item.id, index }, design.value, design.scope, preview.slides.length);
      return out;
    };
    const label = songTitle
      ? t("Ganti judul lagu “{from}” → “{to}”", { from: songTitle.from, to: songTitle.to })
      : bg
        ? t("Ubah latar slide {n} dari “{title}”", { n: index + 1, title: item.title })
        : t("Ubah slide {n} dari “{title}”", { n: index + 1, title: item.title });
    if (text.trim() === preview.slides[index]?.text.trim()) {
      // Isi tidak berubah: susunan lagu tidak disentuh.
      void commitService(patch(toServiceInput(service)), label).then((saved) => {
        if (saved && liveDeck?.fromService) refreshLive(buildServiceDecks(saved, bibleItems, mediaById, defaultTheme, settings.textScale));
      });
      return;
    }
    saveItemSlides(item, preview.slides.map((s) => (s.index === index ? { ...s, text } : s)), label, patch);
  };

  const saveFreeLayer = (target: BackgroundTarget, layer: SlideLayer | null, scope: LayerScope, slideCount: number) => {
    setFreeEditing(null);
    if (!service) return;
    const where =
      target.kind === "cover"
        ? t("halaman sampul")
        : target.kind === "closing"
          ? t("halaman penutup")
          : t("slide {n} dari “{title}”", {
              n: target.index + 1,
              title: service.items.find((i) => i.id === target.itemId)?.title ?? "",
            });
    void commitService(
      applySlideLayer(toServiceInput(service), target, layer, scope, slideCount),
      t("Editor slide bebas: {where}", { where }),
    ).then((saved) => {
      if (saved && liveDeck?.fromService) refreshLive(buildServiceDecks(saved, bibleItems, mediaById, defaultTheme, settings.textScale));
    });
  };

  const addMediaFromEditor = (added: Media) => {
    setMedia((list) => (list.some((m) => m.id === added.id) ? list : [...list, added]));
    void refreshMedia();
  };

  const saveCover = async (which: "cover" | "closing", edit: CoverEdit) => {
    if (!service) return;
    setEditingCover(null);
    const base = toServiceInput(service);
    const edited =
      which === "cover"
        ? { ...base, coverText: edit.text, coverStyle: edit.style, coverCaption: edit.caption ?? null }
        : { ...base, closingText: edit.text, closingStyle: edit.style };
    const designed = applyLayerDesign(edited, { kind: which }, edit.design, "slide", 1);
    const input = edit.background
      ? applySlideBackground(designed, { kind: which }, edit.background.value, edit.background.scope)
      : designed;
    const saved = await commitService(
      input,
      t(which === "cover" ? "Ubah halaman sampul" : "Ubah halaman penutup"),
    );
    if (saved && liveDeck?.fromService) refreshLive(buildServiceDecks(saved, bibleItems, mediaById, defaultTheme, settings.textScale), serviceTheme);
  };

  const applyTheme = async (choice: ThemeChoice) => {
    setPickingTheme(false);
    const makeDefault = choice.makeDefault || !service;
    if (makeDefault) await saveSetting("defaultTheme", choice.themeId).catch(report);
    if (!service) {
      if (liveDeck && !liveDeck.fromService) refreshLive([], choice.themeId);
      return;
    }
    const saved = await commitService(
      {
        ...toServiceInput(service),
        theme: choice.themeId,
        coverText: choice.coverText,
        closingText: choice.closingText,
        backgroundId: choice.backgroundId,
      },
      t("Ganti tema dan sampul"),
    );
    if (saved) {
      // Slide yang sedang tampil langsung memakai tema baru (kecuali layar sedang hitam/kosong).
      if (liveDeck?.fromService) refreshLive(buildServiceDecks(saved, bibleItems, mediaById, defaultTheme, settings.textScale), choice.themeId);
    }
  };

  // ---- Aksi media
  const setServiceBackground = async (id: number | null) => {
    if (!service) return;
    const saved = await commitService({ ...toServiceInput(service), backgroundId: id }, t("Ganti latar ibadah"));
    if (saved) {
      setNotice(
        id === null
          ? t("Latar ibadah kembali ke latar tema.")
          : t("Latar ibadah diganti: {name}.", { name: mediaById.get(id)?.name ?? "" }),
      );
      if (liveDeck?.fromService) refreshLive(buildServiceDecks(saved, bibleItems, mediaById, defaultTheme, settings.textScale));
    }
  };

  const setItemBackground = async (id: number | null) => {
    if (!service || selectedItemId === null) return;
    const saved = await saveItems(
      service.items.map((i) => (i.id === selectedItemId ? { ...toItemInput(i), backgroundId: id } : toItemInput(i))),
      t("Ganti latar butir"),
    );
    if (saved) {
      setNotice(t("Latar butir diganti: {name}.", { name: id === null ? t("ikuti ibadah") : (mediaById.get(id)?.name ?? "") }));
      if (liveDeck?.fromService) refreshLive(buildServiceDecks(saved, bibleItems, mediaById, defaultTheme, settings.textScale));
    }
  };

  /** Menayangkan foto/video utuh tanpa teks (video dengan suara, tidak diulang). */
  const showMedia = (m: Media) => {
    const deck: Deck = {
      key: `media:${m.id}`,
      title: m.name,
      slides: [{ index: 0, sectionKey: "media", label: m.kind === "video" ? "Video" : t("Foto"), text: "" }],
      background: toLiveMedia(m, { sound: m.kind === "video", loop: false, dim: 0, fit: "contain" }),
    };
    showSlide(deck, 0, false);
  };

  /** Media dari pustaka menjadi butir ibadah: di bawah butir yang sedang dipilih, atau di akhir. */
  const addMediaToService = (m: Media) => {
    if (!service) return;
    const at = service.items.findIndex((i) => i.id === selectedItemId);
    void insertItem(mediaItemInput(m), at < 0 ? service.items.length : at + 1);
    setNotice(t("“{title}” ditambahkan ke {service}.", { title: m.name, service: service.title }));
  };

  const startCountdown = (until: number, title: string) => {
    setCountdownOpen(false);
    const bg = service?.backgroundId != null ? mediaById.get(service.backgroundId) : undefined;
    api
      .setLiveCountdown({
        until,
        title,
        theme: service ? serviceTheme : defaultTheme,
        background: bg && !bg.missing ? toLiveMedia(bg) : null,
      })
      .catch(report);
  };

  // ---- Data
  const backup = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const path = await saveFile(
      {
        title: t("Simpan cadangan data"),
        defaultPath: `risen-cadangan-${today}.db`,
        filters: [{ name: t("Cadangan RISEN"), extensions: ["db"] }],
        extension: "db",
      },
      (dest) => api.backupData(dest),
    );
    if (!path) return;
    setNotice(t("Cadangan tersimpan di {path}. Foto/video ada di folder data (Berkas → Buka Folder Data).", { path }));
  };

  const restore = async () => {
    const path = await openDialog({
      title: t("Pilih file cadangan"),
      multiple: false,
      filters: [{ name: t("Cadangan RISEN"), extensions: ["db"] }],
    });
    if (typeof path !== "string") return;
    const ok = await ask(
      t("Semua lagu, ibadah, Alkitab, dan pengaturan di komputer ini akan diganti dengan isi cadangan. Lanjutkan?"),
      { title: t("Pulihkan data"), kind: "warning", okLabel: t("Pulihkan"), cancelLabel: t("Batal") },
    );
    if (!ok) return;
    await api.restoreData(path);
    localStorage.removeItem(SERVICE_KEY);
    window.location.reload();
  };

  // ---- Menu aplikasi
  const onMenu = (id: string): void => {
    const run = (p: Promise<unknown>) => void p.catch(report);
    if (TAB_OF_MENU[id]) {
      setTab(TAB_OF_MENU[id]);
      return;
    }
    switch (id) {
      case "service.new":
      case "service.duplicate":
        setTab("service");
        setFormRequest((r) => ({ mode: id === "service.new" ? "new" : "duplicate", n: r.n + 1 }));
        break;
      case "import.word":
        void importFile();
        break;
      case "library.services":
        setLibraryOpen(true);
        break;
      case "songs.online":
        setLyricsSearch(tab === "songs" ? query : "");
        break;
      case "import.songbook":
        void importSongsFile();
        break;
      case "import.songapp":
        setImportingApp(true);
        break;
      case "import.bible":
        setTab("bible");
        setBibleImportRequest((n) => n + 1);
        break;
      case "import.media":
        setTab("media");
        setMediaImportRequest((n) => n + 1);
        break;
      case "data.backup":
        run(backup());
        break;
      case "service.saveFile":
        run(saveRwpFile());
        break;
      case "service.openFile":
        run(openRwpDialog());
        break;
      case "data.restore":
        run(restore());
        break;
      case "data.folder":
        run(api.openDataFolder());
        break;
      case "live.output":
        run(api.openOutput());
        break;
      case "live.output.close":
        run(api.closeOutput());
        break;
      case "live.stage":
        run(api.openStage());
        break;
      case "live.black":
        toggleMode("black");
        break;
      case "live.clear":
        toggleMode("clear");
        break;
      case "live.logo":
        toggleMode("logo");
        break;
      case "live.countdown":
        setCountdownOpen(true);
        break;
      case "live.message":
        setMessageOpen(true);
        break;
      case "live.message.clear":
        run(api.setLiveMessage(null));
        break;
      case "view.theme":
        setPickingTheme(true);
        break;
      case "settings.display":
      case "settings.slide":
      case "settings.message":
      case "settings.props":
      case "settings.church":
      case "settings.warta":
      case "settings.remote":
      case "settings.obs":
      case "settings.app":
        setSettingsSection(id.slice("settings.".length) as SettingsSection);
        setSettingsOpen(true);
        break;
      case "settings.transition":
        setTransitionsOpen(true);
        break;
      case "view.transition":
        setTransitionsOpen(true);
        break;
      case "help.guide":
        setHelp("guide");
        break;
      case "help.shortcuts":
        setHelp("shortcuts");
        break;
      case "help.about":
        setHelp("about");
        break;
      case "tab.new":
        void newServiceTab();
        break;
      case "tab.close":
        if (serviceId != null) closeTab(serviceId);
        break;
      case "tab.next":
        cycleTab(1);
        break;
      case "edit.undo":
        historyRequestRef.current("undo", "menu");
        break;
      case "edit.redo":
        historyRequestRef.current("redo", "menu");
        break;
      case "tab.prev":
        cycleTab(-1);
        break;
    }
  };
  const menuRef = useRef(onMenu);
  menuRef.current = onMenu;
  useEffect(() => {
    const unlisten = onMenuAction((id) => menuRef.current(id));
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  // Slide berikutnya dikirim ke layar panggung.
  const nextTheme = liveDeck?.theme ?? defaultTheme;
  const nextLive = useMemo(
    () => (nextSlide ? liveSlideOf(nextSlide.deck, nextSlide.slide.index, nextTheme) : null),
    [nextSlide, nextTheme],
  );
  useEffect(() => {
    api.setLiveNext(nextLive).catch(report);
  }, [nextLive, report]);

  const uiDark = useUiTheme(settings.uiTheme) === "dark";
  const liveVideo = live.slide?.background?.kind === "video" && live.slide.background.sound;
  const displayLabel = !display
    ? t("Memeriksa layar…")
    : display.extended
      ? t("{n} layar · Extend", { n: display.monitorCount }) + (display.outputOpen && display.outputFullscreen ? t(" · proyektor aktif") : "")
      : t("1 layar · Duplicate");

  return (
    <div className="operator">
      <header className="topbar">
        {/* Judul untuk pembaca layar; nama ibadah sudah tampil di tab. */}
        <h1 className="sr-only">RISEN Worship Presenter</h1>
        {isTablet && <TabletMenu onAction={(id) => menuRef.current(id)} />}
        <button type="button" className="ghost tb tb--theme" onClick={() => setPickingTheme(true)} title={t("Tema, latar, sampul & penutup (Ctrl+T)")}>
          <Icon name="theme" size={18} /> <span className="tb__label">{themeById(service ? serviceTheme : defaultTheme).name}</span>
        </button>
        {/* Di tablet proyektor tampil sendiri saat kabel HDMI dipasang. */}
        {!isTablet && (
          <>
            <span className="topbar__sep" />
            <button type="button" className="tb" onClick={() => api.openOutput().catch(report)} title={t("Buka layar proyektor (F5)")}>
              <Icon name="projector" size={18} /> <span className="tb__label">{t("Proyektor")}</span> <kbd>F5</kbd>
            </button>
            <button type="button" className="tb" onClick={() => api.openStage().catch(report)} title={t("Layar panggung untuk pemusik (F6)")}>
              <Icon name="stage" size={18} /> <span className="tb__label">{t("Panggung")}</span> <kbd>F6</kbd>
            </button>
          </>
        )}
        <span className="spacer" />
        <button
          type="button"
          className={display?.extended ? "chip display-chip is-ok" : "chip display-chip"}
          onClick={() => {
            setSettingsSection("display");
            setSettingsOpen(true);
          }}
          title={t("Pengaturan layar proyektor")}
        >
          <span className="dot" /> {displayLabel}
        </button>
        <button
          type="button"
          className="ghost tb"
          onClick={() => {
            setSettingsSection(undefined);
            setSettingsOpen(true);
          }}
          title={t("Pengaturan (Ctrl+,)")}
        >
          <Icon name="settings" size={18} /> <span className="tb__label">{t("Pengaturan")}</span>
        </button>
        <button
          type="button"
          className="ghost icon-only"
          onClick={() => void saveSetting("uiTheme", uiDark ? "light" : "dark").catch(report)}
          title={uiDark ? t("Ganti ke tampilan terang") : t("Ganti ke tampilan gelap")}
          aria-label={t("Ganti tampilan gelap/terang")}
        >
          <Icon name={uiDark ? "sun" : "moon"} />
        </button>
        <div className="screen-controls" role="group" aria-label={t("Kendali layar proyektor")}>
          {(
            [
              ["logo", "Logo", "L", "Tampilkan logo gereja (L)"],
              ["clear", "Kosongkan", "C", "Sembunyikan teks, latar tetap (C)"],
              ["black", "Hitam", "B", "Layar hitam (B)"],
            ] as const
          ).map(([mode, label, key, title]) => (
            <Fragment key={mode}>
              <button
                type="button"
                className={live.mode === mode ? `mode mode--${mode} is-active` : `mode mode--${mode}`}
                onClick={() => toggleMode(mode)}
                title={t(title)}
                aria-pressed={live.mode === mode}
              >
                <Icon name={mode} size={18} /> <span className="tb__label">{t(label)}</span> <kbd>{key}</kbd>
              </button>
            </Fragment>
          ))}
        </div>
      </header>

      {error && (
        <div className="error-bar" role="alert">
          {error}
          <button type="button" onClick={() => setError(null)}>
            {t("Tutup")}
          </button>
        </div>
      )}
      {notice && (
        <div className="notice-bar" role="status">
          {notice}
          <button type="button" onClick={() => setNotice(null)}>
            {t("Tutup")}
          </button>
        </div>
      )}

      <WorkTabs
        tabs={openIds.flatMap((id) => services.find((s) => s.id === id) ?? [])}
        activeId={serviceId}
        liveId={liveDeck?.fromService ? liveDeck.serviceId : null}
        closed={services.filter((s) => !openIds.includes(s.id))}
        onSelect={switchTab}
        onClose={closeTab}
        onNew={() => void newServiceTab()}
        onImport={() => void importFile()}
        onLibrary={() => setLibraryOpen(true)}
        onRename={(id) => {
          if (id !== serviceId) switchTab(id);
          setTab("service");
          setFormRequest((r) => ({ mode: "rename", n: r.n + 1 }));
        }}
      />
      {fileDrag && (
        <div className="file-drop" aria-live="polite">
          <div className="file-drop__card">
            <strong>{t("Lepaskan untuk impor")}</strong>
            <span>{dropDescription(fileDrag, tab)}</span>
          </div>
        </div>
      )}
      {openingPptx && <div className="busy-bar">{t("Membuka PowerPoint…")}</div>}

      <main className="workspace">
        <section className="panel sidebar">
          <div className="tabs" role="tablist">
            {(
              [
                ["service", "Ibadah"],
                ["songs", "Lagu"],
                ["bible", "Alkitab"],
                ["media", "Media"],
                ["audio", "Audio"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                ref={id === "service" ? serviceTabRef : undefined}
                className={
                  id === "service" && drag?.payload.kind === "song" ? (isOver(serviceTabRef.current, drag) ? "is-drop-hover" : "is-drop-ready") : undefined
                }
                title={id === "service" && drag?.payload.kind === "song" ? t("Lepaskan untuk menambah di akhir ibadah") : undefined}
              >
                <Icon name={id} /> {t(label)}
              </button>
            ))}
          </div>
          {/* Semua tab tetap terpasang agar isian tidak hilang saat berpindah. */}
          <div className="sidebar__body" hidden={tab !== "service"}>
            <ServicePanel
              services={services}
              service={service}
              selectedKey={previewKind === "service" ? selectedKey : null}
              liveKey={liveDeck?.fromService && liveDeck.serviceId === service?.id ? liveDeck.deck.key : null}
              slideCounts={slideCounts}
              onOpen={switchTab}
              onCreate={createService}
              onDuplicate={duplicateService}
              onDelete={deleteService}
              onOpenLibrary={() => setLibraryOpen(true)}
              onRename={renameService}
              onImport={() => void importFile()}
              onSelect={(key) => {
                setSelectedKey(key);
                setPreviewKind("service");
              }}
              themeName={themeById(serviceTheme).name}
              onOpenTheme={() => setPickingTheme(true)}
              onMoveItem={moveItem}
              onMoveItemTo={moveItemTo}
              onDropSong={(song, at) =>
                void insertItem({ kind: "song", title: song.title, subtitle: song.code, body: "", songId: song.id }, at)
              }
              onEditItem={setEditingItem}
              onEditSpecial={(key) => setEditingCover(key === COVER_KEY ? "cover" : "closing")}
              onRemoveItem={removeItem}
              onDuplicateItem={duplicateItem}
              onDuplicateSpecial={duplicateSpecial}
              onAddText={(at) => {
                insertAtRef.current = at ?? null;
                setEditingItem({ kind: "text" });
              }}
              onAddTemplate={(at, template) => {
                insertAtRef.current = at;
                setEditingItem(
                  template === "media"
                    ? { kind: "media" }
                    : template === "warta"
                    ? { kind: "warta", title: t("Warta Jemaat"), body: "" }
                    : template === "sermon"
                    ? { kind: "text", title: t("Khotbah"), body: sermonBody({ reference: lastReadingBefore(at) }) }
                    : { kind: "text", title: t("Puji-pujian"), subtitle: t("Sebelum Khotbah"), body: praiseBody(t("Sebelum Khotbah")) },
                );
              }}
              onAddSong={(at) => {
                insertAtRef.current = at ?? null;
                setAddingSong(true);
              }}
              onSaveFile={() => void saveRwpFile().catch(report)}
              formRequest={formRequest}
            />
          </div>
          <div className="sidebar__body" hidden={tab !== "songs"}>
            <SongLibrary
              query={query}
              onQueryChange={setQuery}
              songs={songs}
              selectedId={previewKind === "songs" ? selectedId : null}
              onSelect={selectSong}
              onNew={() => setEditingSong("new")}
              sources={songSources}
              source={songSource}
              onSourceChange={setSongSource}
              onImport={() => void importSongsFile()}
              onImportApp={() => setImportingApp(true)}
              onSearchOnline={() => setLyricsSearch(query)}
            />
          </div>
          <div className="sidebar__body" hidden={tab !== "bible"}>
            <BiblePanel
              onPreview={previewBible}
              onError={report}
              onBiblesChanged={() => setBiblesVersion((v) => v + 1)}
              importRequest={bibleImportRequest}
              droppedFile={droppedBible}
            />
          </div>
          <div className="sidebar__body" hidden={tab !== "media"}>
            <MediaPanel
              media={media}
              selectedId={previewKind === "media" ? selectedMediaId : null}
              onSelect={(m) => {
                setSelectedMediaId(m.id);
                setPreviewKind("media");
              }}
              onChanged={() => void refreshMedia()}
              onError={report}
              importRequest={mediaImportRequest}
              droppedFiles={droppedMedia}
            />
          </div>
          <div className="sidebar__body" hidden={tab !== "audio"}>
            <AudioPanel tracks={tracks} player={player} onChanged={() => void refreshAudio()} onError={report} droppedFiles={droppedAudio} />
          </div>
        </section>

        <section className="panel preview">
          {previewKind === "media" && selectedMedia ? (
            <>
              <header className="panel__header">
                <h2>
                  <span className="muted">{selectedMedia.kind === "video" ? "Video" : "Foto"} · </span>
                  {selectedMedia.name}
                </h2>
              </header>
              <MediaPreview
                media={selectedMedia}
                theme={service ? serviceTheme : defaultTheme}
                serviceTitle={service?.title ?? null}
                itemTitle={service?.items.find((i) => i.id === selectedItemId)?.title ?? null}
                isLogo={settings.logoMediaId === selectedMedia.id}
                isLive={liveDeck?.deck.key === `media:${selectedMedia.id}`}
                onShow={() => showMedia(selectedMedia)}
                onAddToService={service ? () => addMediaToService(selectedMedia) : null}
                onSetServiceBackground={service ? () => void setServiceBackground(selectedMedia.id) : null}
                onSetItemBackground={selectedItemId !== null && service?.items.find((i) => i.id === selectedItemId)?.kind !== "media" ? () => void setItemBackground(selectedMedia.id) : null}
                onSetLogo={() => void saveSetting("logoMediaId", selectedMedia.id).catch(report)}
                onChanged={() => void refreshMedia()}
                onDeleted={() => {
                  setSelectedMediaId(null);
                  void refreshMedia();
                  if (service) void api.getService(service.id).then(setService).catch(report);
                }}
                onError={report}
              />
            </>
          ) : preview ? (
            <>
              <header className="panel__header">
                <h2>
                  {preview.subtitle && <span className="muted">{preview.subtitle} · </span>}
                  {preview.title}
                </h2>
                <span className="row">
                  {service && previewKind !== "service" && (
                    <button type="button" onClick={addPreviewToService} title={t("Tambahkan ke {name}", { name: service.title })}>
                      {previewKind === "songs" && previewPicked.size > 0
                        ? t("+ {n} slide ke Ibadah", { n: previewPicked.size })
                        : t("+ ke Ibadah")}
                    </button>
                  )}
                  {previewKind === "songs" && selected && (
                    <button type="button" onClick={() => setEditingSong(selected)}>
                      {t("Ubah")}
                    </button>
                  )}
                  {previewKind === "service" && service && (
                    <button
                      type="button"
                      onClick={() => {
                        const item = service.items.find((i) => i.id === selectedItemId);
                        if (item) setEditingItem(item);
                        else if (selectedKey === COVER_KEY) setEditingCover("cover");
                        else if (selectedKey === CLOSING_KEY) setEditingCover("closing");
                        else setPickingTheme(true);
                      }}
                    >
                      {t("Ubah")}
                    </button>
                  )}
                </span>
              </header>
              <SlideGrid
                slides={preview.slides}
                theme={previewTheme}
                background={preview.background}
                textStyle={preview.style}
                onEdit={
                  slideEditableItem
                    ? setEditingSlide
                    : selectedWartaItem ?? selectedMediaItem
                      ? () => setEditingItem(selectedWartaItem ?? selectedMediaItem)
                    : previewKind === "service" && (selectedKey === COVER_KEY || selectedKey === CLOSING_KEY)
                      ? () => setEditingCover(selectedKey === COVER_KEY ? "cover" : "closing")
                      : undefined
                }
                onDelete={slideEditableItem ? deleteSlide : undefined}
                onFreeEdit={
                  slideEditableItem
                    ? (index) => setFreeEditing({ kind: "item", itemId: slideEditableItem.id, index })
                    : previewKind === "service" && (selectedKey === COVER_KEY || selectedKey === CLOSING_KEY)
                      ? () => setFreeEditing({ kind: selectedKey === COVER_KEY ? "cover" : "closing" })
                      : undefined
                }
                liveIndex={liveIndexInPreview}
                onShow={showFromPreview}
                picked={previewKind === "songs" && service ? previewPicked : undefined}
                onPick={
                  previewKind === "songs" && service
                    ? (index, mods) => {
                        setPreviewPicked((cur) => nextSelection(cur, index, { ...mods, ctrl: true }, pickAnchor.current));
                        if (!mods.shift) pickAnchor.current = index;
                      }
                    : undefined
                }
                emptyText={
                  previewKind === "bible"
                    ? t("Ayat tidak ditemukan di versi ini.")
                    : bibleItemEmpty
                      ? bibleItemEmpty
                      : selectedMediaItem
                      ? t("File foto/video butir ini tidak ada di komputer ini. Klik Ubah untuk memilih file lain.")
                      : previewKind === "service"
                      ? t("Butir ini belum punya slide. Klik Ubah untuk mengisi, atau impor Alkitab untuk butir bacaan.")
                      : t("Lagu ini belum memiliki lirik.")
                }
              />
            </>
          ) : (
            <div className="empty-state">
              <p className="empty-state__title">{t("Belum ada yang dipilih")}</p>
              <p className="muted">
                {t("Pilih butir ibadah, lagu, ayat Alkitab, atau foto/video di sebelah kiri untuk melihat slidenya. Klik slide untuk menayangkannya.")}
              </p>
            </div>
          )}
        </section>

        <aside className="panel live">
          <header className="panel__header">
            <h2>
              <span className={live.mode === "normal" ? "live-dot" : "live-dot is-alert"} /> Live
            </h2>
            <span className="live__mode">
              {
                {
                  normal: "",
                  black: t("HITAM"),
                  clear: t("TEKS DISEMBUNYIKAN"),
                  logo: "LOGO",
                  countdown: t("HITUNG MUNDUR"),
                }[live.mode]
              }
            </span>
          </header>
          <LiveView
            state={live}
            logo={logo}
            logoBackground={logoBackground}
            cornerLogo={cornerLogo}
            churchName={settings.churchName}
            theme={defaultTheme}
            scale={settings.textScale}
          />
          <p className="live__meta">
            {live.slide ? `${live.slide.title} — ${t(live.slide.label)}` : t("Belum ada slide")}
          </p>
          {/* Kontrol layar ringkas: hanya ikon (keterangan di tooltip). */}
          <div className="live-bar" role="toolbar" aria-label={t("Lapisan layar")}>
            <button
              type="button"
              aria-pressed={live.mode !== "clear"}
              onClick={() => toggleMode("clear")}
              title={t("Tampilkan/sembunyikan teks slide (C)")}
              aria-label={t("Teks")}
            >
              <Icon name="text" size={18} />
            </button>
            <button
              type="button"
              aria-pressed={!live.hideBackground}
              onClick={() => void api.setLiveLayers({ hideBackground: !live.hideBackground }).catch(report)}
              title={t("Tampilkan/sembunyikan foto/video latar; teks tetap")}
              aria-label={t("Latar")}
            >
              <Icon name="image" size={18} />
            </button>
            <button
              type="button"
              aria-pressed={!!live.props?.logo}
              onClick={() => void api.setLiveLayers({ logo: !live.props?.logo }).catch(report)}
              title={t("Logo kecil di pojok layar")}
              aria-label={t("Logo pojok")}
            >
              <Icon name="cornerLogo" size={18} />
            </button>
            <button
              type="button"
              aria-pressed={!!live.props?.clock}
              onClick={() => void api.setLiveLayers({ clock: !live.props?.clock }).catch(report)}
              title={t("Jam kecil di pojok layar")}
              aria-label={t("Jam")}
            >
              <Icon name="clock" size={18} />
            </button>
            <span className="live-bar__sep" />
            <button
              type="button"
              className={live.mode === "countdown" ? "is-active" : ""}
              onClick={() => setCountdownOpen(true)}
              title={t("Hitung mundur (T)")}
              aria-label={t("Hitung mundur")}
            >
              <Icon name="timer" size={18} />
            </button>
            <button
              type="button"
              className={live.message ? "is-active" : ""}
              onClick={() => setMessageOpen(true)}
              title={t("Pesan berjalan di layar (M)")}
              aria-label={t("Pesan")}
            >
              <Icon name="message" size={18} />
            </button>
            {live.message && (
              <button
                type="button"
                onClick={() => void api.setLiveMessage(null).catch(report)}
                title={t("Hapus pesan dari layar")}
                aria-label={t("Hapus pesan dari layar")}
              >
                <Icon name="messageOff" size={18} />
              </button>
            )}
            {liveVideo && (
              <>
                <span className="live-bar__sep" />
                <button type="button" onClick={() => void api.mediaControl("play").catch(report)} title={t("Putar")} aria-label={t("Putar")}>
                  <Icon name="play" size={16} />
                </button>
                <button type="button" onClick={() => void api.mediaControl("pause").catch(report)} title={t("Jeda")} aria-label={t("Jeda")}>
                  <Icon name="pause" size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => void api.mediaControl("restart").catch(report)}
                  title={t("Dari awal")}
                  aria-label={t("Dari awal")}
                >
                  <Icon name="rotate" size={16} />
                </button>
              </>
            )}
            <button
              type="button"
              className="live-bar__all"
              onClick={() => void api.clearAllLive().catch(report)}
              title={t("Bersihkan teks, latar, props, dan pesan sekaligus")}
              aria-label={t("Bersihkan semua")}
            >
              <Icon name="clearAll" size={18} />
            </button>
          </div>
          <h3>{t("Berikutnya")}</h3>
          <SlideRenderer
            text={nextSlide?.slide.text}
            caption={nextSlide?.slide.caption}
            songTitle={nextSlide?.slide.songTitle}
            songCode={nextSlide?.slide.songCode}
            theme={nextTheme}
            layout={nextSlide?.slide.layout}
            background={nextSlide ? slideLook(nextSlide.deck, nextSlide.slide).background : null}
            textStyle={nextSlide ? slideLook(nextSlide.deck, nextSlide.slide).style : null}
            layer={nextSlide?.slide.layer}
            scale={settings.textScale}
          />
          <p className="live__meta">
            {nextSlide
              ? nextSlide.deck.key === liveDeck?.deck.key
                ? t(nextSlide.slide.label)
                : `${nextSlide.deck.title} — ${t(nextSlide.slide.label)}`
              : "—"}
          </p>
        </aside>
      </main>

      <AudioBar player={player} repeat={settings.audioRepeat} onError={report} />
      <footer className="statusbar">
        <span>
          <kbd>→</kbd>/<kbd>{t("Spasi")}</kbd> {t("berikutnya")} · <kbd>←</kbd> {t("sebelumnya")} · <kbd>B</kbd>{" "}
          {t("hitam")} · <kbd>C</kbd> {t("kosongkan")} · <kbd>L</kbd> {t("logo")} · <kbd>F1</kbd> {t("bantuan")}
          {liveDeck?.fromService && t(" · di akhir butir, otomatis lanjut ke butir berikutnya")}
        </span>
        {appVersion && (
          <span className="statusbar__version" title={t("Versi aplikasi")}>
            v{appVersion}
          </span>
        )}
      </footer>

      {editingSong && (
        <SongEditor
          song={editingSong === "new" ? null : editingSong}
          maxLines={getLyricLines()}
          preview={songPreview}
          onSave={saveSong}
          onDelete={deleteSong}
          onClose={() => {
            setEditingSong(null);
            setNewSongForService(null);
            insertAtRef.current = null;
          }}
          initialTitle={newSongForService?.title}
          heading={newSongForService ? t("Lagu baru untuk {service}", { service: service?.title ?? "" }) : undefined}
        />
      )}
      {editingItem?.kind === "warta" && (
        <WartaEditor
          item={editingItem}
          churchName={settings.churchName}
          serviceDate={service?.date ?? null}
          onMediaAdded={addMediaFromEditor}
          onSave={saveItem}
          onClose={() => {
            setEditingItem(null);
            insertAtRef.current = null;
          }}
        />
      )}
      {editingItem?.kind === "media" && (
        <MediaItemEditor
          item={"id" in editingItem ? editingItem : null}
          media={media}
          theme={service ? serviceTheme : defaultTheme}
          onMediaAdded={addMediaFromEditor}
          onSave={saveItem}
          onError={report}
          onClose={() => {
            setEditingItem(null);
            insertAtRef.current = null;
          }}
        />
      )}
      {editingItem && editingItem.kind !== "warta" && editingItem.kind !== "media" && (
        <ServiceItemEditor
          item={editingItem}
          media={media}
          onSave={saveItem}
          onClose={() => {
            setEditingItem(null);
            insertAtRef.current = null;
          }}
          preview={itemPreview}
          onImportBible={() => {
            setEditingItem(null);
            setTab("bible");
            setBibleImportRequest((n) => n + 1);
          }}
        />
      )}
      {editingSlide !== null && slideEditableItem && preview?.slides[editingSlide] && (
        <SlideTextEditor
          slide={preview.slides[editingSlide]}
          number={editingSlide + 1}
          itemTitle={slideEditableItem.title}
          isSong={slideEditableItem.kind === "song"}
          theme={serviceTheme}
          background={preview.background ?? null}
          textStyle={preview.style ?? null}
          scale={settings.textScale}
          media={media}
          slideBackground={currentBackground(service ?? { items: [] }, { kind: "item", itemId: slideEditableItem.id, index: editingSlide })}
          layer={currentLayer(service ?? { items: [] }, { kind: "item", itemId: slideEditableItem.id, index: editingSlide })}
          slideCount={preview.slides.length}
          onMediaAdded={addMediaFromEditor}
          onError={setError}
          onSave={(edit) => saveSlideText(editingSlide, edit)}
          onClose={() => setEditingSlide(null)}
          onOpenFree={() => {
            setEditingSlide(null);
            setFreeEditing({ kind: "item", itemId: slideEditableItem.id, index: editingSlide });
          }}
        />
      )}
      {freeEditing && service && preview && preview.slides[freeEditing.kind === "item" ? freeEditing.index : 0] && (
        <FreeSlideEditor
          title={
            freeEditing.kind === "item"
              ? t("slide {n} dari “{title}”", { n: freeEditing.index + 1, title: preview.title })
              : t(freeEditing.kind === "cover" ? "halaman sampul" : "halaman penutup")
          }
          slide={preview.slides[freeEditing.kind === "item" ? freeEditing.index : 0]}
          theme={serviceTheme}
          background={slideLook(preview, preview.slides[freeEditing.kind === "item" ? freeEditing.index : 0]).background}
          textStyle={slideLook(preview, preview.slides[freeEditing.kind === "item" ? freeEditing.index : 0]).style}
          scale={settings.textScale}
          media={media}
          layer={currentLayer(service, freeEditing)}
          slideCount={freeEditing.kind === "item" ? preview.slides.length : 1}
          onMediaAdded={addMediaFromEditor}
          onError={setError}
          onSave={(layer, scope) =>
            saveFreeLayer(freeEditing, layer, scope, freeEditing.kind === "item" ? preview.slides.length : 1)
          }
          onClose={() => setFreeEditing(null)}
        />
      )}
      {editingCover && service && (
        <CoverEditor
          service={service}
          which={editingCover}
          theme={serviceTheme}
          background={serviceDecks.find((d) => d.key === (editingCover === "cover" ? COVER_KEY : CLOSING_KEY))?.background ?? null}
          scale={settings.textScale}
          media={media}
          onMediaAdded={addMediaFromEditor}
          onError={setError}
          onSave={(edit) => void saveCover(editingCover, edit)}
          onClose={() => setEditingCover(null)}
          onOpenFree={() => {
            setEditingCover(null);
            setFreeEditing({ kind: editingCover });
          }}
        />
      )}
      {pickingTheme && (
        <ThemePicker
          service={service}
          sampleContent={themeSample}
          defaultThemeId={defaultTheme}
          media={media}
          customThemes={customThemes}
          onMediaAdded={addMediaFromEditor}
          onError={setError}
          onApply={(choice) => void applyTheme(choice)}
          onClose={() => setPickingTheme(false)}
        />
      )}
      {importingWord && (
        <WordImportDialog
          initialPath={typeof importingWord === "string" ? importingWord : null}
          onImported={(s, songs) => {
            setImportingWord(false);
            setSongsVersion((v) => v + 1);
            openService(s);
            if (songs && (songs.added || songs.existing)) {
              setNotice(
                t("Pustaka lagu: {n} lagu baru disimpan", { n: songs.added }) +
                  (songs.existing ? t(", {n} sudah ada (tidak ditambahkan).", { n: songs.existing }) : "."),
              );
            }
          }}
          onClose={() => setImportingWord(false)}
        />
      )}
      {libraryOpen && (
        <ServiceLibraryDialog
          services={services}
          openIds={openIds}
          liveId={liveDeck?.fromService ? liveDeck.serviceId : null}
          onOpen={(id) => {
            switchTab(id);
            setLibraryOpen(false);
          }}
          onDelete={deleteServices}
          onUndo={() => runHistory("undo")}
          onImport={() => {
            setLibraryOpen(false);
            void importFile();
          }}
          onClose={() => setLibraryOpen(false)}
        />
      )}
      {lyricsSearch !== null && (
        <LyricsSearchDialog
          initialQuery={lyricsSearch}
          serviceTitle={service?.title ?? null}
          addMode={lyricsAdd}
          onPick={pickOnlineSong}
          onPickLocal={(id, addToService) => {
            if (lyricsAdd) {
              setLyricsSearch(null);
              setLyricsAdd(false);
              void api
                .getSong(id)
                .then((song) => song && addSongToService(song))
                .catch(report);
            } else void showLibrarySong(id, addToService);
          }}
          onClose={() => {
            setLyricsSearch(null);
            setLyricsAdd(false);
            insertAtRef.current = null;
          }}
        />
      )}
      {addingSong && (
        <AddSongDialog
          songs={songs}
          onAdd={(song, pick) => {
            setAddingSong(false);
            void addSongToService(song, pick).catch(report);
          }}
          onSearchOnline={(q) => {
            setAddingSong(false);
            setLyricsAdd(true);
            setLyricsSearch(q);
          }}
          onManual={(title) => {
            setAddingSong(false);
            // Editor lagu yang sama dengan menu Lagu; setelah disimpan, lagu langsung masuk ibadah.
            setNewSongForService({ title });
            setEditingSong("new");
          }}
          onClose={() => {
            setAddingSong(false);
            insertAtRef.current = null;
          }}
        />
      )}
      {importingBook && (
        <SongbookImportDialog
          initialPath={typeof importingBook === "string" ? importingBook : null}
          onImported={(source) => {
            setSongsVersion((v) => v + 1);
            setTab("songs");
            setQuery("");
            if (source) setSongSource(source);
          }}
          onClose={() => setImportingBook(false)}
        />
      )}
      {importingApp && (
        <SongAppImportDialog
          initialPaths={Array.isArray(importingApp) ? importingApp : null}
          onImported={(source) => {
            setSongsVersion((v) => v + 1);
            setTab("songs");
            setQuery("");
            setSongSource(source);
          }}
          onClose={() => setImportingApp(false)}
        />
      )}
      {settingsOpen && (
        <SettingsDialog
          settings={settings}
          media={media}
          onError={report}
          section={settingsSection}
          onClose={() => setSettingsOpen(false)}
          onTransitions={() => {
            setSettingsOpen(false);
            setTransitionsOpen(true);
          }}
          onEditLogo={() => {
            setSettingsOpen(false);
            setLogoEditorOpen(true);
          }}
          onMediaAdded={addMediaFromEditor}
        />
      )}
      {logoEditorOpen && (
        <LogoScreenEditor
          settings={settings}
          media={media}
          onMediaAdded={addMediaFromEditor}
          onError={setError}
          onClose={() => setLogoEditorOpen(false)}
        />
      )}
      {transitionsOpen && (
        <TransitionDialog settings={settings} onError={report} onClose={() => setTransitionsOpen(false)} />
      )}
      {countdownOpen && (
        <CountdownDialog
          running={live.mode === "countdown"}
          onStart={startCountdown}
          onStop={() => {
            setCountdownOpen(false);
            void api.setLiveCountdown(null).catch(report);
          }}
          onClose={() => setCountdownOpen(false)}
        />
      )}
      {messageOpen && (
        <MessageDialog
          settings={settings}
          onError={report}
          current={live.message ?? null}
          onShow={(message) => {
            setMessageOpen(false);
            void api.setLiveMessage(message).catch(report);
          }}
          onClear={() => {
            setMessageOpen(false);
            void api.setLiveMessage(null).catch(report);
          }}
          onClose={() => setMessageOpen(false)}
        />
      )}
      {help && <HelpDialog initial={help} onClose={() => setHelp(null)} />}
      <Splash />
    </div>
  );
}
