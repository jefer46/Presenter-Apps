// File template buatan sendiri (.rwt): JSON berisi template slide dan desain
// judul lagu hasil ubah warna, untuk dipindahkan ke komputer lain.

import { MAX_SAVED_DESIGNS, parseSavedDesigns, type SavedDesign } from "./slideDesign";

export const TEMPLATE_EXTENSION = "rwt";
const FORMAT = "risen-templates";

export function buildTemplateFile(list: SavedDesign[]): string {
  return JSON.stringify({ format: FORMAT, version: 1, templates: list }, null, 2);
}

/** Isi file, atau null bila bukan file template RISEN. Isian yang tidak sah dibuang. */
export function parseTemplateFile(text: string): SavedDesign[] | null {
  try {
    const doc = JSON.parse(text) as { format?: unknown; templates?: unknown } | null;
    if (doc?.format !== FORMAT || !Array.isArray(doc.templates)) return null;
    return parseSavedDesigns(JSON.stringify(doc.templates));
  } catch {
    return null;
  }
}

const sameColors = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);

/**
 * Menggabungkan template dari file. Yang sama persis dilewati; nama yang sudah
 * dipakai template lain diberi nomor, jadi template di komputer ini tidak pernah tertimpa.
 */
export function mergeTemplates(current: SavedDesign[], incoming: SavedDesign[]): { list: SavedDesign[]; added: number; same: number; full: number } {
  const list = [...current];
  let added = 0;
  let same = 0;
  let full = 0;
  for (const item of incoming) {
    const taken = (name: string) => list.find((d) => d.kind === item.kind && d.name.toLowerCase() === name.toLowerCase());
    let name = item.name;
    let twin = taken(name);
    for (let n = 2; twin; n++) {
      if (twin.id === item.id && sameColors(twin.colors, item.colors)) break;
      name = `${item.name.slice(0, 54)} (${n})`;
      twin = taken(name);
    }
    if (twin) same++;
    else if (list.length >= MAX_SAVED_DESIGNS) full++;
    else {
      list.push({ ...item, name });
      added++;
    }
  }
  return { list, added, same, full };
}
