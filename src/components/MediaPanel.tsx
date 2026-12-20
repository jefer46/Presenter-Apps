import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api } from "../lib/api";
import { IMAGE_EXTENSIONS, VIDEO_EXTENSIONS, makeThumbnail, mediaUrl } from "../lib/media";
import type { Media } from "../lib/types";
import { t } from "../lib/i18n";

interface Props {
  media: Media[];
  selectedId: number | null;
  onSelect: (media: Media) => void;
  /** Daftar media berubah (impor/hapus). */
  onChanged: () => void;
  onError: (e: unknown) => void;
  /** Bertambah = buka dialog impor (dari menu). */
  importRequest: number;
  /** File foto/video yang dijatuhkan ke jendela (n bertambah tiap kali). */
  droppedFiles?: { paths: string[]; n: number } | null;
}

/** Pustaka foto/video di sidebar. Detail dan tindakan ada di MediaPreview. */
export function MediaPanel({ media, selectedId, onSelect, onChanged, onError, importRequest, droppedFiles }: Props) {
  const [busy, setBusy] = useState<string | null>(null);

  const importFiles = async () => {
    const picked = await open({
      multiple: true,
      title: t("Pilih foto atau video"),
      filters: [
        { name: t("Foto dan video"), extensions: [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS] },
        { name: t("Foto"), extensions: IMAGE_EXTENSIONS },
        { name: "Video", extensions: VIDEO_EXTENSIONS },
      ],
    });
    await importPaths(Array.isArray(picked) ? picked : picked ? [picked] : []);
  };

  const importPaths = async (paths: string[]) => {
    for (const [i, path] of paths.entries()) {
      const name = path.split(/[\\/]/).pop() ?? path;
      setBusy(t("Menyalin {i}/{n}: {name}", { i: i + 1, n: paths.length, name }));
      try {
        const item = await api.importMedia(path);
        try {
          await api.setMediaThumb(item.id, await makeThumbnail(item));
        } catch (e) {
          // Tanpa gambar kecil, media tetap bisa dipakai.
          onError(`${name}: ${String(e)}`);
        }
        onChanged();
      } catch (e) {
        onError(`${name}: ${String(e)}`);
      }
    }
    setBusy(null);
  };

  useEffect(() => {
    if (importRequest > 0) void importFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [importRequest]);

  useEffect(() => {
    if (droppedFiles?.paths.length) void importPaths(droppedFiles.paths);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [droppedFiles]);

  return (
    <div className="media-panel">
      <div className="row">
        <button type="button" className="primary" onClick={() => void importFiles()} disabled={busy !== null}>
          {t("+ Impor foto/video")}
        </button>
      </div>
      {busy && <p className="muted">{busy}</p>}
      <p className="muted hint">{t("Foto JPG/PNG/WEBP atau video MP4 (H.264)/WEBM. File disalin ke folder data aplikasi.")}</p>
      {media.length === 0 ? (
        <p className="empty">{t("Belum ada media. Impor foto atau video untuk latar slide, logo, atau tayangan.")}</p>
      ) : (
        <ul className="media-list">
          {media.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className={m.id === selectedId ? "media-row is-selected" : "media-row"}
                onClick={() => onSelect(m)}
              >
                <span className="media-row__thumb">
                  {m.thumbPath ? <img src={mediaUrl(m.thumbPath)} alt="" /> : <span>{m.kind === "video" ? "▶" : "🖼"}</span>}
                </span>
                <span className="item-row__text">
                  <span className="item-row__title">{m.name}</span>
                  <span className={m.missing ? "item-row__sub warn" : "item-row__sub"}>
                    {m.missing ? t("file hilang") : m.kind === "video" ? "Video" : t("Foto")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
