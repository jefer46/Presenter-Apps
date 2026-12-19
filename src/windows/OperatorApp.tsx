import { useCallback, useEffect, useMemo, useState } from "react";
import { api, onLiveChange } from "../lib/api";
import { MAX_LYRIC_LINES, songDeck, type Deck } from "../lib/deck";
import type { LiveMode, LiveState, Song, SongInput, SongSummary } from "../lib/types";
import { BiblePanel } from "../components/BiblePanel";
import { SlideGrid } from "../components/SlideGrid";
import { SlideRenderer } from "../components/SlideRenderer";
import { SongEditor } from "../components/SongEditor";
import { SongLibrary } from "../components/SongLibrary";

type Tab = "songs" | "bible";

/** Deck yang sedang tampil di proyektor, untuk navigasi maju/mundur. */
interface LiveDeck {
  deck: Deck;
  index: number;
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export function OperatorApp() {
  const [tab, setTab] = useState<Tab>("songs");
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Song | null>(null);
  const [bibleDeck, setBibleDeck] = useState<Deck | null>(null);
  const [previewKind, setPreviewKind] = useState<Tab>("songs");
  const [editing, setEditing] = useState<Song | "new" | null>(null);
  const [live, setLive] = useState<LiveState>({ mode: "normal", slide: null });
  const [liveDeck, setLiveDeck] = useState<LiveDeck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const report = useCallback((e: unknown) => setError(String(e)), []);

  // Pencarian lagu (dengan jeda singkat saat mengetik).
  useEffect(() => {
    const timer = setTimeout(() => {
      api.searchSongs(query).then(setSongs).catch(report);
    }, 120);
    return () => clearTimeout(timer);
  }, [query, reloadKey, report]);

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
  }, [selectedId, reloadKey, report]);

  // Cermin status Live dari Rust.
  useEffect(() => {
    const unlisten = onLiveChange(setLive);
    unlisten.then(() => api.getLive()).then(setLive).catch(report);
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [report]);

  const preview: Deck | null = useMemo(() => {
    if (previewKind === "bible") return bibleDeck;
    return selected ? songDeck(selected) : null;
  }, [previewKind, bibleDeck, selected]);

  const showSlide = useCallback(
    (deck: Deck, index: number) => {
      const slide = deck.slides[index];
      if (!slide) return;
      setLiveDeck({ deck, index });
      api
        .setLiveSlide({ text: slide.text, label: slide.label, title: deck.title, caption: slide.caption ?? null })
        .catch(report);
    },
    [report],
  );

  const step = useCallback(
    (delta: number) => {
      if (liveDeck) {
        const next = Math.min(Math.max(liveDeck.index + delta, 0), liveDeck.deck.slides.length - 1);
        if (next !== liveDeck.index) showSlide(liveDeck.deck, next);
      } else if (preview && delta > 0) {
        showSlide(preview, 0);
      }
    },
    [liveDeck, preview, showSlide],
  );

  const toggleMode = useCallback(
    (mode: LiveMode) => {
      api.setLiveMode(live.mode === mode ? "normal" : mode).catch(report);
    },
    [live.mode, report],
  );

  // Pintasan keyboard. PageUp/PageDown/B juga dikirim oleh clicker presentasi.
  useEffect(() => {
    if (editing) return;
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
  }, [editing, step, toggleMode]);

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
    setEditing(null);
    selectSong(saved.id);
    setReloadKey((k) => k + 1);
    // Lagu yang sedang live diperbarui slidenya tanpa mengubah layar.
    const deck = songDeck(saved);
    setLiveDeck((current) =>
      current?.deck.key === deck.key
        ? { deck, index: Math.min(current.index, Math.max(deck.slides.length - 1, 0)) }
        : current,
    );
  };

  const deleteSong = async (id: number) => {
    await api.deleteSong(id).catch(report);
    setEditing(null);
    setSelectedId(null);
    setLiveDeck((current) => (current?.deck.key === `song:${id}` ? null : current));
    setReloadKey((k) => k + 1);
  };

  const liveIndexInPreview = liveDeck && preview && liveDeck.deck.key === preview.key ? liveDeck.index : null;
  const nextSlide = liveDeck ? liveDeck.deck.slides[liveDeck.index + 1] : undefined;

  return (
    <div className="operator">
      <header className="topbar">
        <h1>Presenter Gereja</h1>
        <span className="spacer" />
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
            <button type="button" role="tab" aria-selected={tab === "songs"} onClick={() => setTab("songs")}>
              Lagu
            </button>
            <button type="button" role="tab" aria-selected={tab === "bible"} onClick={() => setTab("bible")}>
              Alkitab
            </button>
          </div>
          {/* Kedua tab tetap terpasang agar isian tidak hilang saat berpindah. */}
          <div hidden={tab !== "songs"}>
            <SongLibrary
              query={query}
              onQueryChange={setQuery}
              songs={songs}
              selectedId={previewKind === "songs" ? selectedId : null}
              onSelect={selectSong}
              onNew={() => setEditing("new")}
            />
          </div>
          <div hidden={tab !== "bible"}>
            <BiblePanel onPreview={previewBible} onError={report} />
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
                {previewKind === "songs" && selected && (
                  <button type="button" onClick={() => setEditing(selected)}>
                    Ubah
                  </button>
                )}
              </header>
              <SlideGrid
                slides={preview.slides}
                liveIndex={liveIndexInPreview}
                onShow={(i) => showSlide(preview, i)}
                emptyText={previewKind === "bible" ? "Ayat tidak ditemukan di versi ini." : "Lagu ini belum memiliki lirik."}
              />
            </>
          ) : (
            <p className="empty">Pilih lagu atau ketik referensi Alkitab untuk melihat slidenya.</p>
          )}
        </section>

        <aside className="panel live">
          <header className="panel__header">
            <h2>
              <span className="live-dot" /> Live
            </h2>
            <span className="muted">{live.mode === "normal" ? "" : live.mode === "black" ? "HITAM" : "KOSONG"}</span>
          </header>
          <SlideRenderer text={live.slide?.text} caption={live.slide?.caption} mode={live.mode} />
          <p className="live__meta">
            {live.slide ? `${live.slide.title} — ${live.slide.label}` : "Belum ada slide"}
          </p>
          <h3>Berikutnya</h3>
          <SlideRenderer text={nextSlide?.text} caption={nextSlide?.caption} />
          <p className="live__meta">{nextSlide ? nextSlide.label : "—"}</p>
        </aside>
      </main>

      <footer className="statusbar">
        <span>
          <kbd>→</kbd>/<kbd>Spasi</kbd> berikutnya · <kbd>←</kbd> sebelumnya · <kbd>B</kbd> hitam ·{" "}
          <kbd>C</kbd> kosongkan
        </span>
      </footer>

      {editing && (
        <SongEditor
          song={editing === "new" ? null : editing}
          maxLines={MAX_LYRIC_LINES}
          onSave={saveSong}
          onDelete={deleteSong}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
