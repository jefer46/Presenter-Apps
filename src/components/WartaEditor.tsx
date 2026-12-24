import { createContext, useContext, useEffect, useMemo, useRef, useState, type ClipboardEvent, type ReactNode } from "react";
import type { Media, ServiceItem, ServiceItemInput } from "../lib/types";
import { pickAndImportMedia } from "../lib/mediaImport";
import { mediaUrl } from "../lib/media";
import type { NewItemTemplate } from "./ServiceItemEditor";
import { SlideRenderer } from "./SlideRenderer";
import { Icon } from "./Icon";
import { t } from "../lib/i18n";
import { ask } from "../lib/dialog";
import {
  keywordLogo,
  addDays,
  servicePage,
  COLUMN_TYPES,
  WARTA_THEMES,
  blankRow,
  copyForNextWeek,
  customTable,
  emptyFields,
  enterMoney,
  familyNames,
  kolomTable,
  knownServiceNames,
  lastWarta,
  longDate,
  moneyOf,
  newService,
  newWarta,
  nextSunday,
  offeringTable,
  parsePastedGrid,
  parseWarta,
  rememberWarta,
  serializeWarta,
  serviceOfferingTable,
  spokenTime,
  timeText,
  wartaId,
  wartaPlan,
  type WartaCell,
  type WartaColumn,
  type WartaDoc,
  type WartaSection,
  type WartaService,
  type WartaStart,
  type WartaTable,
  type WartaTheme,
} from "../lib/warta";

interface Props {
  item: ServiceItem | NewItemTemplate;
  churchName: string;
  /** Tanggal ibadah "YYYY-MM-DD", untuk tanggal warta bawaan. */
  serviceDate: string | null;
  onSave: (input: ServiceItemInput) => void;
  onClose: () => void;
  /** Gambar logo yang baru diunggah masuk pustaka Media. */
  onMediaAdded?: (m: Media) => void;
}

const MediaAddedContext = createContext<(m: Media) => void>(() => undefined);

/** Logo khusus (ibadah BIPRA/komisi atau sampul): unggah, ganti, hapus. Kosong = logo gereja / lambang bawaan. */
function LogoField({
  value,
  onChange,
  hint,
  auto,
}: {
  value: string | null | undefined;
  onChange: (path: string | null) => void;
  hint: string;
  /** Logo otomatis dari Pengaturan → Logo Warta (kata kunci di nama ibadah). */
  auto?: { keyword: string; path: string } | null;
}) {
  const onMediaAdded = useContext(MediaAddedContext);
  const [error, setError] = useState<string | null>(null);
  const upload = async () => {
    setError(null);
    try {
      const added = await pickAndImportMedia("image");
      if (!added) return;
      onMediaAdded(added);
      onChange(added.path);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <div className="warta-logo">
      <span className="warta-logo__box">
        {value || auto ? <img src={mediaUrl(value || auto!.path)} alt="" /> : <Icon name="image" size={18} />}
      </span>
      <button type="button" className="warta-small" onClick={() => void upload()}>
        {value || auto ? t("Ganti logo") : t("Unggah logo")}
      </button>
      {value && (
        <button type="button" className="warta-small" onClick={() => onChange(null)}>
          {auto ? t("Kembali ke logo {k}", { k: auto.keyword }) : t("Hapus logo")}
        </button>
      )}
      <span className="warta-hint warta-hint--muted">
        {value ? null : auto ? t("otomatis: logo {k} (Pengaturan → Logo Warta)", { k: auto.keyword }) : hint}
      </span>
      {error && <span className="warta-hint is-warn">{error}</span>}
    </div>
  );
}

const ZONES = ["WITA", "WIB", "WIT"];

function isoDate(d: string | null): string | null {
  const m = d ? /^(\d{4}-\d{2}-\d{2})/.exec(d) : null;
  return m ? m[1] : null;
}

function digits(v: string): string {
  return /^\d+$/.test(v) ? Number(v).toLocaleString("id-ID").replace(/,/g, ".") : v;
}

// ---------------- Awal: Warta Jemaat Baru ----------------

function StartScreen({
  churchName,
  serviceDate,
  onCreate,
  onClose,
}: {
  churchName: string;
  serviceDate: string | null;
  onCreate: (doc: WartaDoc) => void;
  onClose: () => void;
}) {
  const last = useMemo(() => lastWarta(), []);
  const [start, setStart] = useState<WartaStart | "copy">("full");
  const [date, setDate] = useState(isoDate(serviceDate) ?? nextSunday());
  const lastColumns = last?.sections.find((s) => s.kind === "table")?.table.rows.length;
  const [columns, setColumns] = useState(lastColumns ?? 18);
  const [church, setChurch] = useState(churchName);
  const [theme, setTheme] = useState<WartaTheme>(last?.theme ?? "hijau");
  const options: { id: WartaStart | "copy"; icon: string; title: string; desc: string; disabled?: boolean }[] = [
    { id: "full", icon: "grid", title: t("Warta Mingguan Lengkap"), desc: t("Sampul, ibadah & kegiatan, ibadah kolom, persembahan, pengumuman") },
    {
      id: "copy",
      icon: "copy",
      title: t("Salin Warta Terakhir"),
      desc: last ? t("Susunan sama, tanggal +7 hari, angka persembahan dikosongkan") : t("Belum ada warta yang disimpan"),
      disabled: !last,
    },
    { id: "services", icon: "clock", title: t("Jadwal Ibadah Saja"), desc: t("Ibadah & kegiatan dan ibadah kolom") },
    { id: "offering", icon: "list", title: t("Laporan Persembahan"), desc: t("Persembahan kolom dan persembahan ibadah, dengan total") },
    { id: "announce", icon: "message", title: t("Pengumuman"), desc: t("Judul dan poin-poin") },
    { id: "empty", icon: "square", title: t("Kosong"), desc: t("Susun sendiri bagian demi bagian") },
  ];
  const create = () => {
    if (start === "copy" && last) onCreate({ ...copyForNextWeek(last, date), theme });
    else if (start !== "copy") onCreate(newWarta(start, { date, columns, church, theme }));
  };
  return (
    <div className="warta-ed warta-ed--start">
      <header className="warta-ed__head">
        <h2>{t("Warta Jemaat Baru")}</h2>
        <button type="button" onClick={onClose}>
          {t("Tutup")}
        </button>
      </header>
      <div className="warta-start">
        <div className="warta-start__label">{t("1 · Mulai dari")}</div>
        <div className="warta-start__grid">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              className={start === o.id ? "warta-start__card is-on" : "warta-start__card"}
              disabled={o.disabled}
              onClick={() => setStart(o.id)}
            >
              <Icon name={o.icon as never} size={18} />
              <b>{o.title}</b>
              <span>{o.desc}</span>
            </button>
          ))}
        </div>
        <div className="warta-start__label">{t("2 · Desain")}</div>
        <ThemeChooser value={theme} onChange={setTheme} doc={{ v: 1, theme, date, rowsPerSlide: 0, sections: [] }} />
        <div className="warta-start__label">{t("3 · Data awal")}</div>
        <div className="warta-start__fields">
          <label className="field">
            {t("Tanggal warta")}
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <small className="warta-hint">{longDate(date)}</small>
          </label>
          {start !== "copy" && (
            <label className="field">
              {t("Jumlah kolom / rayon")}
              <input type="number" min={1} max={99} value={columns} onChange={(e) => setColumns(Number(e.target.value))} />
            </label>
          )}
          {start !== "copy" && (
            <label className="field">
              {t("Nama jemaat (sampul)")}
              <input value={church} onChange={(e) => setChurch(e.target.value)} placeholder={t("mis. Jemaat …")} />
            </label>
          )}
        </div>
      </div>
      <footer className="warta-ed__foot">
        <span className="spacer" />
        <button type="button" onClick={onClose}>
          {t("Batal")}
        </button>
        <button type="button" className="primary" onClick={create} disabled={!date}>
          {t("Buat Warta")}
        </button>
      </footer>
    </div>
  );
}

/** Slide contoh untuk gambar desain: ibadah pertama warta ini, atau contoh bawaan. */
function samplePage(theme: WartaTheme, doc?: WartaDoc | null): string {
  const first = doc?.sections.flatMap((s) => (s.kind === "services" ? s.services : [])).find((v) => v.name.trim() && v.date);
  const base: WartaService = first ?? {
    ...newService("IBADAH WKI", addDays(doc?.date || nextSunday(), 2)),
    time: "14.00",
    placeMode: "rows",
    rows: [
      { label: "Rayon 1", value: "Rumah Keluarga A" },
      { label: "Rayon 2", value: "Rumah Keluarga B" },
    ],
  };
  return JSON.stringify(servicePage(base, theme));
}

/** Gambar desain warta (slide contoh) untuk dipilih. */
function ThemeChooser({ value, onChange, doc }: { value: WartaTheme; onChange: (t: WartaTheme) => void; doc?: WartaDoc | null }) {
  return (
    <div className="warta-themes">
      {WARTA_THEMES.map((th) => (
        <button
          key={th.id}
          type="button"
          className={value === th.id ? "warta-themes__opt is-on" : "warta-themes__opt"}
          onClick={() => onChange(th.id)}
          aria-pressed={value === th.id}
        >
          <SlideRenderer layout="warta" text={samplePage(th.id, doc)} />
          <span className="warta-themes__name">
            <b>{t(th.name)}</b>
            <small>{t(th.hint)}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Tombol "Desain" di kaki editor: gambar desain terpilih; klik membuka semua pilihan. */
function ThemeButton({ doc, onChange }: { doc: WartaDoc; onChange: (t: WartaTheme) => void }) {
  const [open, setOpen] = useState(false);
  const current = WARTA_THEMES.find((th) => th.id === doc.theme) ?? WARTA_THEMES[0];
  return (
    <span className="warta-theme-btn">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="warta-theme-btn__thumb">
          <SlideRenderer layout="warta" text={samplePage(doc.theme, doc)} />
        </span>
        {t(current.name)} <Icon name="chevronDown" size={12} />
      </button>
      {open && (
        <div className="warta-theme-pop">
          <div className="warta-theme-pop__head">
            <b>{t("Pilih desain warta")}</b>
            <button type="button" onClick={() => setOpen(false)}>
              {t("Tutup")}
            </button>
          </div>
          <ThemeChooser
            value={doc.theme}
            doc={doc}
            onChange={(th) => {
              onChange(th);
              setOpen(false);
            }}
          />
        </div>
      )}
    </span>
  );
}

// ---------------- Ibadah & kegiatan ----------------

function ServiceCard({
  s,
  open,
  onOpen,
  onChange,
  onRemove,
  onMove,
  first,
  last,
}: {
  s: WartaService;
  open: boolean;
  onOpen: () => void;
  onChange: (s: WartaService) => void;
  onRemove: () => void;
  onMove: (d: -1 | 1) => void;
  first: boolean;
  last: boolean;
}) {
  const set = <K extends keyof WartaService>(k: K, v: WartaService[K]) => onChange({ ...s, [k]: v });
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open && !s.name) nameRef.current?.focus();
    // Hanya saat kartu dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const summary = [s.date ? longDate(s.date) : null, timeText(s) || null, s.placeMode === "single" ? s.place : s.rows.length ? t("{n} baris tempat", { n: s.rows.length }) : null]
    .filter(Boolean)
    .join(" · ");
  const missing = !s.date || !s.time.trim() || (s.placeMode === "single" ? !s.place.trim() : s.rows.some((r) => !r.value.trim()) || !s.rows.length);
  return (
    <div className={open ? "warta-card is-open" : "warta-card"}>
      <div className="warta-card__head">
        {open ? (
          <input
            ref={nameRef}
            className="warta-card__name"
            value={s.name}
            onChange={(e) => set("name", e.target.value.toUpperCase())}
            placeholder={t("Ketik nama ibadah, mis. IBADAH KPDP")}
            aria-label={t("Nama ibadah")}
          />
        ) : (
          <button type="button" className="warta-card__title" onClick={onOpen}>
            <b>{s.name || t("(nama ibadah belum diisi)")}</b>
            <span className={missing ? "warta-card__sum is-warn" : "warta-card__sum"}>
              {missing ? `⚠ ${summary || t("belum diisi")}` : summary}
            </span>
          </button>
        )}
        <span className="warta-card__tools">
          <button type="button" className="warta-ib" disabled={first} onClick={() => onMove(-1)} title={t("Naikkan")}>
            <Icon name="up" size={13} />
          </button>
          <button type="button" className="warta-ib" disabled={last} onClick={() => onMove(1)} title={t("Turunkan")}>
            <Icon name="down" size={13} />
          </button>
          <button type="button" className="warta-ib" onClick={onRemove} title={t("Hapus ibadah ini")}>
            <Icon name="trash" size={13} />
          </button>
        </span>
      </div>
      {open && (
        <div className="warta-card__body">
          <span>{t("Tanggal")}</span>
          <div className="warta-inl">
            <input type="date" value={s.date} onChange={(e) => set("date", e.target.value)} className={s.date ? "" : "is-empty"} />
            {s.date && (
              <span className="warta-hint">
                {t("tampil:")} <b>{longDate(s.date)}</b> {t("(hari otomatis)")}
              </span>
            )}
          </div>
          <span>{t("Jam")}</span>
          <div className="warta-inl">
            <input
              value={s.time}
              onChange={(e) => set("time", e.target.value)}
              placeholder="14.00"
              className={s.time.trim() ? "warta-in--time" : "warta-in--time is-empty"}
            />
            <select value={s.zone} onChange={(e) => set("zone", e.target.value)}>
              {ZONES.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
            <label className="warta-check">
              <input type="checkbox" checked={s.spoken} onChange={(e) => set("spoken", e.target.checked)} />
              {t("tulis")} "({spokenTime(s.time) ?? t("2 Siang")})"
            </label>
          </div>
          <span>{t("Keterangan")}</span>
          <input value={s.note} onChange={(e) => set("note", e.target.value)} placeholder={t("opsional, mis. Selesai ibadah di gereja")} />
          <span>{t("Tempat")}</span>
          <div className="warta-seg">
            <button type="button" className={s.placeMode === "single" ? "is-on" : ""} onClick={() => set("placeMode", "single")}>
              {t("Satu tempat")}
            </button>
            <button
              type="button"
              className={s.placeMode === "rows" ? "is-on" : ""}
              onClick={() => onChange({ ...s, placeMode: "rows", rows: s.rows.length ? s.rows : [{ label: "Rayon 1", value: "" }] })}
            >
              {t("Per rayon / kelompok")}
            </button>
          </div>
          <span />
          {s.placeMode === "single" ? (
            <input value={s.place} onChange={(e) => set("place", e.target.value)} placeholder={t("mis. Gedung Gereja / Kel. …")} className={s.place.trim() ? "" : "is-empty"} />
          ) : (
            <div className="warta-rows">
              {s.rows.map((r, i) => (
                <div key={i} className="warta-inl">
                  <input
                    className="warta-in--label"
                    value={r.label}
                    onChange={(e) => set("rows", s.rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  />
                  :
                  <input
                    className={r.value.trim() ? "warta-in--grow" : "warta-in--grow is-empty"}
                    value={r.value}
                    placeholder={t("belum diisi")}
                    onChange={(e) => set("rows", s.rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                  />
                  <button type="button" className="warta-ib" onClick={() => set("rows", s.rows.filter((_, j) => j !== i))} title={t("Hapus baris")}>
                    <Icon name="close" size={12} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="warta-small"
                onClick={() => set("rows", [...s.rows, { label: `Rayon ${s.rows.length + 1}`, value: "" }])}
              >
                {t("+ Baris")}
              </button>
            </div>
          )}
          <span>{t("Logo")}</span>
          <LogoField
            value={s.logo}
            auto={keywordLogo(s.name)}
            hint={t("belum ada: memakai logo gereja")}
            onChange={(path) => onChange({ ...s, logo: path })}
          />
        </div>
      )}
    </div>
  );
}

function ServicesForm({
  section,
  onChange,
  onFocus,
}: {
  section: Extract<WartaSection, { kind: "services" }>;
  onChange: (s: WartaSection) => void;
  /** Ibadah yang sedang dibuka: pratinjau menuju slidenya. */
  onFocus: (id: string | null) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(section.services[0]?.id ?? null);
  useEffect(() => onFocus(openId), [openId, onFocus]);
  const names = useMemo(() => knownServiceNames(), []);
  const used = new Set(section.services.map((s) => s.name.trim()));
  const suggestions = names.filter((n) => !used.has(n)).slice(0, 12);
  const update = (services: WartaService[]) => onChange({ ...section, services });
  const add = (name = "") => {
    const s = newService(name);
    update([...section.services, s]);
    setOpenId(s.id);
  };
  return (
    <div className="warta-form">
      {section.services.map((s, i) => (
        <ServiceCard
          key={s.id}
          s={s}
          open={openId === s.id}
          onOpen={() => setOpenId(s.id)}
          onChange={(v) => update(section.services.map((x) => (x.id === s.id ? v : x)))}
          onRemove={() => update(section.services.filter((x) => x.id !== s.id))}
          onMove={(d) => {
            const list = [...section.services];
            const j = i + d;
            [list[i], list[j]] = [list[j], list[i]];
            update(list);
          }}
          first={i === 0}
          last={i === section.services.length - 1}
        />
      ))}
      <div className="warta-add-row">
        <button type="button" className="primary" onClick={() => add()}>
          {t("+ Tambah ibadah lainnya")}
        </button>
        {suggestions.length > 0 && (
          <span className="warta-chips">
            <span className="warta-hint warta-hint--muted">{t("Pernah diketik:")}</span>
            {suggestions.map((n) => (
              <button key={n} type="button" className="warta-chip" onClick={() => add(n)}>
                {n}
              </button>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

// ---------------- Tabel ----------------

function FamilyCell({ cell, onChange, onPaste }: { cell: WartaCell; onChange: (c: WartaCell) => void; onPaste: (e: ClipboardEvent<HTMLInputElement>) => void }) {
  const [draft, setDraft] = useState("");
  const names = familyNames(cell);
  const commit = (extra = draft) => {
    const add = extra
      .split(/[,\n]/)
      .map((n) => n.trim())
      .filter(Boolean);
    if (add.length) onChange({ v: [...names, ...add].join("\n") });
    setDraft("");
  };
  return (
    <div className={names.length ? "warta-fam" : "warta-fam is-empty"}>
      {names.map((n, i) => (
        <span key={i} className="warta-chip warta-chip--fam">
          {n}
          <button type="button" onClick={() => onChange({ v: names.filter((_, j) => j !== i).join("\n") })} aria-label={t("Hapus")}>
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        placeholder={names.length ? t("+ Keluarga") : t("Ketik nama keluarga, Enter")}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(",")) commit(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Backspace" && !draft && names.length) {
            onChange({ v: names.slice(0, -1).join("\n") });
          }
        }}
        onBlur={() => commit()}
        onPaste={(e) => {
          if (e.clipboardData.getData("text").includes("\t")) onPaste(e);
        }}
      />
    </div>
  );
}

function MoneyCell({
  cell,
  onChange,
  onPaste,
  pickOpen,
  onPick,
}: {
  cell: WartaCell;
  onChange: (c: WartaCell) => void;
  onPaste: (e: ClipboardEvent<HTMLInputElement>) => void;
  pickOpen: boolean;
  onPick: (open: boolean) => void;
}) {
  const shown = cell.v ? digits(cell.v) : "";
  const [draft, setDraft] = useState<string | null>(null);
  const value = moneyOf(cell);
  return (
    <div className="warta-money">
      <input
        value={draft ?? shown}
        className={cell.v.trim() ? (value == null ? "is-bad" : "") : "is-empty"}
        placeholder="0"
        inputMode="numeric"
        onFocus={() => setDraft(shown)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null) onChange(enterMoney(draft, cell));
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onPick(true);
        }}
        onPaste={onPaste}
        title={t("Ketik 500000+490000 untuk menjumlah 2 kali ibadah. Klik kanan: tanda 2x, 3x…")}
      />
      <button type="button" className={cell.x && cell.x > 1 ? "warta-times is-on" : "warta-times"} onClick={() => onPick(!pickOpen)} title={t("Jumlah dari berapa kali ibadah?")}>
        {cell.x && cell.x > 1 ? `${cell.x}x` : "1x"}
      </button>
      {pickOpen && (
        <div className="warta-pop" onMouseLeave={() => onPick(false)}>
          <div>{t("Jumlah ini dari berapa kali ibadah?")}</div>
          <div className="warta-seg">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={(cell.x ?? 1) === n ? "is-on" : ""}
                onClick={() => {
                  onChange(n > 1 ? { ...cell, x: n } : { v: cell.v });
                  onPick(false);
                }}
              >
                {n}x
              </button>
            ))}
          </div>
          <small className="warta-hint warta-hint--muted">{t("Atau ketik rinciannya: 500000+490000 → dijumlah dan diberi tanda 2x.")}</small>
        </div>
      )}
    </div>
  );
}

function TableForm({ section, onChange }: { section: Extract<WartaSection, { kind: "table" }>; onChange: (s: WartaSection) => void }) {
  const table = section.table;
  const [showCols, setShowCols] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const setTable = (patch: Partial<WartaTable>) => onChange({ ...section, table: { ...table, ...patch } });
  const setCell = (ri: number, ci: number, c: WartaCell) =>
    setTable({ rows: table.rows.map((r, i) => (i === ri ? r.map((x, j) => (j === ci ? c : x)) : r)) });
  const setColumns = (columns: WartaColumn[]) =>
    setTable({
      columns,
      rows: table.rows.map((r) => columns.map((_, i) => r[i] ?? { v: "" })),
    });
  const paste = (ri: number, ci: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!text.includes("\t") && !text.includes("\n")) return;
    e.preventDefault();
    const grid = parsePastedGrid(text);
    const rows = table.rows.map((r) => [...r]);
    grid.forEach((line, dr) => {
      const r = ri + dr;
      while (rows.length <= r) rows.push(blankRow(table.columns, rows.length));
      line.forEach((v, dc) => {
        const c = ci + dc;
        const col = table.columns[c];
        if (!col) return;
        rows[r][c] = col.type === "money" ? enterMoney(v) : col.type === "families" ? { v: v.split(/\s*[/&,]\s*/).filter(Boolean).join("\n") } : { v };
      });
    });
    setTable({ rows });
  };
  const hasMoney = table.columns.some((c) => c.type === "money");
  const hasFamilies = table.columns.some((c) => c.type === "families");
  const sums = table.columns.map((c, i) => (c.type === "money" ? table.rows.reduce((a, r) => a + (moneyOf(r[i]) ?? 0), 0) : null));
  return (
    <div className="warta-form">
      <div className="warta-inl">
        <label className="field warta-in--grow">
          {t("Judul tabel")}
          <input value={table.title} onChange={(e) => setTable({ title: e.target.value.toUpperCase() })} />
        </label>
        <label className="field">
          {t("Nama di daftar")}
          <input value={section.label} onChange={(e) => onChange({ ...section, label: e.target.value })} />
        </label>
      </div>
      <div className="warta-inl">
        <button type="button" className="warta-small" onClick={() => setShowCols((v) => !v)}>
          <Icon name="sliders" size={13} /> {showCols ? t("Selesai atur kolom") : t("Atur kolom")}
        </button>
        {hasMoney && (
          <button
            type="button"
            className="warta-small"
            onClick={() => setTable({ rows: table.rows.map((r) => r.map((c, i) => (table.columns[i]?.type === "money" ? { v: "" } : c))) })}
          >
            {t("Kosongkan angka")}
          </button>
        )}
        <span className="warta-hint warta-hint--muted">{t("Bisa tempel langsung dari Excel (Ctrl+V).")}</span>
      </div>
      {showCols && (
        <div className="warta-cols">
          {table.columns.map((c, i) => (
            <div key={i} className="warta-inl">
              <input value={c.title} onChange={(e) => setColumns(table.columns.map((x, j) => (j === i ? { ...x, title: e.target.value.toUpperCase() } : x)))} />
              <select value={c.type} onChange={(e) => setColumns(table.columns.map((x, j) => (j === i ? { ...x, type: e.target.value as WartaColumn["type"] } : x)))}>
                {COLUMN_TYPES.map((ty) => (
                  <option key={ty.id} value={ty.id}>
                    {t(ty.name)}
                  </option>
                ))}
              </select>
              <button type="button" className="warta-ib" disabled={table.columns.length <= 1} onClick={() => setColumns(table.columns.filter((_, j) => j !== i))} title={t("Hapus kolom")}>
                <Icon name="close" size={12} />
              </button>
            </div>
          ))}
          <button type="button" className="warta-small" onClick={() => setColumns([...table.columns, { title: "KOLOM BARU", type: "text" }])}>
            {t("+ Kolom")}
          </button>
        </div>
      )}
      <div className="warta-grid-wrap">
        <table className="warta-grid">
          <thead>
            <tr>
              {table.columns.map((c, i) => (
                <th key={i}>{c.title}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, ri) => (
              <tr key={ri}>
                {table.columns.map((c, ci) => {
                  const cell = r[ci] ?? { v: "" };
                  const key = `${ri}:${ci}`;
                  return (
                    <td key={ci} className={`warta-grid__${c.type}`}>
                      {c.type === "money" ? (
                        <MoneyCell cell={cell} onChange={(v) => setCell(ri, ci, v)} onPaste={paste(ri, ci)} pickOpen={pick === key} onPick={(o) => setPick(o ? key : null)} />
                      ) : c.type === "families" ? (
                        <FamilyCell cell={cell} onChange={(v) => setCell(ri, ci, v)} onPaste={paste(ri, ci)} />
                      ) : (
                        <input value={cell.v} onChange={(e) => setCell(ri, ci, { v: e.target.value })} onPaste={paste(ri, ci)} />
                      )}
                    </td>
                  );
                })}
                <td className="warta-grid__tools">
                  <button type="button" className="warta-ib" onClick={() => setTable({ rows: table.rows.filter((_, i) => i !== ri) })} title={t("Hapus baris")}>
                    <Icon name="close" size={12} />
                  </button>
                </td>
              </tr>
            ))}
            {table.total && hasMoney && (
              <tr className="warta-grid__total">
                {sums.map((n, i) => (
                  <td key={i}>{i === 0 ? "Σ" : n == null ? "" : `Rp ${digits(String(n))}`}</td>
                ))}
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="warta-inl">
        <button type="button" className="warta-small" onClick={() => setTable({ rows: [...table.rows, blankRow(table.columns, table.rows.length)] })}>
          {t("+ Baris")}
        </button>
        {hasMoney && (
          <label className="warta-check">
            <input type="checkbox" checked={table.total} onChange={(e) => setTable({ total: e.target.checked })} />
            {t("Baris total")}
          </label>
        )}
        {hasMoney && (
          <label className="warta-check">
            <input type="checkbox" checked={table.footnote} onChange={(e) => setTable({ footnote: e.target.checked })} />
            {t("Catatan kaki “(2x) = gabungan 2 kali ibadah”")}
          </label>
        )}
      </div>
      {hasFamilies && (
        <div className="warta-inl">
          <span className="warta-hint warta-hint--muted">{t("Lebih dari 1 keluarga di satu kolom, tampilkan:")}</span>
          <div className="warta-seg">
            {(
              [
                ["stack", t("Bersusun ke bawah")],
                ["slash", t("Satu baris, dipisah “/”")],
                ["amp", t("Dipisah “&”")],
              ] as const
            ).map(([id, name]) => (
              <button key={id} type="button" className={table.join === id ? "is-on" : ""} onClick={() => setTable({ join: id })}>
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Bagian lain ----------------

function CoverForm({ section, doc, onChange, onDate }: { section: Extract<WartaSection, { kind: "cover" }>; doc: WartaDoc; onChange: (s: WartaSection) => void; onDate: (d: string) => void }) {
  return (
    <div className="warta-form warta-form--fields">
      <label className="field">
        {t("Judul sampul")}
        <input value={section.title} onChange={(e) => onChange({ ...section, title: e.target.value })} />
      </label>
      <label className="field">
        {t("Nama jemaat")}
        <input value={section.church} onChange={(e) => onChange({ ...section, church: e.target.value })} />
      </label>
      <div className="field">
        {t("Logo sampul")}
        <LogoField value={section.logo} hint={t("belum ada: memakai logo gereja")} onChange={(logo) => onChange({ ...section, logo })} />
      </div>
      <label className="field">
        {t("Tanggal warta")}
        <input type="date" value={doc.date} onChange={(e) => onDate(e.target.value)} />
        <small className="warta-hint">{longDate(doc.date)}</small>
      </label>
    </div>
  );
}

function AnnounceForm({ section, onChange }: { section: Extract<WartaSection, { kind: "announce" }>; onChange: (s: WartaSection) => void }) {
  return (
    <div className="warta-form warta-form--fields">
      <label className="field">
        {t("Judul")}
        <input value={section.title} onChange={(e) => onChange({ ...section, title: e.target.value.toUpperCase() })} />
      </label>
      <label className="field">
        {t("Nama di daftar")}
        <input value={section.label} onChange={(e) => onChange({ ...section, label: e.target.value })} />
      </label>
      <label className="field warta-field--full">
        {t("Poin-poin (satu baris = satu poin; 6 poin per slide)")}
        <textarea rows={10} value={section.text} onChange={(e) => onChange({ ...section, text: e.target.value })} />
      </label>
    </div>
  );
}

const ADD_SECTIONS: { id: string; icon: string; name: string; make: (doc: WartaDoc) => WartaSection }[] = [
  { id: "services", icon: "clock", name: "Ibadah & kegiatan", make: () => ({ id: wartaId(), kind: "services", show: true, label: "Ibadah & Kegiatan", services: [newService()] }) },
  { id: "kolom", icon: "list", name: "Tabel ibadah kolom", make: (d) => ({ id: wartaId(), kind: "table", show: true, label: "Ibadah Kolom", table: kolomTable(columnCount(d)) }) },
  { id: "pk", icon: "list", name: "Tabel persembahan kolom", make: (d) => ({ id: wartaId(), kind: "table", show: true, label: "Persembahan Kolom", table: offeringTable(columnCount(d)) }) },
  { id: "pi", icon: "list", name: "Tabel persembahan ibadah", make: () => ({ id: wartaId(), kind: "table", show: true, label: "Persembahan Ibadah", table: serviceOfferingTable() }) },
  { id: "custom", icon: "grid", name: "Tabel buatan sendiri", make: () => ({ id: wartaId(), kind: "table", show: true, label: "Tabel", table: customTable() }) },
  { id: "announce", icon: "message", name: "Pengumuman", make: () => ({ id: wartaId(), kind: "announce", show: true, label: "Pengumuman", title: "PENGUMUMAN", text: "" }) },
  { id: "cover", icon: "image", name: "Sampul", make: () => ({ id: wartaId(), kind: "cover", show: true, label: "Sampul", title: "WARTA JEMAAT", church: "" }) },
];

function columnCount(doc: WartaDoc): number {
  return doc.sections.find((s) => s.kind === "table")?.table.rows.length ?? 18;
}

// ---------------- Editor ----------------

export function WartaEditor(props: Props) {
  return (
    <MediaAddedContext.Provider value={props.onMediaAdded ?? (() => undefined)}>
      <WartaEditorInner {...props} />
    </MediaAddedContext.Provider>
  );
}

function WartaEditorInner({ item, churchName, serviceDate, onSave, onClose }: Props) {
  const existing = "id" in item ? item : null;
  const initial = useMemo(() => parseWarta(item.body ?? ""), [item]);
  const [doc, setDoc] = useState<WartaDoc | null>(initial);
  const [selected, setSelected] = useState<string | null>(initial?.sections[1]?.id ?? initial?.sections[0]?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const [adding, setAdding] = useState(false);
  const [warnOpen, setWarnOpen] = useState(false);
  const plan = useMemo(() => (doc ? wartaPlan(doc) : []), [doc]);
  const empties = useMemo(() => (doc ? emptyFields(doc) : []), [doc]);

  const close = async () => {
    if (dirty && !(await ask(t("Tutup tanpa menyimpan perubahan warta?"), { title: t("Warta Jemaat"), kind: "warning" }))) return;
    onClose();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Ibadah yang sedang diisi: slidenya ditandai dan digulir ke atas pratinjau.
  // Hook harus di atas `if (!doc) return` (layar Warta Baru), jumlah hook tiap render harus sama.
  const [focusService, setFocusService] = useState<string | null>(null);
  const prevRef = useRef<HTMLElement>(null);
  const focusShown = plan.some((p) => p.sectionId === selected && p.serviceId && p.serviceId === focusService);
  useEffect(() => {
    if (!focusShown) return;
    const el = prevRef.current?.querySelector<HTMLElement>(".warta-ed__thumb.is-focus");
    const box = prevRef.current;
    if (el && box) box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 34, behavior: "smooth" });
  }, [focusService, focusShown, selected]);

  if (!doc) {
    return (
      <div className="modal-backdrop">
        <StartScreen
          churchName={churchName}
          serviceDate={serviceDate}
          onClose={onClose}
          onCreate={(d) => {
            setDoc(d);
            setDirty(true);
            setSelected(d.sections.find((s) => s.kind !== "cover")?.id ?? d.sections[0]?.id ?? null);
          }}
        />
      </div>
    );
  }

  const change = (next: WartaDoc) => {
    setDoc(next);
    setDirty(true);
  };
  const setSection = (s: WartaSection) => change({ ...doc, sections: doc.sections.map((x) => (x.id === s.id ? s : x)) });
  const section = doc.sections.find((s) => s.id === selected) ?? null;
  const sectionSlides = plan.filter((p) => p.sectionId === selected);
  const moveSection = (i: number, d: -1 | 1) => {
    const list = [...doc.sections];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    change({ ...doc, sections: list });
  };
  const save = () => {
    rememberWarta(doc);
    onSave({
      id: existing?.id ?? null,
      kind: "warta",
      title: existing?.title || t("Warta Jemaat"),
      subtitle: longDate(doc.date),
      body: serializeWarta(doc),
      songId: null,
      sequence: null,
      backgroundId: null,
      style: null,
    });
  };

  let form: ReactNode = <p className="warta-hint warta-hint--muted">{t("Pilih bagian di sebelah kiri, atau tambah bagian baru.")}</p>;
  if (section?.kind === "services") form = <ServicesForm key={section.id} section={section} onChange={setSection} onFocus={setFocusService} />;
  else if (section?.kind === "table") form = <TableForm key={section.id} section={section} onChange={setSection} />;
  else if (section?.kind === "cover") form = <CoverForm section={section} doc={doc} onChange={setSection} onDate={(date) => change({ ...doc, date })} />;
  else if (section?.kind === "announce") form = <AnnounceForm section={section} onChange={setSection} />;

  return (
    <div className="modal-backdrop">
      <div className="warta-ed" role="dialog" aria-modal="true" aria-label={t("Warta Jemaat")}>
        <header className="warta-ed__head">
          <h2>
            {t("Warta Jemaat")} — {longDate(doc.date)}
          </h2>
          <button type="button" onClick={() => void close()}>
            {t("Tutup")}
          </button>
        </header>
        <div className="warta-ed__body">
          <nav className="warta-secs">
            {doc.sections.map((s, i) => {
              const n = plan.filter((p) => p.sectionId === s.id).length;
              return (
                <div key={s.id} className={s.id === selected ? "warta-sec is-sel" : "warta-sec"}>
                  <input
                    type="checkbox"
                    checked={s.show}
                    onChange={(e) => setSection({ ...s, show: e.target.checked })}
                    title={t("Tampilkan bagian ini")}
                  />
                  <button type="button" className="warta-sec__name" onClick={() => setSelected(s.id)}>
                    {s.label}
                  </button>
                  <span className="warta-sec__n">{s.show ? n : "–"}</span>
                  <span className="warta-sec__tools">
                    <button type="button" className="warta-ib" disabled={i === 0} onClick={() => moveSection(i, -1)} title={t("Naikkan")}>
                      <Icon name="up" size={12} />
                    </button>
                    <button type="button" className="warta-ib" disabled={i === doc.sections.length - 1} onClick={() => moveSection(i, 1)} title={t("Turunkan")}>
                      <Icon name="down" size={12} />
                    </button>
                    <button
                      type="button"
                      className="warta-ib"
                      onClick={async () => {
                        if (!(await ask(t("Hapus bagian “{name}” dari warta?", { name: s.label }), { title: t("Warta Jemaat"), kind: "warning" }))) return;
                        change({ ...doc, sections: doc.sections.filter((x) => x.id !== s.id) });
                        if (selected === s.id) setSelected(null);
                      }}
                      title={t("Hapus bagian")}
                    >
                      <Icon name="trash" size={12} />
                    </button>
                  </span>
                </div>
              );
            })}
            <div className="warta-secs__add">
              <button type="button" onClick={() => setAdding((v) => !v)}>
                {t("+ Bagian")}
              </button>
              {adding && (
                <div className="warta-menu" onMouseLeave={() => setAdding(false)}>
                  {ADD_SECTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        const s = a.make(doc);
                        change({ ...doc, sections: [...doc.sections, s] });
                        setSelected(s.id);
                        setAdding(false);
                      }}
                    >
                      <Icon name={a.icon as never} size={14} /> {t(a.name)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {empties.length > 0 && (
              <button type="button" className="warta-warn" onClick={() => setWarnOpen((v) => !v)}>
                <b>⚠ {t("{n} isian kosong", { n: empties.length })}</b>
                {(warnOpen ? empties : empties.slice(0, 4)).map((e, i) => (
                  <span key={i}>· {e}</span>
                ))}
                {!warnOpen && empties.length > 4 && <u>{t("lihat semua")}</u>}
              </button>
            )}
          </nav>
          <section className="warta-ed__form">{form}</section>
          <aside className="warta-ed__prev" ref={prevRef}>
            <div className="warta-ed__prev-head">
              <span>{t("Pratinjau")}</span>
              <span>{t("bagian ini: {n} slide · total {m}", { n: sectionSlides.length, m: plan.length })}</span>
            </div>
            {sectionSlides.length === 0 && <p className="warta-hint warta-hint--muted">{t("Bagian ini belum punya slide (disembunyikan atau masih kosong).")}</p>}
            {sectionSlides.map((p, i) => (
              <div key={i} className={focusShown && p.serviceId === focusService ? "warta-ed__thumb is-focus" : "warta-ed__thumb"}>
                <SlideRenderer layout="warta" text={JSON.stringify(p.page)} />
                <span>{p.label}</span>
              </div>
            ))}
          </aside>
        </div>
        <footer className="warta-ed__foot">
          <span className="warta-hint warta-hint--muted">{t("Desain:")}</span>
          <ThemeButton doc={doc} onChange={(theme) => change({ ...doc, theme })} />
          <label className="warta-check">
            {t("Baris tabel per slide:")}
            <select value={doc.rowsPerSlide} onChange={(e) => change({ ...doc, rowsPerSlide: Number(e.target.value) })}>
              <option value={0}>{t("Otomatis")}</option>
              {[4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <span className="spacer" />
          <button type="button" onClick={() => void close()}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" onClick={save}>
            {t("Simpan")}
          </button>
        </footer>
      </div>
    </div>
  );
}
