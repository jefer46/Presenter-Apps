import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { beginDrag, isOver, registerDropTarget, useDragState, type DragPayload } from "../lib/pointerDrag";
import { CLOSING_KEY, COVER_KEY, closingText, coverText, formatDate, itemKey, nextSunday, shownSubtitle } from "../lib/service";
import type { Service, ServiceItem, ServiceSummary } from "../lib/types";
import { locale, t } from "../lib/i18n";
import { Icon } from "./Icon";

const KIND_LABEL: Record<ServiceItem["kind"], string> = { song: "Lagu", text: "Liturgi", bible: "Alkitab", warta: "Warta", media: "Media" };

/** Isian siap pakai di menu + tambah butir. */
export type ItemTemplate = "sermon" | "praise" | "warta" | "media";

interface Props {
  services: ServiceSummary[];
  service: Service | null;
  selectedKey: string | null;
  liveKey: string | null;
  /** Jumlah slide per butir, untuk menandai butir yang masih kosong. */
  slideCounts: Map<number, number>;
  onOpen: (id: number) => void;
  onCreate: (title: string, date: string | null) => void;
  onDuplicate: (title: string, date: string | null) => void;
  onDelete: () => void;
  /** Membuka pustaka tata ibadah (daftar hasil import, hapus). */
  onOpenLibrary: () => void;
  onRename: (title: string, date: string | null) => void;
  /** Impor tata ibadah dari Word atau PowerPoint. */
  onImport: () => void;
  /** Memilih butir ("item:12"), sampul, atau penutup. */
  onSelect: (key: string) => void;
  themeName: string;
  onOpenTheme: () => void;
  onMoveItem: (index: number, delta: number) => void;
  /** Butir diseret ke posisi sisip `to` (0 = paling atas, n = paling bawah). */
  onMoveItemTo: (from: number, to: number) => void;
  /** Lagu dari pustaka dijatuhkan di posisi sisip `at`. */
  onDropSong: (song: Extract<DragPayload, { kind: "song" }>, at: number) => void;
  onEditItem: (item: ServiceItem) => void;
  /** Membuka editor sampul atau penutup. */
  onEditSpecial: (key: string) => void;
  onRemoveItem: (index: number) => void;
  /** Menggandakan butir (salinan tepat di bawahnya). */
  onDuplicateItem: (index: number) => void;
  /** Menyalin sampul/penutup menjadi slide liturgi. */
  onDuplicateSpecial: (key: string) => void;
  /** Tambah teks liturgi; `at` = posisi sisip (tombol + di butir), tanpa nilai = di bawah butir terakhir. */
  onAddText: (at?: number) => void;
  /** Slide khusus khotbah / puji-pujian tepat di posisi `at`. */
  onAddTemplate: (at: number, template: ItemTemplate) => void;
  /** Membuka dialog tambah lagu (database atau internet); `at` seperti onAddText. */
  onAddSong: (at?: number) => void;
  /** Menyimpan ibadah ke file .rwp. */
  onSaveFile: () => void;
  /** Permintaan membuka formulir dari menu (n bertambah tiap permintaan). */
  formRequest?: { mode: "new" | "duplicate" | "rename"; n: number };
}

type FormMode = "new" | "duplicate" | "rename" | null;

export function ServicePanel(props: Props) {
  const { services, service, selectedKey, liveKey, slideCounts } = props;
  // Butir yang baru ditambahkan/dipilih selalu terlihat di daftar (tanpa menggulir sendiri).
  const itemCount = service?.items.length ?? 0;
  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>("li.is-selected");
    row?.scrollIntoView?.({ block: "nearest" });
  }, [selectedKey, itemCount]);
  const [form, setForm] = useState<FormMode>(null);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Seret butir untuk mengubah urutan, atau jatuhkan lagu dari pustaka.
  const listRef = useRef<HTMLOListElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const drag = useDragState();
  const hasService = !!service;
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    return registerDropTarget(el, {
      accepts: (p) => p.kind === "item" || p.kind === "song",
      onDrop: (p, _x, y) => {
        const at = insertionIndex(el, y);
        if (p.kind === "item") propsRef.current.onMoveItemTo(p.index, at);
        else if (p.kind === "song") propsRef.current.onDropSong(p, at);
      },
    });
  }, [hasService]);
  let dropAt = drag && isOver(listRef.current, drag) ? insertionIndex(listRef.current!, drag.y) : null;
  // Menjatuhkan butir di tempatnya sendiri tidak mengubah apa-apa: tanpa penanda.
  if (drag?.payload.kind === "item" && dropAt !== null && (dropAt === drag.payload.index || dropAt === drag.payload.index + 1)) {
    dropAt = null;
  }
  const draggingIndex = drag?.payload.kind === "item" ? drag.payload.index : null;

  const openForm = (mode: FormMode) => {
    setForm(mode);
    setTitle(mode !== "new" && service ? service.title : t("Ibadah Minggu"));
    setDate(mode === "rename" && service ? (service.date ?? "") : nextSunday());
  };

  useEffect(() => {
    if (props.formRequest && props.formRequest.n > 0) {
      if (props.formRequest.mode !== "new" && !service) return;
      openForm(props.formRequest.mode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.formRequest]);

  const submit = () => {
    if (!title.trim()) return;
    if (form === "duplicate") props.onDuplicate(title.trim(), date || null);
    else if (form === "rename") props.onRename(title.trim(), date || null);
    else props.onCreate(title.trim(), date || null);
    setForm(null);
  };

  return (
    <div className="service">
      {/* Pilihan ibadah dan tombolnya tetap terlihat (freeze) saat daftar butir digulir. */}
      <div className="service__head" data-sticky>
      <div className="row">
        <select
          value={service?.id ?? ""}
          onChange={(e) => e.target.value && props.onOpen(Number(e.target.value))}
          aria-label={t("Pilih ibadah")}
        >
          {!service && <option value="">{t("— Pilih ibadah —")}</option>}
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.date ? `${s.date} · ` : ""}
              {s.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="icon-button"
          onClick={props.onOpenLibrary}
          title={t("Pustaka tata ibadah (Ctrl+L)")}
          aria-label={t("Pustaka tata ibadah")}
        >
          <Icon name="library" />
        </button>
      </div>
      {/* Ringkas: hanya ikon, keterangan di tooltip. */}
      <div className="row service__actions service__actions--icons">
        <button type="button" onClick={() => openForm("new")} title={t("Ibadah baru")} aria-label={t("Ibadah baru")}>
          <Icon name="newDoc" size={18} />
        </button>
        <button
          type="button"
          className="primary"
          onClick={props.onImport}
          title={t("Buka file ibadah (.rwp) atau impor dari Word/PowerPoint")}
          aria-label={t("Import")}
        >
          <Icon name="import" size={18} />
        </button>
        {service && (
          <button type="button" onClick={() => openForm("duplicate")} title={t("Salin untuk minggu berikutnya")} aria-label={t("Salin")}>
            <Icon name="copy" size={18} />
          </button>
        )}
        {service && (
          <button
            type="button"
            onClick={props.onSaveFile}
            title={t("Simpan ibadah ini ke file .rwp untuk dibuka di komputer lain (Ctrl+Shift+S)")}
            aria-label={t("Simpan File")}
          >
            <Icon name="save" size={18} />
          </button>
        )}
      </div>
      </div>

      {form && (
        <div className="import-form">
          <label className="field">
            {t("Nama ibadah")}
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              autoFocus
            />
          </label>
          <label className="field">
            {t("Tanggal")}
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="row">
            <button type="button" className="primary" onClick={submit} disabled={!title.trim()}>
              {form === "duplicate" ? t("Salin") : form === "rename" ? t("Simpan") : t("Buat")}
            </button>
            <button type="button" onClick={() => setForm(null)}>
              {t("Batal")}
            </button>
          </div>
        </div>
      )}

      {!service ? (
        <p className="empty">{t("Belum ada ibadah yang dibuka. Buat baru, buka file ibadah (.rwp), atau impor tata ibadah dari file Word atau PowerPoint.")}</p>
      ) : (
        <>
          <p className="muted service__date">
            {formatDate(service.date, locale())}
            <button type="button" className="linklike" onClick={() => openForm("rename")} title={t("Ubah nama dan tanggal ibadah")}>
              {t("ubah")}
            </button>
          </p>
          <button type="button" className="theme-button" onClick={props.onOpenTheme} title={t("Pilih tema tampilan")}>
            {t("Tema:")} <strong>{props.themeName}</strong>
            <span className="muted"> {t("· ubah tema, sampul, penutup")}</span>
          </button>
          <ol className={drag && isOver(listRef.current, drag) ? "item-list is-drop-target" : "item-list"} ref={listRef}>
            <SpecialRow
              label={t("Sampul")}
              title={firstLine(coverText(service)) || t("Judul ibadah")}
              rowKey={COVER_KEY}
              selectedKey={selectedKey}
              liveKey={liveKey}
              onSelect={props.onSelect}
              onEdit={props.onEditSpecial}
              onDuplicate={props.onDuplicateSpecial}
              onAddSong={() => props.onAddSong(0)}
              onAddText={() => props.onAddText(0)}
              onAddTemplate={(kind) => props.onAddTemplate(0, kind)}
            />
            {service.items.map((item, index) => {
              const key = itemKey(item);
              const empty = (slideCounts.get(item.id) ?? 0) === 0;
              const classes = [
                "item-row",
                key === selectedKey && "is-selected",
                key === liveKey && "is-live",
                dropAt === index && "is-drop-before",
                draggingIndex === index && "is-drag-source",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <li key={item.id} className={classes} data-item-index={index}>
                  <button
                    type="button"
                    className="item-row__main"
                    onClick={() => props.onSelect(key)}
                    onPointerDown={(e) => beginDrag(e, { kind: "item", index, title: item.title || t("(tanpa judul)") })}
                  >
                    <span className="item-row__num" aria-label={t("Butir {n}", { n: index + 1 })}>
                      {index + 1}
                    </span>
                    <span className={`badge badge--${item.kind}`}>{t(KIND_LABEL[item.kind])}</span>
                    <span className="item-row__text">
                      <span className="item-row__title">{item.title || t("(tanpa judul)")}</span>
                      {(shownSubtitle(item) || empty) && (
                        <span className={empty ? "item-row__sub warn" : "item-row__sub"}>
                          {[shownSubtitle(item), empty && (item.kind === "bible" ? t("ayat belum tersedia") : item.kind === "media" ? t("file hilang") : t("kosong"))]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </span>
                  </button>
                  <span className="item-row__actions">
                    <AddHereMenu
                      onSong={() => props.onAddSong(index + 1)}
                      onText={() => props.onAddText(index + 1)}
                      onTemplate={(kind) => props.onAddTemplate(index + 1, kind)}
                    />
                    <button type="button" onClick={() => props.onMoveItem(index, -1)} disabled={index === 0} title={t("Naik")}>
                      <Icon name="up" size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onMoveItem(index, 1)}
                      disabled={index === service.items.length - 1}
                      title={t("Turun")}
                    >
                      <Icon name="down" size={13} />
                    </button>
                    <button type="button" onClick={() => props.onEditItem(item)} title={t("Ubah")}>
                      <Icon name="edit" size={13} />
                    </button>
                    <button type="button" onClick={() => props.onDuplicateItem(index)} title={t("Gandakan")}>
                      <Icon name="copy" size={13} />
                    </button>
                    <button type="button" onClick={() => props.onRemoveItem(index)} title={t("Hapus dari ibadah")}>
                      <Icon name="close" size={13} />
                    </button>
                  </span>
                </li>
              );
            })}
            <SpecialRow
              label={t("Penutup")}
              title={firstLine(closingText(service)) || t("Salam penutup")}
              rowKey={CLOSING_KEY}
              dropBefore={dropAt !== null && dropAt === service.items.length}
              selectedKey={selectedKey}
              liveKey={liveKey}
              onSelect={props.onSelect}
              onEdit={props.onEditSpecial}
              onDuplicate={props.onDuplicateSpecial}
            />
          </ol>
          {service.items.length === 0 && (
            <p className="empty">{t("Ibadah ini masih kosong. Tambahkan lagu dari tab Lagu, ayat dari tab Alkitab, atau teks liturgi.")}</p>
          )}
          <div className="row service__add">
            <button type="button" onClick={() => props.onAddText()}>
              {t("+ Teks liturgi")}
            </button>
            <button type="button" onClick={() => props.onAddSong()} title={t("Tambah lagu dari database atau cari di internet")}>
              {t("+ Lagu")}
            </button>
            <button type="button" onClick={() => props.onAddTemplate(service.items.length, "warta")} title={t("Warta jemaat: jadwal ibadah, tabel, persembahan, pengumuman")}>
              {t("+ Warta")}
            </button>
            <button type="button" onClick={() => props.onAddTemplate(service.items.length, "media")} title={t("Foto atau video yang ditayangkan utuh")}>
              {t("+ Foto/video")}
            </button>
          </div>
          <div className="row danger-zone">
            {confirmDelete ? (
              <>
                <span className="warn">{t("Hapus ibadah ini?")}</span>
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setConfirmDelete(false);
                    props.onDelete();
                  }}
                >
                  {t("Ya, hapus")}
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)}>
                  {t("Tidak")}
                </button>
              </>
            ) : (
              <button type="button" className="link" onClick={() => setConfirmDelete(true)}>
                {t("Hapus ibadah ini")}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Baris pertama teks slide tanpa penanda judul "#". */
function firstLine(text: string): string {
  return (text.split("\n").find((l) => l.trim()) ?? "").replace(/^#+\s*/, "").trim();
}

/** Baris sampul/penutup: selalu ada, tidak bisa dipindah atau dihapus. */
function SpecialRow(props: {
  label: string;
  title: string;
  rowKey: string;
  selectedKey: string | null;
  liveKey: string | null;
  onSelect: (key: string) => void;
  onEdit: (key: string) => void;
  onDuplicate: (key: string) => void;
  dropBefore?: boolean;
  /** Tombol + (hanya sampul): tambah butir tepat di bawahnya. */
  onAddSong?: () => void;
  onAddText?: () => void;
  onAddTemplate?: (kind: ItemTemplate) => void;
}) {
  const classes = [
    "item-row item-row--special",
    props.dropBefore && "is-drop-before",
    props.rowKey === props.selectedKey && "is-selected",
    props.rowKey === props.liveKey && "is-live",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <li className={classes}>
      <button type="button" className="item-row__main" onClick={() => props.onSelect(props.rowKey)}>
        <span className="item-row__num item-row__num--special" aria-hidden="true" />
        <span className="badge badge--special">{props.label}</span>
        <span className="item-row__text">
          <span className="item-row__title">{props.title}</span>
        </span>
      </button>
      <span className="item-row__actions">
        {props.onAddSong && props.onAddText && props.onAddTemplate && (
          <AddHereMenu onSong={props.onAddSong} onText={props.onAddText} onTemplate={props.onAddTemplate} />
        )}
        <button type="button" onClick={() => props.onEdit(props.rowKey)} title={t("Ubah")}>
          <Icon name="edit" size={13} />
        </button>
        <button type="button" onClick={() => props.onDuplicate(props.rowKey)} title={t("Gandakan (jadi slide liturgi)")}>
          <Icon name="copy" size={13} />
        </button>
      </span>
    </li>
  );
}

/** Tombol + di butir: pilih tambah lagu atau teks liturgi, yang masuk tepat di bawah butir ini. */
function AddHereMenu({
  onSong,
  onText,
  onTemplate,
}: {
  onSong: () => void;
  onText: () => void;
  onTemplate: (kind: ItemTemplate) => void;
}) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLSpanElement>(null);
  // Terbuka ke atas bila ruang di bawah (sampai tepi daftar yang bergulir) tidak cukup.
  useLayoutEffect(() => {
    if (!open) {
      setUp(false);
      return;
    }
    const menu = menuRef.current;
    const box = ref.current?.closest(".sidebar__body") ?? document.documentElement;
    if (!menu) return;
    const limit = Math.min(box.getBoundingClientRect().bottom, window.innerHeight);
    if (menu.getBoundingClientRect().bottom > limit - 4) setUp(true);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", close, true);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <span className="add-here" ref={ref}>
      <button
        type="button"
        className={open ? "add-here__toggle is-open" : "add-here__toggle"}
        onClick={() => setOpen((o) => !o)}
        title={t("Tambah butir di bawah ini")}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon name="plus" size={13} />
      </button>
      {open && (
        <span className={up ? "add-here__menu add-here__menu--up" : "add-here__menu"} role="menu" ref={menuRef}>
          <span className="add-here__label">{t("Tambah di bawah butir ini")}</span>
          <button type="button" role="menuitem" onClick={pick(onSong)}>
            <Icon name="music" size={14} /> {t("Lagu")}
          </button>
          <button type="button" role="menuitem" onClick={pick(onText)}>
            <Icon name="text" size={14} /> {t("Teks liturgi")}
          </button>
          <span className="add-here__sep" />
          <button type="button" role="menuitem" onClick={pick(() => onTemplate("sermon"))}>
            <Icon name="book" size={14} /> {t("Slide Khotbah")}
          </button>
          <button type="button" role="menuitem" onClick={pick(() => onTemplate("praise"))}>
            <Icon name="music" size={14} /> {t("Slide Puji-pujian")}
          </button>
          <button type="button" role="menuitem" onClick={pick(() => onTemplate("warta"))}>
            <Icon name="list" size={14} /> {t("Warta Jemaat")}
          </button>
          <button type="button" role="menuitem" onClick={pick(() => onTemplate("media"))}>
            <Icon name="image" size={14} /> {t("Foto/video")}
          </button>
        </span>
      )}
    </span>
  );
}

/** Posisi sisip (0..n) menurut tinggi pointer terhadap titik tengah tiap baris butir. */
function insertionIndex(list: HTMLElement, y: number): number {
  const rows = list.querySelectorAll<HTMLElement>("[data-item-index]");
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i].getBoundingClientRect();
    if (y < r.top + r.height / 2) return i;
  }
  return rows.length;
}
