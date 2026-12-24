import { useEffect, useMemo, useState } from "react";
import { BackgroundPicker } from "./BackgroundPicker";
import { SlideRenderer } from "./SlideRenderer";
import { toLiveMedia } from "../lib/media";
import { closingText, coverCaption, coverText, formatDate } from "../lib/service";
import { api } from "../lib/api";
import { PREVIEW_THEME_ID, customThemeId } from "../lib/customThemes";
import { CustomThemeEditor } from "./CustomThemeEditor";
import {
  DEFAULT_CLOSING_TEXT,
  THEME_GROUPS,
  allThemes,
  autoCoverText,
  themeById,
  type Theme,
  type ThemeGroup,
} from "../lib/themes";
import type { CustomTheme, Media, Service, TemplateLayout as TemplateLayoutBase } from "../lib/types";
import { t } from "../lib/i18n";

/** Contoh isi buatan sendiri bila ibadah belum punya slide liturgi. */
const SAMPLE_CONTENT = "# Salam\nP: Kasih karunia dan damai sejahtera menyertai kamu\nJ: Dan menyertai engkau juga";
const SAMPLE_COVER = "Ibadah Minggu\n# Selamat Beribadah\nJemaat Kristus";

export interface ThemeChoice {
  themeId: string;
  /** null = otomatis. Hanya bila ada ibadah. */
  coverText: string | null;
  closingText: string | null;
  /** Latar foto/video ibadah; null = latar tema. */
  backgroundId: number | null;
  makeDefault: boolean;
}

interface Props {
  /** Ibadah yang sedang dibuka; tanpa ibadah, hanya tema bawaan yang diubah. */
  service: Service | null;
  /** Contoh slide isi dari ibadah (mis. liturgi berbalas). */
  sampleContent?: { text: string; caption?: string };
  defaultThemeId: string;
  media: Media[];
  /** Tema Saya yang sudah dimuat (dari useCustomThemes). */
  customThemes: CustomTheme[];
  onMediaAdded: (media: Media) => void;
  onError: (message: string) => void;
  onApply: (choice: ThemeChoice) => void;
  onClose: () => void;
}

/** Tiga tata letak template tema (slide judul pembacaan memakai tata letak isi). */
type TemplateLayout = TemplateLayoutBase;

const LAYOUTS: [TemplateLayout, string][] = [
  ["cover", "Sampul"],
  ["content", "Isi"],
  ["closing", "Penutup"],
];

export function ThemePicker({
  service,
  sampleContent,
  defaultThemeId,
  media,
  customThemes,
  onMediaAdded,
  onError,
  onApply,
  onClose,
}: Props) {
  const [editingCustom, setEditingCustom] = useState<CustomTheme | "new" | null>(null);
  const [themeId, setThemeId] = useState(themeById(service?.theme ?? defaultThemeId).id);
  const [autoCover, setAutoCover] = useState(service ? service.coverText === null : true);
  const [cover, setCover] = useState(service ? coverText(service) : SAMPLE_COVER);
  const [autoClosing, setAutoClosing] = useState(service ? service.closingText === null : true);
  const [closing, setClosing] = useState(service ? closingText(service) : DEFAULT_CLOSING_TEXT);
  const [makeDefault, setMakeDefault] = useState(!service);
  const [backgroundId, setBackgroundId] = useState<number | null>(service?.backgroundId ?? null);
  const backgroundMedia = media.find((m) => m.id === backgroundId && !m.missing);
  const background = backgroundMedia ? toLiveMedia(backgroundMedia) : null;

  useEffect(() => {
    if (editingCustom) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, editingCustom]);

  const coverValue = autoCover && service ? autoCoverText(service.title) : cover;
  const closingValue = autoClosing ? DEFAULT_CLOSING_TEXT : closing;
  const content = sampleContent ?? { text: SAMPLE_CONTENT };
  const date = service ? coverCaption(service) : formatDate(new Date().toISOString().slice(0, 10));

  const samples = useMemo(
    () =>
      ({
        cover: { text: coverValue, caption: date },
        content,
        closing: { text: closingValue },
      }) satisfies Record<TemplateLayout, { text: string; caption?: string }>,
    [coverValue, closingValue, content, date],
  );

  const selected = themeById(themeId);
  const [group, setGroup] = useState<ThemeGroup | "all">("all");
  const shownGroups = THEME_GROUPS.filter(([g]) => group === "all" || g === group);

  const apply = () =>
    onApply({
      themeId,
      coverText: service && !autoCover ? cover : null,
      closingText: service && !autoClosing ? closing : null,
      backgroundId: service ? backgroundId : null,
      makeDefault,
    });

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal--wide theme-picker" role="dialog" aria-label={t("Pilih tema")}>
        <header className="panel__header">
          <h2>
            {t("Tema tampilan")}
            {service ? ` · ${service.title}` : ""}
          </h2>
          <button type="button" onClick={onClose}>
            {t("Tutup")}
          </button>
        </header>

        <div className="theme-picker__body">
          <div className="theme-list">
            <div className="theme-filter" role="tablist" aria-label={t("Kelompok tema")}>
              {([["all", "Semua"], ...THEME_GROUPS] as [ThemeGroup | "all", string][]).map(([g, label]) => (
                <button
                  key={g}
                  type="button"
                  role="tab"
                  aria-selected={group === g}
                  className={group === g ? "chip is-selected" : "chip"}
                  onClick={() => setGroup(g)}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            {shownGroups.map(([g, label]) => {
              const list = allThemes().filter((t) => t.group === g && t.id !== PREVIEW_THEME_ID);
              const mine = g === "saya";
              return (
                <section key={g} className="theme-group">
                  <h4>
                    {t(label)} <span className="muted">{list.length}</span>
                  </h4>
                  {mine && (
                    <p className="muted hint">
                      {t("Pakai gambar/video sendiri (mis. latar yang diunduh gereja) sebagai tema, lengkap dengan warna, huruf, dan letak teks.")}
                    </p>
                  )}
                  <ul className="theme-grid">
                    {mine && (
                      <li>
                        <button type="button" className="theme-card theme-card--add" onClick={() => setEditingCustom("new")}>
                          <span className="theme-card__plus">＋</span>
                          <span className="theme-card__name">{t("Tambah")}</span>
                        </button>
                      </li>
                    )}
                    {list.map((t) => (
                      <li key={t.id}>
                        <ThemeCard
                          theme={t}
                          selected={t.id === themeId}
                          samples={samples}
                          onSelect={() => setThemeId(t.id)}
                        />
                        {mine && (
                          <CustomTools
                            theme={customThemes.find((c) => customThemeId(c.id) === t.id)}
                            onEdit={setEditingCustom}
                            onError={onError}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          <section className="theme-detail">
            <h3>
              {selected.name}
              {selected.tone === "light" && <span className="badge badge--light">{t("Latar terang")}</span>}
              {selected.animated && <span className="badge badge--motion">{t("Latar bergerak")}</span>}
            </h3>
            <p className="muted">{t(selected.description)}</p>
            <div className="theme-detail__slides">
              {LAYOUTS.map(([layout, label]) => (
                <figure key={layout}>
                  <SlideRenderer theme={themeId} layout={layout} background={background} motion {...samples[layout]} />
                  <figcaption>{label}</figcaption>
                </figure>
              ))}
            </div>

            {service && (
              <div className="field">
                {t("Latar foto/video untuk seluruh ibadah (huruf dan warna teks tetap mengikuti tema)")}
                <BackgroundPicker media={media} value={backgroundId} onChange={setBackgroundId} noneLabel={t("Latar tema")} />
              </div>
            )}

            {service && (
              <div className="theme-detail__texts">
                <label className="field">
                  <span className="row">
                    {t("Teks sampul")}
                    <label className="checkbox">
                      <input type="checkbox" checked={autoCover} onChange={(e) => setAutoCover(e.target.checked)} />
                      {t("otomatis dari judul ibadah")}
                    </label>
                  </span>
                  <textarea
                    rows={3}
                    value={coverValue}
                    disabled={autoCover}
                    onChange={(e) => setCover(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="row">
                    {t("Teks penutup")}
                    <label className="checkbox">
                      <input type="checkbox" checked={autoClosing} onChange={(e) => setAutoClosing(e.target.checked)} />
                      {t("bawaan")}
                    </label>
                  </span>
                  <textarea
                    rows={3}
                    value={closingValue}
                    disabled={autoClosing}
                    onChange={(e) => setClosing(e.target.value)}
                  />
                </label>
                <p className="muted hint">
                  {t("Baris yang diawali")} <code># </code> {t("adalah judul besar. Baris di atasnya menjadi label kecil, baris di bawahnya subjudul. Tanggal ibadah tampil otomatis di sampul.")}
                </p>
              </div>
            )}
          </section>
        </div>

        <footer className="modal__footer">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={makeDefault}
              onChange={(e) => setMakeDefault(e.target.checked)}
              disabled={!service}
            />
            {t("Jadikan tema bawaan (untuk ibadah baru serta lagu dan Alkitab di luar ibadah)")}
          </label>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" onClick={apply}>
            {t("Pakai tema {name}", { name: selected.name })}
          </button>
        </footer>
      </div>
      {editingCustom && (
        <CustomThemeEditor
          theme={editingCustom === "new" ? null : editingCustom}
          media={media}
          samples={samples}
          onMediaAdded={onMediaAdded}
          onError={onError}
          onSaved={(saved) => {
            setEditingCustom(null);
            setGroup("saya");
            setThemeId(customThemeId(saved.id));
          }}
          onClose={() => setEditingCustom(null)}
        />
      )}
    </div>
  );
}

function ThemeCard({
  theme,
  selected,
  samples,
  onSelect,
}: {
  theme: Theme;
  selected: boolean;
  samples: Record<TemplateLayout, { text: string; caption?: string }>;
  onSelect: () => void;
}) {
  // Latar bergerak hanya diputar saat kartu disorot, agar daftar tetap ringan.
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      className={selected ? "theme-card is-selected" : "theme-card"}
      onClick={onSelect}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      aria-pressed={selected}
    >
      <span className="theme-card__slides">
        {LAYOUTS.map(([layout]) => (
          <SlideRenderer key={layout} theme={theme.id} layout={layout} motion={hover} {...samples[layout]} />
        ))}
      </span>
      <span className="theme-card__name">
        {theme.name}
        {theme.tone === "light" && <span className="badge badge--light">{t("Terang")}</span>}
        {theme.animated && <span className="badge badge--motion">{t("Bergerak")}</span>}
      </span>
    </button>
  );
}

/** Tombol ubah/hapus di kartu Tema Saya. */
function CustomTools({
  theme,
  onEdit,
  onError,
}: {
  theme: CustomTheme | undefined;
  onEdit: (theme: CustomTheme) => void;
  onError: (message: string) => void;
}) {
  if (!theme) return null;
  const remove = () => {
    if (!window.confirm(t("Hapus tema “{name}”? Gambarnya tetap ada di Media.", { name: theme.name }))) return;
    api.deleteCustomTheme(theme.id).catch((e) => onError(String(e)));
  };
  return (
    <span className="theme-card__tools">
      <button type="button" onClick={() => onEdit(theme)} title={t("Ubah tema")} aria-label={t("Ubah tema")}>
        ✎
      </button>
      <button type="button" onClick={remove} title={t("Hapus tema")} aria-label={t("Hapus tema")}>
        ×
      </button>
    </span>
  );
}
