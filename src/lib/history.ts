// Riwayat urungkan/ulangi (Ctrl+Z / Ctrl+Shift+Z) untuk perubahan data:
// susunan ibadah, tema, latar, dan pustaka lagu.

export interface HistoryEntry {
  /** Nama tindakan untuk pemberitahuan, mis. "Hapus butir “Doa”". */
  label: string;
  undo(): Promise<void>;
  redo(): Promise<void>;
}

export const HISTORY_LIMIT = 50;

/**
 * Tumpukan urungkan/ulangi. Langkah dijalankan berurutan (tekan Ctrl+Z
 * cepat berkali-kali tidak saling tumpang tindih). Langkah yang gagal
 * dibuang dari riwayat agar data tidak makin kacau.
 */
export class UndoHistory {
  private past: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly limit = HISTORY_LIMIT) {}

  push(entry: HistoryEntry): void {
    this.past.push(entry);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(): Promise<HistoryEntry | null> {
    return this.run(this.past, this.future, (e) => e.undo());
  }

  redo(): Promise<HistoryEntry | null> {
    return this.run(this.future, this.past, (e) => e.redo());
  }

  private run(
    from: HistoryEntry[],
    to: HistoryEntry[],
    apply: (e: HistoryEntry) => Promise<void>,
  ): Promise<HistoryEntry | null> {
    const next = this.queue.then(async () => {
      const entry = from.pop();
      if (!entry) return null;
      await apply(entry);
      to.push(entry);
      return entry;
    });
    this.queue = next.catch(() => undefined);
    return next;
  }
}

/** Penunjuk id yang bisa berubah (ibadah/lagu yang dipulihkan bisa mendapat id baru). */
export interface Handle {
  id: number;
}

/**
 * Satu handle per id, dipakai bersama oleh semua langkah riwayat untuk
 * ibadah/lagu yang sama. Saat dihapus, handle dilepas dari peta agar id yang
 * dipakai ulang oleh data baru tidak tertukar dengan riwayat lama.
 */
export class HandleMap {
  private map = new Map<number, Handle>();

  get(id: number): Handle {
    let handle = this.map.get(id);
    if (!handle) {
      handle = { id };
      this.map.set(id, handle);
    }
    return handle;
  }

  forget(handle: Handle): void {
    if (this.map.get(handle.id) === handle) this.map.delete(handle.id);
  }

  /** Handle kembali dipakai (setelah dipulihkan), mungkin dengan id baru. */
  adopt(handle: Handle, id: number): void {
    this.forget(handle);
    handle.id = id;
    this.map.set(id, handle);
  }
}

/** Kunci pintasan: Ctrl+Z = urungkan, Ctrl+Shift+Z / Ctrl+Y = ulangi. */
export function historyKey(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">): "undo" | "redo" | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const key = e.key.toLowerCase();
  if (key === "z") return e.shiftKey ? "redo" : "undo";
  if (key === "y" && !e.shiftKey) return "redo";
  return null;
}
