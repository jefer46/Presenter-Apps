// Membaca teks PDF dengan pdf.js (tanpa internet; dimuat hanya saat dibutuhkan).

export interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

export class PdfCopyForbiddenError extends Error {
  constructor() {
    super(
      "PDF ini dikunci oleh penerbitnya: teksnya tidak boleh disalin (hanya boleh dicetak). " +
        "Lagu dari file ini tidak dapat diimpor. Gunakan file yang mengizinkan penyalinan, " +
        "atau masukkan lagu lewat impor tata ibadah Word / editor lagu.",
    );
    this.name = "PdfCopyForbiddenError";
  }
}

/**
 * Menyusun potongan teks satu halaman menjadi baris (urut atas → bawah,
 * kiri → kanan). Nomor halaman di tepi atas/bawah dibuang.
 */
export function linesFromItems(items: PdfTextItem[], pageHeight: number): string[] {
  const rows: { y: number; parts: { x: number; end: number; str: string; size: number }[] }[] = [];
  for (const it of items) {
    if (!it.str) continue;
    const x = it.transform[4];
    const y = it.transform[5];
    const size = Math.abs(it.transform[3]) || it.height || 10;
    let row = rows.find((r) => Math.abs(r.y - y) <= size * 0.35);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, end: x + it.width, str: it.str, size });
  }
  rows.sort((a, b) => b.y - a.y);
  const lines: string[] = [];
  for (const row of rows) {
    row.parts.sort((a, b) => a.x - b.x);
    let text = "";
    let prevEnd: number | null = null;
    for (const p of row.parts) {
      if (prevEnd !== null && p.x - prevEnd > p.size * 0.2 && !text.endsWith(" ") && !p.str.startsWith(" ")) text += " ";
      text += p.str;
      prevEnd = p.end;
    }
    const line = text.replace(/\s+/g, " ").trim();
    if (!line) continue;
    const margin = row.y < pageHeight * 0.06 || row.y > pageHeight * 0.95;
    if (margin && /^\d{1,4}$/.test(line)) continue;
    lines.push(line);
  }
  return lines;
}

// Build "legacy" pdf.js membawa pengganti fitur JavaScript baru (mis. Promise.withResolvers)
// yang belum ada di WebView tablet Android/HarmonyOS; di Windows hasilnya sama.
type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let loader: Promise<PdfJs> | null = null;

async function pdfjs(): Promise<PdfJs> {
  loader ??= (async () => {
    const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const worker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  })();
  return loader;
}

/**
 * Semua baris teks PDF. Menolak PDF yang melarang penyalinan teks
 * (izin penerbit dihormati, tidak dibobol).
 */
export async function readPdfLines(data: Uint8Array, onProgress?: (page: number, total: number) => void): Promise<string[]> {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data }).promise;
  try {
    const permissions = await doc.getPermissions();
    if (permissions && !permissions.includes(lib.PermissionFlag.COPY)) throw new PdfCopyForbiddenError();
    const lines: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const height = page.view[3] - page.view[1];
      lines.push(...linesFromItems(content.items.flatMap((i) => ("str" in i ? [i as PdfTextItem] : [])), height));
      page.cleanup();
      onProgress?.(n, doc.numPages);
    }
    return lines;
  } finally {
    void doc.destroy();
  }
}
