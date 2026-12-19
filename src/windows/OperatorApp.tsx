import { useCallback, useEffect, useMemo, useState } from "react";
import { api, onLiveChange } from "../lib/api";
import { buildSlides, type Slide } from "../lib/lyrics";
import type { LiveMode, LiveState, Song, SongInput, SongSummary } from "../lib/types";
import { SlideGrid } from "../components/SlideGrid";
import { SlideRenderer } from "../components/SlideRenderer";
import { SongEditor } from "../components/SongEditor";
import { SongLibrary, songCode } from "../components/SongLibrary";

/** Slide lebih dari 4 baris dipecah agar huruf tetap besar. */
const MAX_LINES = 4;

/** Lagu yang sedang tampil di proyektor, untuk navigasi maju/mundur. */
interface LiveDeck {
  song: Song;
  slides: Slide[];
  index: number;
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export function OperatorApp() {
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Song | null>(null);
  const [editing, setEditing] = useState<Song | "new" | null>(null);
  const [live, setLive] = useState<LiveState>({ mode: "normal", slide: null });
  const [deck, setDeck] = useState<LiveDeck | null>(null);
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

  const previewSlides = useMemo(
    () => (selected ? buildSlides(selected.lyrics, selected.sequence, MAX_LINES) : []),
    [selected],
  );

  const showSlide = useCallback(
    (song: Song, slides: Slide[], index: number) => {
      const slide = slides[index];
      if (!slide) return;
      setDeck({ song, slides, index });
      api.setLiveSlide({ text: slide.text, label: slide.label, title: song.title }).catch(report);
    },
    [report],
  );

  const step = useCallback(
    (delta: number) => {
      if (deck) {
        const next = Math.min(Math.max(deck.index + delta, 0), deck.slides.length - 1);
        if (next !== deck.index) showSlide(deck.song, deck.slides, next);
      } else if (selected && delta > 0) {
        showSlide(selected, previewSlides, 0);
      }
    },
    [deck, selected, previewSlides, showSlide],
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

  const saveSong = async (input: SongInput) => {
    const saved = await api.saveSong(input);
    setEditing(null);
    setSelectedId(saved.id);
    setReloadKey((k) => k + 1);
    // Lagu yang sedang live diperbarui slidenya tanpa mengubah layar.
    if (deck?.song.id === saved.id) {
      const slides = buildSlides(saved.lyrics, saved.sequence, MAX_LINES);
      setDeck({ song: saved, slides, index: Math.min(deck.index, Math.max(slides.length - 1, 0)) });
    }
  };

  const deleteSong = async (id: number) => {
    await api.deleteSong(id).catch(report);
    setEditing(null);
    setSelectedId(null);
    if (deck?.song.id === id) setDeck(null);
    setReloadKey((k) => k + 1);
  };

  const liveIndexInPreview = deck && selected && deck.song.id === selected.id ? deck.index : null;
  const nextSlide = deck ? deck.slides[deck.index + 1] : undefined;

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
        <SongLibrary
          query={query}
          onQueryChange={setQuery}
          songs={songs}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onNew={() => setEditing("new")}
        />

        <section className="panel preview">
          {selected ? (
            <>
              <header className="panel__header">
                <h2>
                  {songCode(selected) && <span className="muted">{songCode(selected)} · </span>}
                  {selected.title}
                </h2>
                <button type="button" onClick={() => setEditing(selected)}>
                  Ubah
                </button>
              </header>
              <SlideGrid
                slides={previewSlides}
                liveIndex={liveIndexInPreview}
                onShow={(i) => showSlide(selected, previewSlides, i)}
              />
            </>
          ) : (
            <p className="empty">Pilih lagu dari pustaka untuk melihat slidenya.</p>
          )}
        </section>

        <aside className="panel live">
          <header className="panel__header">
            <h2>
              <span className="live-dot" /> Live
            </h2>
            <span className="muted">{live.mode === "normal" ? "" : live.mode === "black" ? "HITAM" : "KOSONG"}</span>
          </header>
          <SlideRenderer text={live.slide?.text} mode={live.mode} />
          <p className="live__meta">
            {live.slide ? `${live.slide.title} — ${live.slide.label}` : "Belum ada slide"}
          </p>
          <h3>Berikutnya</h3>
          <SlideRenderer text={nextSlide?.text} />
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
          maxLines={MAX_LINES}
          onSave={saveSong}
          onDelete={deleteSong}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
