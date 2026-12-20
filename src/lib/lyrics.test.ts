import { describe, expect, it } from "vitest";
import { buildSlides, parseSections, sectionGroup, sectionKeys, sectionLabel, slidesToBody, unknownSequenceKeys } from "./lyrics";

const SONG = `[V1]
satu a
satu b

satu c

[C]
reff a
reff b
[V2]
dua a`;

describe("sectionLabel", () => {
  it("menerjemahkan kode bagian", () => {
    expect(sectionLabel("V1")).toBe("Bait 1");
    expect(sectionLabel("c")).toBe("Reff");
    expect(sectionLabel("PC")).toBe("Pre-Reff");
    expect(sectionLabel("B 2")).toBe("Bridge 2");
  });

  it("membiarkan label bebas apa adanya", () => {
    expect(sectionLabel("Doa Bapa Kami")).toBe("Doa Bapa Kami");
    expect(sectionLabel("X1")).toBe("X1");
  });
});

describe("parseSections", () => {
  it("memisahkan bagian dan slide", () => {
    const sections = parseSections(SONG);
    expect(sections.map((s) => s.key)).toEqual(["V1", "C", "V2"]);
    expect(sections[0].slides).toEqual(["satu a\nsatu b", "satu c"]);
    expect(sections[1].slides).toEqual(["reff a\nreff b"]);
  });

  it("menerima lirik tanpa penanda dan akhir baris Windows", () => {
    const sections = parseSections("a\r\nb\r\n\r\nc");
    expect(sections).toHaveLength(1);
    expect(sections[0].slides).toEqual(["a\nb", "c"]);
  });

  it("memecah slide panjang dengan maxLines", () => {
    const sections = parseSections("[V1]\n1\n2\n3\n4\n5", 2);
    expect(sections[0].slides).toEqual(["1\n2", "3\n4", "5"]);
  });

  it("mengabaikan bagian kosong", () => {
    expect(parseSections("[V1]\n\n[C]\nx").map((s) => s.key)).toEqual(["C"]);
  });
});

describe("buildSlides", () => {
  it("mengikuti urutan tulis bila tanpa urutan", () => {
    const slides = buildSlides(SONG);
    expect(slides.map((s) => s.label)).toEqual(["Bait 1 (1/2)", "Bait 1 (2/2)", "Reff", "Bait 2"]);
    expect(slides.map((s) => s.index)).toEqual([0, 1, 2, 3]);
  });

  it("mengulang bagian sesuai urutan, tanpa peka huruf besar/kecil", () => {
    const slides = buildSlides(SONG, "v1, C v2 c");
    expect(slides.map((s) => s.sectionKey)).toEqual(["V1", "V1", "C", "V2", "C"]);
    expect(slides.map((s) => s.index)).toEqual([0, 1, 2, 3, 4]);
  });

  it("memberi label Slide N untuk lirik tanpa penanda", () => {
    expect(buildSlides("a\n\nb").map((s) => s.label)).toEqual(["Slide 1", "Slide 2"]);
  });
});

describe("unknownSequenceKeys", () => {
  it("melaporkan penanda yang tidak ada di lirik", () => {
    expect(unknownSequenceKeys(SONG, "V1 C V3 B")).toEqual(["V3", "B"]);
    expect(unknownSequenceKeys(SONG, "")).toEqual([]);
  });
});

describe("slidesToBody", () => {
  const lyrics = "[V1]\nsatu\ndua\ntiga\n\n[C]\nempat\nlima\n\n[V2]\nenam";

  it("rebuilds the same slides and labels", () => {
    const slides = buildSlides(lyrics, null, 2);
    const again = buildSlides(slidesToBody(slides), null, 2);
    expect(again.map((s) => [s.label, s.text])).toEqual(slides.map((s) => [s.label, s.text]));
  });

  it("drops a deleted slide and follows the shown order", () => {
    const slides = buildSlides(lyrics, "V1 C V2 C", 0);
    const kept = slides.filter((s) => s.index !== 2);
    expect(buildSlides(slidesToBody(kept)).map((s) => s.text)).toEqual(["satu\ndua\ntiga", "empat\nlima", "empat\nlima"]);
  });

  it("keeps unlabelled liturgy text and edited slides", () => {
    const slides = buildSlides("# SALAM\nP: Damai\nJ: Amin\n\nP: Berdoa", null, 0);
    const edited = slides.map((s, i) => (i === 1 ? { ...s, text: "P: Mari berdoa\n\nJ: Amin" } : s));
    expect(buildSlides(slidesToBody(edited)).map((s) => s.text)).toEqual([
      "# SALAM\nP: Damai\nJ: Amin",
      "P: Mari berdoa",
      "J: Amin",
    ]);
  });
});

describe("sectionGroup and sectionKeys", () => {
  it("groups section markers by type", () => {
    expect(["V1", "C", "R2", "PC", "B", "E", "cover", "3:16", ""].map(sectionGroup)).toEqual([
      "verse",
      "chorus",
      "chorus",
      "prechorus",
      "bridge",
      "other",
      null,
      null,
      null,
    ]);
  });

  it("lists each section once in lyric order", () => {
    const keys = sectionKeys("[V1]\na\nb\n\n[C]\nc\n\n[V2]\nd\n\n[c]\ne");
    expect(keys.map((k) => k.key)).toEqual(["V1", "C", "V2"]);
    expect(keys[0].lines).toBe(2);
  });
});
