import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api } from "../lib/api";
import { BOOK_COUNT, FIRST_NT_BOOK, bookDisplayName, normalizeBookName } from "../lib/bibleBooks";
import { bibleDeck, type Deck } from "../lib/deck";
import { formatReference, parseReferenceInput, type Reference } from "../lib/reference";
import type { BibleInfo, BookInfo, VerseRow } from "../lib/types";

import { PREFERRED_BIBLE_KEY as STORAGE_KEY } from "../lib/service";
import { locale, t } from "../lib/i18n";

interface Props {
  onPreview: (deck: Deck) => void;
  onError: (error: unknown) => void;
  /** Dipanggil setelah impor/hapus atau ganti versi, agar butir Alkitab di ibadah diperbarui. */
  onBiblesChanged?: () => void;
  /** Bertambah = buka dialog impor (dari menu). */
  importRequest?: number;
  /** File .ewb yang dijatuhkan ke jendela. */
  droppedFile?: { path: string; n: number } | null;
}

export function BiblePanel({ onPreview, onError, onBiblesChanged, importRequest = 0, droppedFile }: Props) {
  const [bibles, setBibles] = useState<BibleInfo[]>([]);
  const [bibleId, setBibleId] = useState<number | null>(() => Number(localStorage.getItem(STORAGE_KEY)) || null);
  const [books, setBooks] = useState<BookInfo[]>([]);
  const [input, setInput] = useState("");
  const [results, setResults] = useState<VerseRow[] | null>(null);
  const [pendingImport, setPendingImport] = useState<{ path: string; name: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const bible = bibles.find((b) => b.id === bibleId) ?? bibles[0] ?? null;

  const refreshBibles = useCallback(() => api.listBibles().then(setBibles).catch(onError), [onError]);
  useEffect(() => {
    void refreshBibles();
  }, [refreshBibles]);

  useEffect(() => {
    if (!bible) {
      setBooks([]);
      return;
    }
    localStorage.setItem(STORAGE_KEY, String(bible.id));
    onBiblesChanged?.();
    api.bibleBooks(bible.id).then(setBooks).catch(onError);
  }, [bible?.id, onError]);

  // Singkatan dari file (mis. "Kej.", "Gen.") ikut dikenali saat mengetik.
  const fileAliases = useMemo(
    () => new Map(books.map((b) => [normalizeBookName(b.name), b.book])),
    [books],
  );
  const nameOf = useCallback(
    (book: number) => bookDisplayName(book, bible?.language, books.find((b) => b.book === book)?.name),
    [bible?.language, books],
  );
  const parsed = useMemo(() => parseReferenceInput(input, fileAliases), [input, fileAliases]);

  const loadReference = useCallback(
    async (ref: Reference) => {
      if (!bible) return;
      const verses = await api.biblePassage({
        bibleId: bible.id,
        book: ref.book,
        startChapter: ref.startChapter,
        startVerse: ref.startVerse ?? 1,
        endChapter: ref.endChapter,
        endVerse: ref.endVerse ?? 999,
      });
      onPreview(bibleDeck(verses, ref, nameOf(ref.book), bible.name));
    },
    [bible, nameOf, onPreview],
  );

  const search = useCallback(
    (query: string) => {
      if (bible) api.bibleSearch(bible.id, query).then(setResults).catch(onError);
    },
    [bible, onError],
  );

  // Referensi langsung tampil di pratinjau saat mengetik (proyektor tidak berubah).
  // Teks yang bukan referensi dicari sebagai kata.
  const run = useCallback(() => {
    if (parsed.kind === "reference") {
      setResults(null);
      loadReference(parsed.reference).catch(onError);
    } else if (parsed.kind === "none" && input.trim().length >= 3) {
      search(input);
    } else {
      setResults(null);
    }
  }, [parsed, input, loadReference, search, onError]);

  useEffect(() => {
    const timer = setTimeout(run, 250);
    return () => clearTimeout(timer);
  }, [run]);

  const fill = (text: string) => {
    setInput(text);
    inputRef.current?.focus();
  };

  const chooseFile = async () => {
    try {
      const path = await open({
        multiple: false,
        directory: false,
        filters: [{ name: t("Alkitab EasyWorship"), extensions: ["ewb"] }],
      });
      if (typeof path !== "string") return;
      const stem = path.split(/[\\/]/).pop()?.replace(/\.ewb$/i, "") ?? "";
      setPendingImport({ path, name: stem.slice(0, 20) });
    } catch (e) {
      onError(e);
    }
  };

  useEffect(() => {
    if (importRequest > 0) void chooseFile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [importRequest]);

  useEffect(() => {
    if (!droppedFile) return;
    const stem = droppedFile.path.split(/[\\/]/).pop()?.replace(/\.ewb$/i, "") ?? "";
    setPendingImport({ path: droppedFile.path, name: stem.slice(0, 20) });
  }, [droppedFile]);

  const runImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      const info = await api.importBible(pendingImport.path, pendingImport.name);
      setPendingImport(null);
      setBibleId(info.id);
      await refreshBibles();
    } catch (e) {
      onError(e);
    } finally {
      setImporting(false);
    }
  };

  const removeBible = async () => {
    if (!bible) return;
    await api.deleteBible(bible.id).catch(onError);
    setConfirmDelete(false);
    setBibleId(null);
    await refreshBibles();
  };

  const importForm = pendingImport && (
    <div className="import-form">
      <label className="field">
        {t("Nama versi (mis. TB, BIS, KJV)")}
        <input
          value={pendingImport.name}
          onChange={(e) => setPendingImport({ ...pendingImport, name: e.target.value })}
          autoFocus
        />
      </label>
      <small className="muted">
        {t("Teks hanya disimpan di komputer ini. Pastikan gereja memiliki izin untuk versi Alkitab tersebut.")}
      </small>
      <div className="row">
        <button type="button" className="primary" onClick={runImport} disabled={importing || !pendingImport.name.trim()}>
          {importing ? t("Mengimpor…") : t("Impor")}
        </button>
        <button type="button" onClick={() => setPendingImport(null)} disabled={importing}>
          {t("Batal")}
        </button>
      </div>
    </div>
  );

  if (!bible) {
    return (
      <div className="bible">
        <p className="empty">
          {t("Belum ada Alkitab. Impor file Alkitab EasyWorship (")}<code>.ewb</code>{t(") yang dimiliki gereja.")}
        </p>
        {importForm ?? (
          <button type="button" className="primary" onClick={chooseFile}>
            {t("Impor Alkitab (.ewb)")}
          </button>
        )}
      </div>
    );
  }

  const bookButtons = (from: number, to: number) => (
    <div className="chip-grid">
      {Array.from({ length: to - from + 1 }, (_, i) => from + i)
        .filter((n) => books.some((b) => b.book === n))
        .map((n) => (
          <button key={n} type="button" className="chip" onClick={() => fill(`${nameOf(n)} `)} title={nameOf(n)}>
            {books.find((b) => b.book === n)?.name.replace(/\.$/, "") ?? n}
          </button>
        ))}
    </div>
  );

  const currentBook = parsed.kind === "book" ? books.find((b) => b.book === parsed.book) : undefined;

  return (
    <div className="bible">
      <div className="row">
        {bibles.length > 1 ? (
          <select value={bible.id} onChange={(e) => setBibleId(Number(e.target.value))}>
            {bibles.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        ) : (
          <strong>{bible.name}</strong>
        )}
        <span className="muted">{t("{n} ayat", { n: bible.verseCount.toLocaleString(locale()) })}</span>
        <span className="spacer" />
        <button type="button" onClick={chooseFile} title={t("Impor versi lain")}>
          {t("+ Impor")}
        </button>
      </div>
      {importForm}

      <input
        ref={inputRef}
        className="search"
        type="search"
        placeholder={t('Ketik "yoh 3:16-18" atau kata yang dicari')}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            run();
            e.currentTarget.blur(); // panah kanan langsung menampilkan slide pertama
          }
        }}
      />

      {parsed.kind === "reference" && (
        <p className="hint">
          {t("Pratinjau: {ref} · Enter lalu → untuk tampil", { ref: formatReference(parsed.reference, nameOf(parsed.reference.book)) })}
        </p>
      )}

      {currentBook && (
        <>
          <h3>{t("{book} — pilih pasal", { book: nameOf(currentBook.book) })}</h3>
          <div className="chip-grid">
            {Array.from({ length: currentBook.chapters }, (_, i) => i + 1).map((c) => (
              <button key={c} type="button" className="chip" onClick={() => fill(`${nameOf(currentBook.book)} ${c}`)}>
                {c}
              </button>
            ))}
          </div>
          <button type="button" className="link" onClick={() => search(input)}>
            {t("Cari kata “{q}” sebagai teks", { q: input.trim() })}
          </button>
        </>
      )}

      {results && (
        <ul className="verse-results">
          {results.length === 0 && <li className="empty">{t("Tidak ditemukan.")}</li>}
          {results.map((v) => (
            <li key={`${v.book}:${v.chapter}:${v.verse}`}>
              <button type="button" onClick={() => fill(`${nameOf(v.book)} ${v.chapter}:${v.verse}`)}>
                <strong>
                  {nameOf(v.book)} {v.chapter}:{v.verse}
                </strong>{" "}
                <span className="muted">{v.text}</span>
              </button>
            </li>
          ))}
          {results.length === 100 && <li className="muted">{t("Menampilkan 100 hasil pertama.")}</li>}
        </ul>
      )}

      {!input.trim() && (
        <>
          <h3>{t("Perjanjian Lama")}</h3>
          {bookButtons(1, FIRST_NT_BOOK - 1)}
          <h3>{t("Perjanjian Baru")}</h3>
          {bookButtons(FIRST_NT_BOOK, BOOK_COUNT)}
          <div className="row danger-zone">
            {confirmDelete ? (
              <>
                <span className="warn">{t("Hapus {name} dari aplikasi?", { name: bible.name })}</span>
                <button type="button" className="danger" onClick={removeBible}>
                  {t("Ya, hapus")}
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)}>
                  {t("Tidak")}
                </button>
              </>
            ) : (
              <button type="button" className="link" onClick={() => setConfirmDelete(true)}>
                {t("Hapus versi {name}", { name: bible.name })}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
