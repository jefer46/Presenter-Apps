import { useCallback, useEffect, useMemo, useState } from "react";
import { api, onLiveChange } from "../lib/api";
import { MAX_LYRIC_LINES, songDeck, type Deck } from "../lib/deck";
import {
  COVER_KEY,
  closingDeck,
  coverDeck,
  itemKey,
  resolveBibleItems,
  serviceItemDeck,
  toItemInput,
  toServiceInput,
} from "../lib/service";
import { THEME_KEY, defaultThemeId, themeById } from "../lib/themes";
import type {
  LiveMode,
  LiveState,
  Service,
  ServiceItem,
  ServiceItemInput,
  ServiceItemKind,
  ServiceSummary,
  Song,
  SongInput,
  SongSummary,
} from "../lib/types";
import { BiblePanel } from "../components/BiblePanel";
import { ServiceItemEditor } from "../components/ServiceItemEditor";
import { ServicePanel } from "../components/ServicePanel";
import { SlideGrid } from "../components/SlideGrid";
import { SlideRenderer } from "../components/SlideRenderer";
import { SongEditor } from "../components/SongEditor";
import { SongLibrary } from "../components/SongLibrary";
import { ThemePicker, type ThemeChoice } from "../components/ThemePicker";
import { WordImportDialog } from "../components/WordImportDialog";

type Tab = "service" | "songs" | "bible";

const SERVICE_KEY = "presenter.serviceId";

/** Deck yang sedang tampil di proyektor, untuk navigasi maju/mundur. */
interface LiveDeck {
  deck: Deck;
  index: number;
  /** Berasal dari susunan ibadah: di akhir butir, lanjut ke butir berikutnya. */
  fromService: boolean;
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

/** Sampul, semua butir, lalu penutup: urutan tampil satu ibadah. */
function buildServiceDecks(service: Service | null, bibleItems: Map<number, Deck>): Deck[] {
  if (!service) return [];
  return [
    coverDeck(service),
    ...service.items.map((item) => serviceItemDeck(item, bibleItems.get(item.id))),
    closingDeck(service),
  ];
}

function sameSlides(a: Deck, b: Deck): boolean {
  return a.title === b.title && JSON.stringify(a.slides) === JSON.stringify(b.slides);
}

export function OperatorApp() {
  const [tab, setTab] = useState<Tab>("service");
  const [previewKind, setPreviewKind] = useState<Tab>("service");
  const [error, setError] = useState<string | null>(null);
  const report = useCallback((e: unknown) => setError(String(e)), []);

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
  const [bibleItems, setBibleItems] = useState<Map<number, Deck>>(new Map());
  /** Butir terpilih: "item:12", atau kunci sampul/penutup. */
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selectedItemId = itemIdOf(selectedKey);
  const [editingItem, setEditingItem] = useState<ServiceItem | { kind: ServiceItemKind } | null>(null);
  const [importingWord, setImportingWord] = useState(false);

  // ---- Tema
  const [defaultTheme, setDefaultTheme] = useState(defaultThemeId);
  const [pickingTheme, setPickingTheme] = useState(false);
  const serviceTheme = themeById(service?.theme ?? defaultTheme).id;

  // ---- Live
  const [live, setLive] = useState<LiveState>({ mode: "normal", slide: null });
  const [liveDeck, setLiveDeck] = useState<LiveDeck | null>(null);

  // Pencarian lagu (dengan jeda singkat saat mengetik).
  useEffect(() => {
    const timer = setTimeout(() => {
      api.searchSongs(query).then(setSongs).catch(report);
    }, 120);
    return () => clearTimeout(timer);
  }, [query, songsVersion, report]);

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

  const refreshServices = useCallback(() => api.listServices().then(setServices).catch(report), [report]);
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

  const serviceDecks = useMemo(() => buildServiceDecks(service, bibleItems), [service, bibleItems]);

  const preview: Deck | null = useMemo(() => {
    if (previewKind === "bible") return bibleDeck;
    if (previewKind === "songs") return selected ? songDeck(selected) : null;
    return serviceDecks.find((d) => d.key === selectedKey) ?? null;
  }, [previewKind, bibleDeck, selected, serviceDecks, selectedKey]);
  const previewTheme = previewKind === "service" ? serviceTheme : defaultTheme;

  // Bila isi deck yang sedang live berubah (lagu/butir diedit), perbarui slidenya
  // tanpa mengubah layar proyektor.
  useEffect(() => {
    setLiveDeck((current) => {
      if (!current) return current;
      const fresh = current.fromService
        ? serviceDecks.find((d) => d.key === current.deck.key)
        : selected && songDeck(selected).key === current.deck.key
          ? songDeck(selected)
          : undefined;
      if (!fresh || sameSlides(fresh, current.deck)) return current;
      return { ...current, deck: fresh, index: Math.min(current.index, Math.max(fresh.slides.length - 1, 0)) };
    });
  }, [serviceDecks, selected]);

  const showSlide = useCallback(
    (deck: Deck, index: number, fromService: boolean, theme = fromService ? serviceTheme : defaultTheme) => {
      const slide = deck.slides[index];
      if (!slide) return;
      setLiveDeck({ deck, index, fromService });
      api
        .setLiveSlide({
          text: slide.text,
          label: slide.label,
          title: deck.title,
          caption: slide.caption ?? null,
          theme,
          layout: slide.layout ?? "content",
        })
        .catch(report);
    },
    [report, serviceTheme, defaultTheme],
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
        showSlide(liveDeck.deck, next, liveDeck.fromService);
        return;
      }
      if (!liveDeck.fromService) return;
      // Lanjut ke butir ibadah berikutnya/sebelumnya yang punya slide.
      let position = serviceDecks.findIndex((d) => d.key === liveDeck.deck.key);
      if (position < 0) return;
      for (position += delta; position >= 0 && position < serviceDecks.length; position += delta) {
        const deck = serviceDecks[position];
        if (deck.slides.length === 0) continue;
        showSlide(deck, delta > 0 ? 0 : deck.slides.length - 1, true);
        // Pratinjau ikut pindah bila operator sedang melihat butir yang live.
        if (previewKind === "service" && selectedKey === liveDeck.deck.key) setSelectedKey(deck.key);
        return;
      }
    },
    [liveDeck, preview, previewKind, selectedKey, serviceDecks, showFromPreview, showSlide],
  );

  const toggleMode = useCallback(
    (mode: LiveMode) => {
      api.setLiveMode(live.mode === mode ? "normal" : mode).catch(report);
    },
    [live.mode, report],
  );

  const modalOpen = editingSong !== null || editingItem !== null || importingWord || pickingTheme;

  // Pintasan keyboard. PageUp/PageDown/B juga dikirim oleh clicker presentasi.
  useEffect(() => {
    if (modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.key) {
        case "ArrowRight":
        case "ArrowDown":
        case "PageDown":
        case " ":
          e.preventDefault();
          step(1);
          break;
        case "ArrowLeft":
        case "ArrowUp":
        case "PageUp":
          e.preventDefault();
          step(-1);
          break;
        case "b":
        case "B":
        case ".":
          toggleMode("black");
          break;
        case "c":
        case "C":
          toggleMode("clear");
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, step, toggleMode]);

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
    const saved = await api.saveSong(input);
    setEditingSong(null);
    selectSong(saved.id);
    setSongsVersion((v) => v + 1);
  };

  const deleteSong = async (id: number) => {
    await api.deleteSong(id).catch(report);
    setEditingSong(null);
    setSelectedId(null);
    setLiveDeck((current) => (current?.deck.key === `song:${id}` ? null : current));
    setSongsVersion((v) => v + 1);
  };

  // ---- Aksi ibadah
  const openService = (s: Service) => {
    setService(s);
    setServiceId(s.id);
    setTab("service");
    setPreviewKind("service");
    setSelectedKey(s.items[0] ? itemKey(s.items[0]) : null);
    void refreshServices();
  };

  const saveItems = async (items: ServiceItemInput[]) => {
    if (!service) return;
    try {
      const saved = await api.saveService(toServiceInput(service, items));
      setService(saved);
      void refreshServices();
      return saved;
    } catch (e) {
      report(e);
    }
  };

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
    if (!service) return;
    await api.deleteService(service.id).catch(report);
    localStorage.removeItem(SERVICE_KEY);
    setServiceId(null);
    setSelectedKey(null);
    setLiveDeck((current) => (current?.fromService ? null : current));
    void refreshServices();
  };

  const moveItem = (index: number, delta: number) => {
    if (!service) return;
    const items = service.items.map(toItemInput);
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    void saveItems(items);
  };

  const removeItem = (index: number) => {
    if (!service) return;
    const items = service.items.map(toItemInput);
    const [removed] = items.splice(index, 1);
    if (removed.id === selectedItemId) setSelectedKey(null);
    void saveItems(items);
  };

  /** Butir baru disisipkan setelah butir yang dipilih (sampul: di awal), atau di akhir. */
  const insertItem = async (input: ServiceItemInput) => {
    if (!service) return;
    const items = service.items.map(toItemInput);
    const selectedAt = service.items.findIndex((i) => i.id === selectedItemId);
    const position = selectedKey === COVER_KEY ? 0 : selectedAt >= 0 ? selectedAt + 1 : items.length;
    items.splice(position, 0, input);
    const saved = await saveItems(items);
    const added = saved?.items[position];
    if (added) setSelectedKey(itemKey(added));
  };

  const saveItem = (input: ServiceItemInput) => {
    setEditingItem(null);
    if (!service) return;
    if (input.id) {
      void saveItems(service.items.map((i) => (i.id === input.id ? input : toItemInput(i))));
    } else {
      void insertItem(input);
    }
  };

  const addPreviewToService = () => {
    if (!service || !preview) return;
    if (previewKind === "songs" && selected) {
      void insertItem({
        kind: "song",
        title: selected.title,
        subtitle: [selected.book, selected.number].filter(Boolean).join(" ") || null,
        body: "",
        songId: selected.id,
      });
    } else if (previewKind === "bible") {
      void insertItem({ kind: "bible", title: preview.title, subtitle: preview.subtitle ?? null, body: preview.title });
    }
  };

  const liveIndexInPreview = liveDeck && preview && liveDeck.deck.key === preview.key ? liveDeck.index : null;
  const nextSlide = useMemo(() => {
    if (!liveDeck) return undefined;
    const inDeck = liveDeck.deck.slides[liveDeck.index + 1];
    if (inDeck || !liveDeck.fromService) return inDeck ? { slide: inDeck, deck: liveDeck.deck } : undefined;
    const position = serviceDecks.findIndex((d) => d.key === liveDeck.deck.key);
    const deck = serviceDecks.slice(position + 1).find((d) => d.slides.length > 0);
    return deck ? { slide: deck.slides[0], deck } : undefined;
  }, [liveDeck, serviceDecks]);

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

  const applyTheme = async (choice: ThemeChoice) => {
    setPickingTheme(false);
    if (choice.makeDefault || !service) {
      localStorage.setItem(THEME_KEY, choice.themeId);
      setDefaultTheme(choice.themeId);
    }
    let theme = choice.makeDefault || !service ? choice.themeId : serviceTheme;
    let decks = serviceDecks;
    if (service) {
      try {
        const saved = await api.saveService({
          ...toServiceInput(service),
          theme: choice.themeId,
          coverText: choice.coverText,
          closingText: choice.closingText,
        });
        setService(saved);
        theme = choice.themeId;
        decks = buildServiceDecks(saved, bibleItems);
      } catch (e) {
        report(e);
        return;
      }
    }
    // Slide yang sedang tampil langsung memakai tema baru (kecuali layar sedang hitam/kosong).
    if (liveDeck && live.mode === "normal") {
      const deck = liveDeck.fromService ? decks.find((d) => d.key === liveDeck.deck.key) : liveDeck.deck;
      if (deck && (liveDeck.fromService || choice.makeDefault || !service)) {
        showSlide(deck, Math.min(liveDeck.index, deck.slides.length - 1), liveDeck.fromService, theme);
      }
    }
  };

  return (
    <div className="operator">
      <header className="topbar">
        <h1>Presenter Gereja</h1>
        {service && <span className="muted topbar__service">{service.title}</span>}
        <span className="spacer" />
        <button type="button" onClick={() => setPickingTheme(true)} title="Pilih tema tampilan">
          Tema: {themeById(service ? serviceTheme : defaultTheme).name}
        </button>
        <button type="button" onClick={() => api.openOutput().catch(report)}>
          Buka Layar Proyektor
        </button>
        <button
          type="button"
          className={live.mode === "clear" ? "mode is-active" : "mode"}
          onClick={() => toggleMode("clear")}
          title="Sembunyikan teks, latar tetap (C)"
        >
          Kosongkan <kbd>C</kbd>
        </button>
        <button
          type="button"
          className={live.mode === "black" ? "mode mode--black is-active" : "mode mode--black"}
          onClick={() => toggleMode("black")}
          title="Layar hitam (B)"
        >
          Hitam <kbd>B</kbd>
        </button>
      </header>

      {error && (
        <div className="error-bar" role="alert">
          {error}
          <button type="button" onClick={() => setError(null)}>
            Tutup
          </button>
        </div>
      )}

      <main className="workspace">
        <section className="panel sidebar">
          <div className="tabs" role="tablist">
            {(
              [
                ["service", "Ibadah"],
                ["songs", "Lagu"],
                ["bible", "Alkitab"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          {/* Semua tab tetap terpasang agar isian tidak hilang saat berpindah. */}
          <div hidden={tab !== "service"}>
            <ServicePanel
              services={services}
              service={service}
              selectedKey={previewKind === "service" ? selectedKey : null}
              liveKey={liveDeck?.fromService ? liveDeck.deck.key : null}
              slideCounts={slideCounts}
              onOpen={(id) => {
                setServiceId(id);
                setSelectedKey(null);
              }}
              onCreate={createService}
              onDuplicate={duplicateService}
              onDelete={deleteService}
              onImportWord={() => setImportingWord(true)}
              onSelect={(key) => {
                setSelectedKey(key);
                setPreviewKind("service");
              }}
              themeName={themeById(serviceTheme).name}
              onOpenTheme={() => setPickingTheme(true)}
              onMoveItem={moveItem}
              onEditItem={setEditingItem}
              onRemoveItem={removeItem}
              onAddText={() => setEditingItem({ kind: "text" })}
            />
          </div>
          <div hidden={tab !== "songs"}>
            <SongLibrary
              query={query}
              onQueryChange={setQuery}
              songs={songs}
              selectedId={previewKind === "songs" ? selectedId : null}
              onSelect={selectSong}
              onNew={() => setEditingSong("new")}
            />
          </div>
          <div hidden={tab !== "bible"}>
            <BiblePanel
              onPreview={previewBible}
              onError={report}
              onBiblesChanged={() => setBiblesVersion((v) => v + 1)}
            />
          </div>
        </section>

        <section className="panel preview">
          {preview ? (
            <>
              <header className="panel__header">
                <h2>
                  {preview.subtitle && <span className="muted">{preview.subtitle} · </span>}
                  {preview.title}
                </h2>
                <span className="row">
                  {service && previewKind !== "service" && (
                    <button type="button" onClick={addPreviewToService} title={`Tambahkan ke ${service.title}`}>
                      + ke Ibadah
                    </button>
                  )}
                  {previewKind === "songs" && selected && (
                    <button type="button" onClick={() => setEditingSong(selected)}>
                      Ubah
                    </button>
                  )}
                  {previewKind === "service" && service && (
                    <button
                      type="button"
                      onClick={() => {
                        const item = service.items.find((i) => i.id === selectedItemId);
                        if (item) setEditingItem(item);
                        else setPickingTheme(true);
                      }}
                    >
                      {selectedItemId === null ? "Ubah teks & tema" : "Ubah"}
                    </button>
                  )}
                </span>
              </header>
              <SlideGrid
                slides={preview.slides}
                theme={previewTheme}
                liveIndex={liveIndexInPreview}
                onShow={showFromPreview}
                emptyText={
                  previewKind === "bible"
                    ? "Ayat tidak ditemukan di versi ini."
                    : previewKind === "service"
                      ? "Butir ini belum punya slide. Klik Ubah untuk mengisi, atau impor Alkitab untuk butir bacaan."
                      : "Lagu ini belum memiliki lirik."
                }
              />
            </>
          ) : (
            <p className="empty">Pilih butir ibadah, lagu, atau ketik referensi Alkitab untuk melihat slidenya.</p>
          )}
        </section>

        <aside className="panel live">
          <header className="panel__header">
            <h2>
              <span className="live-dot" /> Live
            </h2>
            <span className="muted">{live.mode === "normal" ? "" : live.mode === "black" ? "HITAM" : "KOSONG"}</span>
          </header>
          <SlideRenderer
            text={live.slide?.text}
            caption={live.slide?.caption}
            mode={live.mode}
            theme={live.slide?.theme}
            layout={live.slide?.layout}
          />
          <p className="live__meta">
            {live.slide ? `${live.slide.title} — ${live.slide.label}` : "Belum ada slide"}
          </p>
          <h3>Berikutnya</h3>
          <SlideRenderer
            text={nextSlide?.slide.text}
            caption={nextSlide?.slide.caption}
            theme={liveDeck?.fromService ? serviceTheme : defaultTheme}
            layout={nextSlide?.slide.layout}
          />
          <p className="live__meta">
            {nextSlide
              ? nextSlide.deck.key === liveDeck?.deck.key
                ? nextSlide.slide.label
                : `${nextSlide.deck.title} — ${nextSlide.slide.label}`
              : "—"}
          </p>
        </aside>
      </main>

      <footer className="statusbar">
        <span>
          <kbd>→</kbd>/<kbd>Spasi</kbd> berikutnya · <kbd>←</kbd> sebelumnya · <kbd>B</kbd> hitam ·{" "}
          <kbd>C</kbd> kosongkan
          {liveDeck?.fromService && " · di akhir butir, otomatis lanjut ke butir berikutnya"}
        </span>
      </footer>

      {editingSong && (
        <SongEditor
          song={editingSong === "new" ? null : editingSong}
          maxLines={MAX_LYRIC_LINES}
          onSave={saveSong}
          onDelete={deleteSong}
          onClose={() => setEditingSong(null)}
        />
      )}
      {editingItem && <ServiceItemEditor item={editingItem} onSave={saveItem} onClose={() => setEditingItem(null)} />}
      {pickingTheme && (
        <ThemePicker
          service={service}
          sampleContent={themeSample}
          defaultThemeId={defaultTheme}
          onApply={(choice) => void applyTheme(choice)}
          onClose={() => setPickingTheme(false)}
        />
      )}
      {importingWord && (
        <WordImportDialog
          onImported={(s) => {
            setImportingWord(false);
            setSongsVersion((v) => v + 1);
            openService(s);
          }}
          onClose={() => setImportingWord(false)}
        />
      )}
    </div>
  );
}
