import { useState } from "react";
import {
  MAX_SAVED_DESIGNS,
  ROLES,
  SLIDE_TEMPLATES,
  SONG_DESIGNS,
  SONG_SLOT_LABEL,
  TEMPLATE_SAMPLES,
  cleanDesign,
  groupForLayout,
  removeSaved,
  roleTextColor,
  songDesignById,
  upsertSaved,
  type SavedDesign,
  type SongSlot,
} from "../lib/slideDesign";
import { api } from "../lib/api";
import { open as openDialog, saveFile } from "../lib/dialog";
import { matchesWords, toggleFavorite } from "../lib/filter";
import { saveSetting, useSettings } from "../lib/settings";
import { TEMPLATE_EXTENSION, buildTemplateFile, mergeTemplates, parseTemplateFile } from "../lib/templateFile";
import { SLOT_LABEL, TEMPLATE_GROUPS, templateById, templateSlots, type TemplateGroup } from "../lib/slideTemplates";
import type { DesignRef, SlideDesign, SlideLayout } from "../lib/types";
import { t } from "../lib/i18n";
import { Icon } from "./Icon";
import { SlideRenderer } from "./SlideRenderer";
import { StarButton } from "./ThemePicker";

export type DesignPart = "template" | "roles" | "song";

interface Props {
  value: SlideDesign | null | undefined;
  onChange: (value: SlideDesign | null) => void;
  /** Pilihan dari butir ini, berlaku selama slide tidak punya pilihan sendiri. */
  inherited?: SlideDesign | null;
  /** Bagian yang ditampilkan; bawaan semuanya. */
  parts?: DesignPart[];
  /** Tata letak slide: galeri dibuka pada kelompok template yang cocok. */
  layout?: SlideLayout | null;
  /** Bagian yang langsung terbuka. */
  open?: DesignPart | null;
  /** Diisi di Pengaturan: pilihan ini sendiri sudah menjadi bawaan. */
  isDefault?: boolean;
  onError?: (message: string) => void;
}

const NONE: DesignRef = { id: "none" };

const sameColors = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);

/** Template slide, warna P/J/P+J, dan desain judul lagu — dipakai di semua editor slide. */
export function DesignFields({ value, onChange, parts = ["template", "roles", "song"], layout, open, inherited, isDefault, onError }: Props) {
  const settings = useSettings();
  const [failure, setFailure] = useState<string | null>(null);
  const fail = (e: unknown) => {
    setFailure(String(e));
    onError?.(String(e));
  };
  const design = value ?? {};
  const set = (patch: Partial<SlideDesign>) => onChange(cleanDesign({ ...design, ...patch }));
  const saveList = (list: SavedDesign[]) => {
    setFailure(null);
    return saveSetting("savedDesigns", list).catch(fail);
  };
  const saveDefault = (patch: Partial<SlideDesign>) => {
    setFailure(null);
    return saveSetting("slideDesign", cleanDesign({ ...settings.slideDesign, ...patch })).catch(fail);
  };
  // "none" = lepas dari pilihan butir, hanya untuk slide ini.
  const template = design.template ?? inherited?.template ?? null;
  const song = design.song ?? inherited?.song ?? null;
  const baseRoles = isDefault ? {} : { ...settings.slideDesign?.roles, ...inherited?.roles };
  const allRoles = { ...baseRoles, ...design.roles };
  const common = { saved: settings.savedDesigns, onSaveList: saveList };
  const favorites = settings.favoriteTemplates;
  const star = (key: string) => void saveSetting("favoriteTemplates", toggleFavorite(favorites, key)).catch(fail);

  return (
    <div className="design-fields">
      {parts.includes("template") && (
        <details open={open === "template"}>
          <summary>
            {t("Template slide")}
            <small>{templateById(template?.id) ? t(templateById(template?.id)!.name) : t("tanpa template")}</small>
          </summary>
          <TemplateSection {...common} favorites={favorites} onStar={star} value={templateById(template?.id) ? template : null} layout={layout} onChange={(next) => set({ template: next ?? (inherited?.template ? NONE : null) })} />
        </details>
      )}
      {parts.includes("roles") && (
        <details open={open === "roles"}>
          <summary>
            {t("Warna P, J, P+J")}
            <span className="design-roles__preview">
              {ROLES.map((r) => (
                <b
                  key={r.kind}
                  style={{
                    background: allRoles[r.kind] ?? r.box,
                    color: roleTextColor(r.kind, allRoles),
                  }}
                >
                  {r.sign}
                </b>
              ))}
            </span>
          </summary>
          <RoleSection
            value={design.roles ?? {}}
            inherited={baseRoles}
            onChange={(roles) => set({ roles })}
            onDefault={isDefault ? undefined : () => void saveDefault({ roles: { ...settings.slideDesign?.roles, ...design.roles } })}
          />
        </details>
      )}
      {parts.includes("song") && (
        <details open={open === "song"}>
          <summary>
            {t("Desain judul lagu")}
            <small>{songDesignById(song?.id) ? t(songDesignById(song?.id)!.name) : t("bawaan")}</small>
          </summary>
          <SongSection
            {...common}
            value={songDesignById(song?.id) ? song : null}
            plainDefault={isDefault}
            onChange={(next) => set({ song: next ?? (inherited?.song ? NONE : null) })}
            onDefault={isDefault ? undefined : () => void saveDefault({ song })}
          />
        </details>
      )}
      {(parts.includes("template") || parts.includes("song")) && <TransferRow saved={settings.savedDesigns} onSaveList={saveList} onError={fail} />}
      {failure && <p className="warn">{failure}</p>}
    </div>
  );
}

/** Membawa template buatan sendiri ke komputer lain lewat satu file. */
function TransferRow({ saved, onSaveList, onError }: { saved: SavedDesign[]; onSaveList: (list: SavedDesign[]) => Promise<void>; onError: (e: unknown) => void }) {
  const [notice, setNotice] = useState<string | null>(null);
  const filters = [{ name: t("Template RISEN"), extensions: [TEMPLATE_EXTENSION] }];
  const exportAll = async () => {
    const path = await saveFile({ title: t("Simpan template ke file"), defaultPath: `template-risen.${TEMPLATE_EXTENSION}`, filters, extension: TEMPLATE_EXTENSION }, (dest) =>
      api.saveTemplates(dest, buildTemplateFile(saved)),
    );
    if (path) setNotice(t("{n} template disimpan ke {path}.", { n: saved.length, path }));
  };
  const importFile = async () => {
    const path = await openDialog({ title: t("Pilih file template"), multiple: false, filters });
    if (!path) return;
    const incoming = parseTemplateFile(await api.readTemplates(path));
    if (!incoming) {
      setNotice(t("File ini bukan file template RISEN (.rwt)."));
      return;
    }
    const r = mergeTemplates(saved, incoming);
    if (r.added) await onSaveList(r.list);
    setNotice(
      [
        t("{n} template ditambahkan.", { n: r.added }),
        r.same > 0 && t("{n} sudah ada.", { n: r.same }),
        r.full > 0 && t("{n} tidak muat: batas {max} template.", { n: r.full, max: MAX_SAVED_DESIGNS }),
      ]
        .filter(Boolean)
        .join(" "),
    );
  };
  return (
    <div className="design-transfer">
      <span>{t("Template buatan sendiri: {n}", { n: saved.length })}</span>
      <button type="button" disabled={saved.length === 0} onClick={() => void exportAll().catch(onError)} title={t("Simpan semua template buatan sendiri ke file untuk komputer lain")}>
        <Icon name="export" size={13} /> {t("Ekspor…")}
      </button>
      <button type="button" onClick={() => void importFile().catch(onError)} title={t("Tambahkan template dari file komputer lain")}>
        <Icon name="import" size={13} /> {t("Impor…")}
      </button>
      {notice && <small role="status">{notice}</small>}
    </div>
  );
}

function ColorInput({ label, value, changed, onChange, onReset }: { label: string; value: string; changed: boolean; onChange: (v: string) => void; onReset: () => void }) {
  return (
    <span className="design-color">
      <label>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        <span>{label}</span>
      </label>
      {changed && (
        <button type="button" className="design-color__reset" onClick={onReset} title={t("Kembalikan warna asli")} aria-label={t("Kembalikan warna asli")}>
          <Icon name="undo" size={12} />
        </button>
      )}
    </span>
  );
}

/** Warna tiap bagian desain, dan menyimpannya sebagai template baru. */
function Customize({
  kind,
  current,
  base,
  slots,
  saved,
  onChange,
  onSaveList,
}: {
  kind: SavedDesign["kind"];
  current: DesignRef;
  base: Record<string, string>;
  slots: [string, string][];
  saved: SavedDesign[];
  onChange: (value: DesignRef) => void;
  onSaveList: (list: SavedDesign[]) => void;
}) {
  const [name, setName] = useState("");
  const colors = current.colors ?? {};
  const set = (slot: string, color: string | null) => {
    const next = { ...colors };
    if (color && color !== base[slot]) next[slot] = color;
    else delete next[slot];
    onChange({ id: current.id, colors: next });
  };
  const exists = saved.some((d) => d.kind === kind && d.name.toLowerCase() === name.trim().toLowerCase());
  const full = !exists && saved.length >= MAX_SAVED_DESIGNS;
  const save = () => {
    if (!name.trim() || full) return;
    onSaveList(upsertSaved(saved, { kind, name, id: current.id, colors }));
    setName("");
  };
  return (
    <div className="design-custom">
      <div className="design-custom__colors">
        {slots.map(([slot, label]) => (
          <ColorInput
            key={slot}
            label={t(label)}
            value={colors[slot] ?? base[slot]}
            changed={slot in colors}
            onChange={(c) => set(slot, c)}
            onReset={() => set(slot, null)}
          />
        ))}
      </div>
      <div className="design-custom__save">
        <input
          value={name}
          maxLength={60}
          placeholder={t("Nama template baru")}
          aria-label={t("Nama template baru")}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            save();
          }}
        />
        <button type="button" disabled={!name.trim() || full} onClick={save}>
          {exists ? t("Perbarui template") : t("Simpan sebagai template")}
        </button>
        {Object.keys(colors).length > 0 && (
          <button type="button" className="linklike" onClick={() => onChange({ id: current.id })}>
            {t("Semua warna asli")}
          </button>
        )}
      </div>
    </div>
  );
}

interface Card {
  key: string;
  name: string;
  ref: DesignRef;
  saved?: SavedDesign;
}

function CardButton({
  card,
  active,
  onPick,
  onDelete,
  favorite,
  onStar,
  children,
}: {
  card: Card;
  active: boolean;
  onPick: () => void;
  onDelete?: () => void;
  favorite?: boolean;
  onStar?: () => void;
  children: React.ReactNode;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={active ? "design-card is-active" : "design-card"}>
      <button type="button" className="design-card__pick" aria-pressed={active} title={card.name} onClick={onPick}>
        {children}
        <span>{card.name}</span>
      </button>
      {onStar && <StarButton name={card.name} on={!!favorite} onToggle={onStar} />}
      {onDelete && (
        <button
          type="button"
          className={confirm ? "design-card__delete is-confirm" : "design-card__delete"}
          onClick={() => (confirm ? onDelete() : setConfirm(true))}
          onBlur={() => setConfirm(false)}
          title={t("Hapus template “{name}”", { name: card.name })}
          aria-label={t("Hapus template “{name}”", { name: card.name })}
        >
          {confirm ? t("Hapus?") : <Icon name="trash" size={12} />}
        </button>
      )}
    </div>
  );
}

function TemplateSection({
  value,
  layout,
  saved,
  favorites,
  onStar,
  onChange,
  onSaveList,
}: {
  value: DesignRef | null;
  favorites: string[];
  onStar: (key: string) => void;
  layout?: SlideLayout | null;
  saved: SavedDesign[];
  onChange: (value: DesignRef | null) => void;
  onSaveList: (list: SavedDesign[]) => void;
}) {
  const current = templateById(value?.id);
  const [group, setGroup] = useState<TemplateGroup | "all" | "mine" | "fav">(() => current?.group ?? groupForLayout(layout));
  const mine = saved.filter((d) => d.kind === "slide");
  const [query, setQuery] = useState("");
  const inGroup = (key: string, of: TemplateGroup | undefined) => group === "all" || (group === "fav" ? favorites.includes(key) : of === group);
  const builtIn: Card[] = SLIDE_TEMPLATES.filter((x) => inGroup(x.id, x.group)).map((x) => ({ key: x.id, name: t(x.name), ref: { id: x.id } }));
  const own: Card[] = mine
    .filter((d) => group === "mine" || inGroup(`saved:${d.name}`, templateById(d.id)?.group))
    .map((d) => ({ key: `saved:${d.name}`, name: d.name, ref: { id: d.id, colors: d.colors }, saved: d }));
  const isActive = (ref: DesignRef) => value?.id === ref.id && sameColors(value.colors ?? {}, ref.colors ?? {});
  const groupName = (id: string) => t(TEMPLATE_GROUPS.find(([g]) => g === templateById(id)?.group)?.[1] ?? "");
  const cards = [...own, ...builtIn].filter((c) => matchesWords(query, c.name, groupName(c.ref.id)));
  return (
    <div className="design-section">
      <input
        type="search"
        className="design-section__search"
        value={query}
        placeholder={t("Cari template")}
        aria-label={t("Cari template")}
        onChange={(e) => {
          setQuery(e.target.value);
          // Mencari di semua kelompok, bukan hanya yang sedang terbuka.
          if (e.target.value && group !== "fav" && group !== "mine") setGroup("all");
        }}
      />
      <div className="segmented design-section__tabs" role="radiogroup" aria-label={t("Kelompok template")}>
        {([["all", "Semua"], ["fav", "★ Favorit"], ...TEMPLATE_GROUPS, ["mine", "Template saya"]] as [typeof group, string][]).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={group === id} className={group === id ? "is-active" : undefined} onClick={() => setGroup(id)}>
            {t(label)}
          </button>
        ))}
      </div>
      <div className="design-cards">
        <div className={value ? "design-card" : "design-card is-active"}>
          <button type="button" className="design-card__pick" aria-pressed={!value} onClick={() => onChange(null)}>
            <span className="design-card__none">{t("Ikuti tema")}</span>
            <span>{t("Tanpa template")}</span>
          </button>
        </div>
        {cards.map((card) => {
          const sample = TEMPLATE_SAMPLES[templateById(card.ref.id)!.group];
          return (
            <CardButton
              key={card.key}
              card={card}
              active={isActive(card.ref)}
              onPick={() => onChange(card.ref)}
              onDelete={card.saved ? () => onSaveList(removeSaved(saved, card.saved!)) : undefined}
              favorite={favorites.includes(card.key)}
              onStar={() => onStar(card.key)}
            >
              <SlideRenderer {...sample} textStyle={{ design: { template: card.ref } }} />
            </CardButton>
          );
        })}
      </div>
      {cards.length === 0 && group === "fav" && !query && <p className="hint">{t("Belum ada favorit. Klik bintang di pojok kartu template yang sering dipakai.")}</p>}
      {cards.length === 0 && query && <p className="hint">{t("Tidak ada template yang cocok.")}</p>}
      {group === "mine" && own.length === 0 && !query && <p className="hint">{t("Belum ada template buatan sendiri. Pilih template, ubah warnanya, lalu simpan dengan nama baru.")}</p>}
      {value && current && (
        <Customize
          key={current.id}
          kind="slide"
          current={value}
          base={current.colors as Record<string, string>}
          slots={templateSlots(current).map((s) => [s, SLOT_LABEL[s]])}
          saved={saved}
          onChange={onChange}
          onSaveList={onSaveList}
        />
      )}
      {value && <small className="hint">{t("Template menggantikan latar tema, warna, dan foto slide. Lirik, ayat, dan liturgi tetap tampil utuh di latar polos berwarna sama.")}</small>}
    </div>
  );
}

function RoleSection({
  value,
  inherited,
  onChange,
  onDefault,
}: {
  value: Record<string, string>;
  inherited: Record<string, string>;
  onChange: (roles: Record<string, string>) => void;
  onDefault?: () => void;
}) {
  const shown = { ...inherited, ...value };
  const set = (key: string, color: string | null) => {
    const next = { ...value };
    if (color) next[key] = color;
    else delete next[key];
    onChange(next);
  };
  return (
    <div className="design-section">
      {ROLES.map((r) => (
        <div key={r.kind} className="design-roles__row">
          <b className="design-roles__sign" style={{ background: shown[r.kind] ?? r.box, color: roleTextColor(r.kind, shown) }}>
            {r.sign}
          </b>
          <span className="design-roles__name">{t(r.label)}</span>
          <ColorInput label={t("Kotak")} value={shown[r.kind] ?? r.box} changed={r.kind in value} onChange={(c) => set(r.kind, c)} onReset={() => set(r.kind, null)} />
          <ColorInput
            label={t("Huruf")}
            value={roleTextColor(r.kind, shown)}
            changed={`${r.kind}Text` in value}
            onChange={(c) => set(`${r.kind}Text`, c)}
            onReset={() => set(`${r.kind}Text`, null)}
          />
          <ColorInput
            label={shown[`${r.kind}Line`] ? t("Kalimat") : t("Kalimat (ikut tema)")}
            value={shown[`${r.kind}Line`] ?? "#ffffff"}
            changed={`${r.kind}Line` in value}
            onChange={(c) => set(`${r.kind}Line`, c)}
            onReset={() => set(`${r.kind}Line`, null)}
          />
        </div>
      ))}
      <div className="design-custom__save">
        {onDefault && (
          <button type="button" disabled={Object.keys(value).length === 0} onClick={onDefault} title={t("Dipakai di semua ibadah, kecuali slide yang punya warna sendiri")}>
            {t("Jadikan bawaan semua slide")}
          </button>
        )}
        {Object.keys(value).length > 0 && (
          <button type="button" className="linklike" onClick={() => onChange({})}>
            {t("Kembalikan ke bawaan")}
          </button>
        )}
      </div>
    </div>
  );
}

function SongSection({
  value,
  saved,
  onChange,
  onSaveList,
  onDefault,
  plainDefault,
}: {
  /** Kartu "Bawaan" memperlihatkan tampilan asli aplikasi (di Pengaturan). */
  plainDefault?: boolean;
  value: DesignRef | null;
  saved: SavedDesign[];
  onChange: (value: DesignRef | null) => void;
  onSaveList: (list: SavedDesign[]) => void;
  onDefault?: () => void;
}) {
  const current = songDesignById(value?.id);
  const cards: Card[] = [
    ...saved.filter((d) => d.kind === "song").map((d) => ({ key: `saved:${d.name}`, name: d.name, ref: { id: d.id, colors: d.colors }, saved: d })),
    ...SONG_DESIGNS.map((d) => ({ key: d.id, name: t(d.name), ref: { id: d.id } })),
  ];
  const isActive = (ref: DesignRef) => value?.id === ref.id && sameColors(value.colors ?? {}, ref.colors ?? {});
  const sample = { text: "Besar setia-Mu,\nbesar setia-Mu", songTitle: "Besar Setia-Mu", songCode: "KJ 54" };
  return (
    <div className="design-section">
      <div className="design-cards">
        <div className={value ? "design-card" : "design-card is-active"}>
          <button type="button" className="design-card__pick" aria-pressed={!value} onClick={() => onChange(null)}>
            <SlideRenderer {...sample} textStyle={plainDefault ? { design: { song: NONE } } : null} />
            <span>{t("Bawaan")}</span>
          </button>
        </div>
        {cards.map((card) => (
          <CardButton
            key={card.key}
            card={card}
            active={isActive(card.ref)}
            onPick={() => onChange(card.ref)}
            onDelete={card.saved ? () => onSaveList(removeSaved(saved, card.saved!)) : undefined}
          >
            <SlideRenderer {...sample} textStyle={{ design: { song: card.ref } }} />
          </CardButton>
        ))}
      </div>
      {value && current && (
        <Customize
          key={current.id}
          kind="song"
          current={value}
          base={current.colors as Record<string, string>}
          slots={(Object.keys(current.colors) as SongSlot[]).map((s) => [s, SONG_SLOT_LABEL[s]])}
          saved={saved}
          onChange={onChange}
          onSaveList={onSaveList}
        />
      )}
      {onDefault && value && (
        <div className="design-custom__save">
          <button type="button" onClick={onDefault} title={t("Dipakai di semua lagu, kecuali lagu yang punya desain sendiri")}>
            {t("Jadikan bawaan semua lagu")}
          </button>
        </div>
      )}
    </div>
  );
}
