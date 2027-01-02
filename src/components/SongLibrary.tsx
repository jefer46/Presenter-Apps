import type { SongSource, SongSummary } from "../lib/types";
import { t } from "../lib/i18n";
import { beginDrag } from "../lib/pointerDrag";

interface Props {
  query: string;
  onQueryChange: (query: string) => void;
  songs: SongSummary[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onNew: () => void;
  /** Kelompok per file impor; `source` terpilih: null = semua, "" = manual. */
  sources: SongSource[];
  source: string | null;
  onSourceChange: (source: string | null) => void;
  onImport: () => void;
  /** Import dari EasyWorship/OpenLP. */
  onImportApp: () => void;
  onSearchOnline: () => void;
}

export function songCode(song: Pick<SongSummary, "book" | "number">): string {
  return [song.book, song.number].filter(Boolean).join(" ");
}

/** Nama tab kelompok: nama file tanpa ekstensi. */
function sourceLabel(source: string | null): string {
  if (!source) return t("Manual");
  return source.replace(/\.(pdf|docx|pptx)$/i, "");
}

export function SongLibrary(props: Props) {
  const { query, onQueryChange, songs, selectedId, onSelect, onNew, onSearchOnline, sources, source } = props;
  const total = sources.reduce((n, s) => n + s.count, 0);
  return (
    <div className="library">
      <div className="row">
        <input
          className="search"
          type="search"
          placeholder={t('Cari judul, lirik, atau "KJ 25"')}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
      </div>
      <div className="row row--wrap">
        <button type="button" onClick={onNew} title={t("Tambah lagu baru")}>
          {t("+ Baru")}
        </button>
        <button type="button" className="primary" onClick={props.onImport} title={t("Import lagu dari buku lagu PDF atau dokumen Word")}>
          {t("Import")}
        </button>
        <button type="button" onClick={props.onImportApp} title={t("Pindahkan lagu dari EasyWorship atau OpenLP")}>
          {t("Aplikasi lain")}
        </button>
        <button type="button" onClick={onSearchOnline} title={t("Cari lirik di internet…")}>
          {t("Internet")}
        </button>
      </div>
      {sources.length > 1 && (
        <div className="source-tabs" role="tablist" aria-label={t("Kelompok lagu per file impor")}>
          <button type="button" role="tab" aria-selected={source === null} onClick={() => props.onSourceChange(null)}>
            {t("Semua")} <span className="source-tabs__count">{total}</span>
          </button>
          {sources.map((s) => {
            const key = s.source ?? "";
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={source === key}
                title={s.source ?? t("Lagu yang ditambahkan manual")}
                onClick={() => props.onSourceChange(key)}
              >
                {sourceLabel(s.source)} <span className="source-tabs__count">{s.count}</span>
              </button>
            );
          })}
        </div>
      )}
      <ul className="song-list">
        {songs.map((song) => (
          <li key={song.id}>
            <button
              type="button"
              className={song.id === selectedId ? "song-item is-selected" : "song-item"}
              onClick={() => onSelect(song.id)}
              onPointerDown={(e) =>
                beginDrag(e, { kind: "song", id: song.id, title: song.title, code: songCode(song) || null })
              }
            >
              {songCode(song) && <span className="song-item__code">{songCode(song)}</span>}
              <span className="song-item__title">{song.title}</span>
            </button>
          </li>
        ))}
        {songs.length === 0 && (
          <li className="empty">
            {t("Tidak ada lagu.")}
            {query.trim().length >= 2 && (
              <button type="button" className="primary library__online" onClick={onSearchOnline}>
                {t("Cari “{q}” di internet", { q: query.trim() })}
              </button>
            )}
          </li>
        )}
      </ul>
    </div>
  );
}
