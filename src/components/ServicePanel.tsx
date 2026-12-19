import { useEffect, useState } from "react";
import { CLOSING_KEY, COVER_KEY, formatDate, itemKey, nextSunday } from "../lib/service";
import type { Service, ServiceItem, ServiceSummary } from "../lib/types";

const KIND_LABEL: Record<ServiceItem["kind"], string> = { song: "Lagu", text: "Liturgi", bible: "Alkitab" };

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
  onImportWord: () => void;
  /** Memilih butir ("item:12"), sampul, atau penutup. */
  onSelect: (key: string) => void;
  themeName: string;
  onOpenTheme: () => void;
  onMoveItem: (index: number, delta: number) => void;
  onEditItem: (item: ServiceItem) => void;
  onRemoveItem: (index: number) => void;
  onAddText: () => void;
  /** Permintaan membuka formulir dari menu (n bertambah tiap permintaan). */
  formRequest?: { mode: "new" | "duplicate"; n: number };
}

type FormMode = "new" | "duplicate" | null;

export function ServicePanel(props: Props) {
  const { services, service, selectedKey, liveKey, slideCounts } = props;
  const [form, setForm] = useState<FormMode>(null);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const openForm = (mode: FormMode) => {
    setForm(mode);
    setTitle(mode === "duplicate" && service ? service.title : "Ibadah Minggu");
    setDate(nextSunday());
  };

  useEffect(() => {
    if (props.formRequest && props.formRequest.n > 0) {
      if (props.formRequest.mode === "duplicate" && !service) return;
      openForm(props.formRequest.mode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.formRequest]);

  const submit = () => {
    if (!title.trim()) return;
    if (form === "duplicate") props.onDuplicate(title.trim(), date || null);
    else props.onCreate(title.trim(), date || null);
    setForm(null);
  };

  return (
    <div className="service">
      <div className="row">
        <select
          value={service?.id ?? ""}
          onChange={(e) => e.target.value && props.onOpen(Number(e.target.value))}
          aria-label="Pilih ibadah"
        >
          {!service && <option value="">— Pilih ibadah —</option>}
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.date ? `${s.date} · ` : ""}
              {s.title}
            </option>
          ))}
        </select>
      </div>
      <div className="row">
        <button type="button" onClick={() => openForm("new")}>
          + Baru
        </button>
        <button type="button" className="primary" onClick={props.onImportWord} title="Impor tata ibadah dari file Word">
          Impor Word
        </button>
        {service && (
          <button type="button" onClick={() => openForm("duplicate")} title="Salin untuk minggu berikutnya">
            Salin
          </button>
        )}
      </div>

      {form && (
        <div className="import-form">
          <label className="field">
            Nama ibadah
            <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </label>
          <label className="field">
            Tanggal
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="row">
            <button type="button" className="primary" onClick={submit} disabled={!title.trim()}>
              {form === "duplicate" ? "Salin" : "Buat"}
            </button>
            <button type="button" onClick={() => setForm(null)}>
              Batal
            </button>
          </div>
        </div>
      )}

      {!service ? (
        <p className="empty">Belum ada ibadah yang dibuka. Buat baru atau impor tata ibadah dari file Word.</p>
      ) : (
        <>
          <p className="muted service__date">{formatDate(service.date)}</p>
          <button type="button" className="theme-button" onClick={props.onOpenTheme} title="Pilih tema tampilan">
            Tema: <strong>{props.themeName}</strong>
            <span className="muted"> · ubah tema, sampul, penutup</span>
          </button>
          <ol className="item-list">
            <SpecialRow
              label="Sampul"
              title="Judul ibadah"
              rowKey={COVER_KEY}
              selectedKey={selectedKey}
              liveKey={liveKey}
              onSelect={props.onSelect}
            />
            {service.items.map((item, index) => {
              const key = itemKey(item);
              const empty = (slideCounts.get(item.id) ?? 0) === 0;
              const classes = ["item-row", key === selectedKey && "is-selected", key === liveKey && "is-live"]
                .filter(Boolean)
                .join(" ");
              return (
                <li key={item.id} className={classes}>
                  <button type="button" className="item-row__main" onClick={() => props.onSelect(key)}>
                    <span className={`badge badge--${item.kind}`}>{KIND_LABEL[item.kind]}</span>
                    <span className="item-row__text">
                      <span className="item-row__title">{item.title || "(tanpa judul)"}</span>
                      {(item.subtitle || empty) && (
                        <span className={empty ? "item-row__sub warn" : "item-row__sub"}>
                          {[item.subtitle, empty && (item.kind === "bible" ? "ayat belum tersedia" : "kosong")]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </span>
                  </button>
                  <span className="item-row__actions">
                    <button type="button" onClick={() => props.onMoveItem(index, -1)} disabled={index === 0} title="Naik">
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onMoveItem(index, 1)}
                      disabled={index === service.items.length - 1}
                      title="Turun"
                    >
                      ↓
                    </button>
                    <button type="button" onClick={() => props.onEditItem(item)} title="Ubah">
                      ✎
                    </button>
                    <button type="button" onClick={() => props.onRemoveItem(index)} title="Hapus dari ibadah">
                      ✕
                    </button>
                  </span>
                </li>
              );
            })}
            <SpecialRow
              label="Penutup"
              title="Salam penutup"
              rowKey={CLOSING_KEY}
              selectedKey={selectedKey}
              liveKey={liveKey}
              onSelect={props.onSelect}
            />
          </ol>
          {service.items.length === 0 && (
            <p className="empty">Ibadah ini masih kosong. Tambahkan lagu dari tab Lagu, ayat dari tab Alkitab, atau teks liturgi.</p>
          )}
          <div className="row">
            <button type="button" onClick={props.onAddText}>
              + Teks liturgi
            </button>
          </div>
          <div className="row danger-zone">
            {confirmDelete ? (
              <>
                <span className="warn">Hapus ibadah ini?</span>
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setConfirmDelete(false);
                    props.onDelete();
                  }}
                >
                  Ya, hapus
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)}>
                  Tidak
                </button>
              </>
            ) : (
              <button type="button" className="link" onClick={() => setConfirmDelete(true)}>
                Hapus ibadah ini
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Baris sampul/penutup: selalu ada, tidak bisa dipindah atau dihapus. */
function SpecialRow(props: {
  label: string;
  title: string;
  rowKey: string;
  selectedKey: string | null;
  liveKey: string | null;
  onSelect: (key: string) => void;
}) {
  const classes = [
    "item-row item-row--special",
    props.rowKey === props.selectedKey && "is-selected",
    props.rowKey === props.liveKey && "is-live",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <li className={classes}>
      <button type="button" className="item-row__main" onClick={() => props.onSelect(props.rowKey)}>
        <span className="badge badge--special">{props.label}</span>
        <span className="item-row__text">
          <span className="item-row__title">{props.title}</span>
        </span>
      </button>
    </li>
  );
}
