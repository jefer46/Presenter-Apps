// Memilih lalu menyalin satu foto/video ke pustaka media (dipakai editor latar dan logo).

import { open } from "@tauri-apps/plugin-dialog";
import { api } from "./api";
import { IMAGE_EXTENSIONS, VIDEO_EXTENSIONS, makeThumbnail } from "./media";
import type { Media } from "./types";
import { t } from "./i18n";

export async function pickAndImportMedia(kind: "any" | "image" = "any"): Promise<Media | null> {
  const picked = await open({
    multiple: false,
    title: kind === "image" ? t("Pilih gambar") : t("Pilih foto atau video"),
    filters:
      kind === "image"
        ? [{ name: t("Foto"), extensions: IMAGE_EXTENSIONS }]
        : [
            { name: t("Foto dan video"), extensions: [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS] },
            { name: t("Foto"), extensions: IMAGE_EXTENSIONS },
            { name: "Video", extensions: VIDEO_EXTENSIONS },
          ],
  });
  const path = Array.isArray(picked) ? picked[0] : picked;
  if (!path) return null;
  const item = await api.importMedia(path);
  try {
    await api.setMediaThumb(item.id, await makeThumbnail(item));
  } catch {
    // Tanpa gambar kecil, media tetap bisa dipakai.
  }
  return item;
}
