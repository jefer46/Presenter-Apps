import { useMemo, useState } from "react";
import { Modal } from "./Modal";
import { locale, t } from "../lib/i18n";
import type { ServiceSummary } from "../lib/types";

interface Props {
  services: ServiceSummary[];
  /** Ibadah yang sedang terbuka sebagai tab. */
  openIds: number[];
  /** Ibadah yang slidenya sedang tampil di proyektor. */
  liveId: number | null;
  onOpen: (id: number) => void;
  onDelete: (ids: number[]) => Promise<void>;
  onImport: () => void;
  /** Mengurungkan langkah terakhir (penghapusan barusan). */
  onUndo: () => Promise<void>;
  onClose: () => void;
}

type Filter = "imported" | "all";

/** "2026-12-20 04:55:35" (UTC) → "20 Des 2026, 11.55" waktu setempat. */
function formatCreated(value: string | undefined): string {
  if (!value) return "";
  const d = new Date(`${value.replace(" ", "T")}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(locale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatDay(date: string | null): string {
  if (!date) return "";
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function fileKind(source: string): "word" | "ppt" | "file" {
  if (/\.docx?$/i.test(source)) return "word";
  if (/\.pptx?$/i.test(source)) return "ppt";
  return "file";
}

/**
 * Pustaka tata ibadah: daftar ibadah hasil impor Word/PowerPoint (atau semua
 * ibadah tersimpan), dengan pencarian, buka di tab, dan hapus satu atau banyak.
 */
export function ServiceLibraryDialog({ services, openIds, liveId, onOpen, onDelete, onImport, onUndo, onClose }: Props) {
  const imported = useMemo(() => services.filter((s) => s.source), [services]);
  const [filter, setFilter] = useState<Filter>(() => (imported.length > 0 ? "imported" : "all"));
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  /** Id yang sedang menunggu konfirmasi hapus; "selected" = hapus yang dicentang. */
  const [confirm, setConfirm] = useState<number | "selected" | null>(null);
  const [busy, setBusy] = useState(false);
  /** Jumlah yang baru saja dihapus, untuk tombol Urungkan. */
  const [justDeleted, setJustDeleted] = useState(0);

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (filter === "imported" ? imported : services)
      .filter((s) => {
        const text = `${s.title} ${s.source ?? ""} ${s.date ?? ""}`.toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "") || b.id - a.id);
  }, [filter, imported, services, query]);

  // Centang yang tidak lagi terlihat (dihapus, atau tersaring) tidak ikut dihapus.
  const chosen = shown.filter((s) => selected.has(s.id)).map((s) => s.id);
  const allChosen = shown.length > 0 && chosen.length === shown.length;

  const toggle = (id: number) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const remove = async (ids: number[]) => {
    setBusy(true);
    try {
      await onDelete(ids);
      setJustDeleted(ids.length);
      setSelected((cur) => new Set([...cur].filter((id) => !ids.includes(id))));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const footer = (
    <>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={allChosen}
          disabled={shown.length === 0}
          onChange={() => setSelected(allChosen ? new Set() : new Set(shown.map((s) => s.id)))}
        />
        {t("Pilih semua")}
      </label>
      {confirm === "selected" ? (
        <>
          <span className="warn">{t("Hapus {n} tata ibadah?", { n: chosen.length })}</span>
          <button type="button" className="danger" disabled={busy} onClick={() => void remove(chosen)}>
            {t("Ya, hapus")}
          </button>
          <button type="button" onClick={() => setConfirm(null)}>
            {t("Tidak")}
          </button>
        </>
      ) : (
        <button type="button" className="danger" disabled={chosen.length === 0 || busy} onClick={() => setConfirm("selected")}>
          {t("Hapus yang dipilih ({n})", { n: chosen.length })}
        </button>
      )}
      {justDeleted > 0 && (
        <span className="service-library__undo">
          <span className="muted">{t("{n} tata ibadah dihapus.", { n: justDeleted })}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setJustDeleted(0);
              void onUndo();
            }}
          >
            {t("Urungkan")}
          </button>
        </span>
      )}
    </>
  );

  return (
    <Modal title={t("Pustaka Tata Ibadah")} onClose={onClose} className="service-library" footer={footer}>
      <div className="row">
        <input
          className="search"
          type="search"
          placeholder={t("Cari nama ibadah, nama file, atau tanggal…")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <button type="button" className="primary" onClick={onImport}>
          {t("Import baru…")}
        </button>
      </div>
      <div className="source-tabs" role="tablist" aria-label={t("Saring tata ibadah")}>
        <button type="button" role="tab" aria-selected={filter === "imported"} onClick={() => setFilter("imported")}>
          {t("Hasil import")} <span className="source-tabs__count">{imported.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={filter === "all"} onClick={() => setFilter("all")}>
          {t("Semua ibadah")} <span className="source-tabs__count">{services.length}</span>
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="empty">
          {query.trim()
            ? t("Tidak ada tata ibadah yang cocok.")
            : filter === "imported"
              ? t("Belum ada tata ibadah hasil import. Klik Import baru… untuk memilih file Word atau PowerPoint.")
              : t("Belum ada ibadah tersimpan.")}
        </p>
      ) : (
        <ul className="service-library__list">
          {shown.map((s) => {
            const isOpen = openIds.includes(s.id);
            const kind = s.source ? fileKind(s.source) : null;
            return (
              <li key={s.id} className={selected.has(s.id) ? "is-selected" : undefined}>
                <input
                  type="checkbox"
                  checked={selected.has(s.id)}
                  onChange={() => toggle(s.id)}
                  aria-label={t("Pilih {title}", { title: s.title })}
                />
                <button type="button" className="service-library__main" onClick={() => onOpen(s.id)} title={t("Buka di tab")}>
                  <span className="service-library__title">
                    {s.title || t("(tanpa judul)")}
                    {s.id === liveId && <span className="badge badge--live">{t("Tayang")}</span>}
                    {isOpen && s.id !== liveId && <span className="badge">{t("Terbuka")}</span>}
                  </span>
                  <span className="service-library__meta">
                    {s.source && (
                      <span className="service-library__file">
                        <span className={`file-kind file-kind--${kind}`}>{kind === "word" ? "W" : kind === "ppt" ? "P" : "•"}</span>
                        {s.source}
                      </span>
                    )}
                    {s.date && <span>{formatDay(s.date)}</span>}
                    <span>{t("{n} butir", { n: s.itemCount })}</span>
                    {s.createdAt && <span>{s.source ? t("diimpor {when}", { when: formatCreated(s.createdAt) }) : t("dibuat {when}", { when: formatCreated(s.createdAt) })}</span>}
                  </span>
                </button>
                <div className="service-library__actions">
                  {confirm === s.id ? (
                    <>
                      <button type="button" className="danger" disabled={busy} onClick={() => void remove([s.id])}>
                        {t("Ya, hapus")}
                      </button>
                      <button type="button" onClick={() => setConfirm(null)}>
                        {t("Tidak")}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => onOpen(s.id)}>
                        {isOpen ? t("Ke tab") : t("Buka")}
                      </button>
                      <button type="button" className="danger" onClick={() => setConfirm(s.id)} title={t("Hapus tata ibadah ini")}>
                        {t("Hapus")}
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
