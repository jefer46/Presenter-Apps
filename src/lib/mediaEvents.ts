// Menghapus file yang diunggah pengguna (foto/GIF/video) dari mana saja
// (pemilih latar, editor slide, tema). Jendela operator mendengarkan supaya
// daftar media dan ibadah yang memakainya ikut diperbarui.

import { api } from "./api";

type Listener = (id: number) => void;
const listeners = new Set<Listener>();

export function onMediaDeleted(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Menghapus media unggahan dari pustaka (file dan gambar kecilnya ikut dihapus). */
export async function deleteUploadedMedia(id: number): Promise<void> {
  await api.deleteMedia(id);
  for (const listener of listeners) listener(id);
}
