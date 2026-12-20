import type { SongSummary } from "../lib/types";
import { t } from "../lib/i18n";

interface Props {
  query: string;
  onQueryChange: (query: string) => void;
  songs: SongSummary[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onNew: () => void;
  onImportBook: () => void;
}

export function songCode(song: Pick<SongSummary, "book" | "number">): string {
  return [song.book, song.number].filter(Boolean).join(" ");
}

export function SongLibrary({ query, onQueryChange, songs, selectedId, onSelect, onNew, onImportBook }: Props) {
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
        <button type="button" onClick={onNew} title={t("Tambah lagu baru")}>
          {t("+ Baru")}
        </button>
      </div>
      <button type="button" className="link" onClick={onImportBook}>
        {t("Impor buku lagu (PDF NNBT, dll.)…")}
      </button>
      <ul className="song-list">
        {songs.map((song) => (
          <li key={song.id}>
            <button
              type="button"
              className={song.id === selectedId ? "song-item is-selected" : "song-item"}
              onClick={() => onSelect(song.id)}
            >
              {songCode(song) && <span className="song-item__code">{songCode(song)}</span>}
              <span className="song-item__title">{song.title}</span>
            </button>
          </li>
        ))}
        {songs.length === 0 && <li className="empty">{t("Tidak ada lagu.")}</li>}
      </ul>
    </div>
  );
}
