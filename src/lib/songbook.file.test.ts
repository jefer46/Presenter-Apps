// Uji dengan file PDF asli milik pengguna (tidak disertakan di repo):
//   SONGBOOK_PDF=/path/nnbt.pdf npx vitest run src/lib/songbook.file.test.ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { linesFromItems, type PdfTextItem } from "./pdf";
import { parseSongbook } from "./songbook";

const file = process.env.SONGBOOK_PDF;

describe.skipIf(!file)("buku lagu PDF asli", () => {
  it("membaca lagu dengan nomor berurutan", async () => {
    const { getDocument, PermissionFlag } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await getDocument({ data: new Uint8Array(readFileSync(file!)) }).promise;
    const perms = await doc.getPermissions();
    expect(perms === null || perms.includes(PermissionFlag.COPY)).toBe(true);
    const lines: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const c = await page.getTextContent();
      lines.push(...linesFromItems(c.items as PdfTextItem[], page.view[3] - page.view[1]));
    }
    const songs = parseSongbook(lines);
    // Ringkasan tanpa mencetak lirik.
    console.log(`${songs.length} lagu; nomor: ${songs.map((s) => s.number).join(" ")}`);
    const bad = songs.filter((s) => /\b(19|20)\d{2}\b|1=[A-G]|Versi/.test(s.lyrics));
    console.log("lagu dengan sisa keterangan:", bad.map((s) => s.number).join(" ") || "-");
    console.log("bait per lagu:", songs.map((s) => (s.lyrics.match(/\[V\d+\]/g) ?? []).length).join(" "));
    expect(songs.length).toBeGreaterThan(10);
    expect(bad.length).toBe(0);
  }, 60_000);
});
