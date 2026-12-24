// Dialog buka/simpan file yang juga jalan di tablet Android.
//
// Pemilih file Android memberi alamat `content://`. File yang dibuka disalin
// dulu ke cache aplikasi (perintah file_localize) supaya impor tetap memakai
// jalur biasa; file yang disimpan ditulis ke jalur sementara lalu disalin ke
// alamat pilihan (file_export). Di desktop semuanya sama dengan plugin dialog.

import { invoke } from "@tauri-apps/api/core";
import { open as pluginOpen, save as pluginSave, type OpenDialogOptions, type SaveDialogOptions } from "@tauri-apps/plugin-dialog";
import { isTablet } from "./bridge";

/** Android tidak mengenal ekstensi seperti .rwp; tanpa saringan semua file bisa dipilih. */
function forPlatform<T extends { filters?: unknown }>(options: T): T {
  return isTablet ? { ...options, filters: undefined } : options;
}

const localize = (path: string) => (isTablet ? invoke<string>("file_localize", { path }) : Promise.resolve(path));

export async function open(options: OpenDialogOptions & { multiple: true }): Promise<string[] | null>;
export async function open(options?: OpenDialogOptions): Promise<string | null>;
export async function open(options: OpenDialogOptions = {}): Promise<string | string[] | null> {
  const picked = await pluginOpen(forPlatform(options));
  if (picked == null) return null;
  if (Array.isArray(picked)) return Promise.all(picked.map(localize));
  return localize(picked);
}

/**
 * Pilih tujuan simpan lalu tulis file: `write` menerima jalur lokal yang
 * ditulis. Mengembalikan nama yang ditampilkan ke pengguna, atau null bila batal.
 */
export async function saveFile(
  options: SaveDialogOptions & { extension: string },
  write: (path: string) => Promise<void>,
): Promise<string | null> {
  const { extension, ...dialog } = options;
  const dest = await pluginSave(forPlatform(dialog));
  if (!dest) return null;
  const withExt = (p: string) => (p.toLowerCase().endsWith(`.${extension}`) ? p : `${p}.${extension}`);
  if (!isTablet || !/^(content|file):\/\//.test(dest)) {
    const path = withExt(dest);
    await write(path);
    return path;
  }
  const name = withExt(dialog.defaultPath?.split(/[\\/]/).pop() || "file");
  const temp = await invoke<string>("file_temp_path", { name });
  await write(temp);
  await invoke("file_export", { src: temp, dest });
  return name;
}

export { ask, message, confirm } from "@tauri-apps/plugin-dialog";
