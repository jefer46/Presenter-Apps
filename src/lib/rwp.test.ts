import { describe, expect, it } from "vitest";
import { buildRwpDocument, restoreService, restoreTheme, rwpFileName, serviceMediaIds } from "./rwp";
import type { Service, ServiceItem } from "./types";

function item(partial: Partial<ServiceItem>): ServiceItem {
  return {
    id: 1,
    kind: "text",
    title: "Butir",
    subtitle: null,
    body: "",
    songId: null,
    sequence: null,
    backgroundId: null,
    song: null,
    style: null,
    ...partial,
  };
}

const service: Service = {
  id: 9,
  title: "Ibadah Uji",
  date: "2026-12-27",
  theme: "saya-3",
  coverText: null,
  closingText: null,
  backgroundId: 11,
  coverStyle: null,
  closingStyle: null,
  coverBackground: { kind: "media", mediaId: 12 },
  items: [
    item({ id: 1, kind: "text", title: "Votum", body: "P: Baris uji" }),
    item({
      id: 2,
      kind: "song",
      title: "Lagu Uji",
      songId: 40,
      song: { id: 40, title: "Lagu Uji", book: "XX", number: "1", author: null, lyrics: "[V1]\nBaris lagu uji", sequence: null, source: null, updatedAt: "" },
      slideBackgrounds: { "0": { kind: "media", mediaId: 13 } },
      slideLayers: {
        "1": {
          hideText: false,
          elements: [
            { id: "a", kind: "media", x: 0, y: 0, w: 10, h: 10, mediaId: 14 },
            { id: "b", kind: "text", x: 0, y: 0, w: 10, h: 10, text: "Teks" },
          ],
        },
      },
    }),
    item({ id: 3, kind: "bible", title: "Bacaan", body: "Kitab 1:1" }),
  ],
};

const bibleDecks = new Map([[3, { key: "bible:x", title: "Bacaan", slides: [{ index: 0, sectionKey: "", label: "1", text: "Ayat uji satu" }] }]]);

describe("file ibadah .rwp", () => {
  it("collects every uploaded media the service uses", () => {
    expect(serviceMediaIds(service).sort()).toEqual([11, 12, 13, 14]);
  });

  it("embeds song lyrics, verse text and the theme name", () => {
    const doc = buildRwpDocument(service, { bibleDecks, customThemes: [{ id: 3, name: "Tema Gereja", config: {} }], appVersion: "1.0.1" });
    expect(doc.songs).toEqual([{ id: 40, title: "Lagu Uji", book: "XX", number: "1", author: null, lyrics: "[V1]\nBaris lagu uji", sequence: null }]);
    expect(doc.bible).toEqual({ "2": "Ayat uji satu" });
    expect(doc.theme).toEqual({ id: "saya-3", name: "Tema Gereja", custom: true });
    expect(doc.service.items.every((i) => i.id === undefined)).toBe(true);
    expect(doc.app).toBe("RISEN Worship Presenter 1.0.1");
  });

  it("uses a black background when the custom theme is missing, or the local theme with the same name", () => {
    const doc = buildRwpDocument(service, { customThemes: [{ id: 3, name: "Tema Gereja", config: {} }] });
    expect(restoreTheme(doc, [])).toEqual({ theme: "hitam", missing: true });
    expect(restoreTheme(doc, [{ id: 8, name: "tema gereja", config: {} }])).toEqual({ theme: "saya-8", missing: false });
    expect(restoreTheme({ ...doc, service: { ...doc.service, theme: "samudra" } }, [])).toEqual({ theme: "samudra", missing: false });
  });

  it("remaps media and songs to this computer and drops media that did not come along", () => {
    const doc = buildRwpDocument(service, { bibleDecks });
    const { service: restored, themeMissing } = restoreService(doc, {
      media: new Map([
        [11, 101],
        [13, 103],
      ]),
      songs: new Map([[40, { id: 400, sameLyrics: true }]]),
      customThemes: [],
      hasBible: true,
    });
    expect(themeMissing).toBe(true);
    expect(restored.theme).toBe("hitam");
    expect(restored.backgroundId).toBe(101);
    expect(restored.coverBackground).toEqual({ kind: "theme" });
    const song = restored.items[1];
    expect(song.songId).toBe(400);
    expect(song.body).toBe("");
    expect(song.slideBackgrounds).toEqual({ "0": { kind: "media", mediaId: 103 } });
    expect(song.slideLayers?.["1"].elements.map((e) => e.id)).toEqual(["b"]);
    expect(restored.items[2].kind).toBe("bible");
  });

  it("keeps the file's lyrics when the local song differs, and turns verses into text without a Bible", () => {
    const doc = buildRwpDocument(service, { bibleDecks });
    const { service: restored } = restoreService(doc, {
      media: new Map(),
      songs: new Map([[40, { id: 400, sameLyrics: false }]]),
      customThemes: [],
      hasBible: false,
    });
    expect(restored.items[1].body).toBe("[V1]\nBaris lagu uji");
    expect(restored.items[2]).toMatchObject({ kind: "text", body: "Ayat uji satu", subtitle: "Kitab 1:1" });
  });

  it("suggests a safe file name", () => {
    expect(rwpFileName({ title: "Ibadah: Natal/Pagi", date: "2026-12-25" })).toBe("2026-12-25 Ibadah Natal Pagi.rwp");
    expect(rwpFileName({ title: "", date: null })).toBe("Ibadah.rwp");
  });
});

describe("pembacaan Alkitab", () => {
  it("starts with a title slide, then the verses", async () => {
    const { withReadingTitle } = await import("./deck");
    const deck = withReadingTitle(
      { key: "k", title: "Kitab 1:1–2", slides: [{ index: 0, sectionKey: "1:1", label: "1:1", text: "Ayat uji" }] },
      "Pembacaan Alkitab",
    );
    expect(deck.slides.map((s) => s.text)).toEqual(["# Pembacaan Alkitab\nKitab 1:1–2", "Ayat uji"]);
    expect(deck.slides.map((s) => s.index)).toEqual([0, 1]);
  });
});

describe("lencana ayat", () => {
  it("splits the reference and the translation", async () => {
    const { splitVerseCaption } = await import("../components/SlideRenderer");
    expect(splitVerseCaption("Kitab 30:13 (TB)")).toEqual({ reference: "Kitab 30:13", version: "TB" });
    expect(splitVerseCaption("Kitab 3:16")).toEqual({ reference: "Kitab 3:16", version: null });
  });
});
