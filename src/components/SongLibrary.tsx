import type { SongSummary } from "../lib/types";

interface Props {
  query: string;
  onQueryChange: (query: string) => void;
  songs: SongSummary[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onNew: () => void;
}

export function songCode(song: Pick<SongSummary, "book" | "number">): string {
  return [song.book, song.number].filter(Boolean).join(" ");
}

export function SongLibrary({ query, onQueryChange, songs, selectedId, onSelect, onNew }: Props) {
  return (
    <section className="panel library">
      <header className="panel__header">
        <h2>Pustaka Lagu</h2>
        <button type="button" onClick={onNew}>
          + Lagu Baru
        </button>
      </header>
      <input
        className="search"
        type="search"
        placeholder='Cari judul, lirik, atau "KJ 25"'
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
      />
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
        {songs.length === 0 && <li className="empty">Tidak ada lagu.</li>}
      </ul>
    </section>
  );
}
