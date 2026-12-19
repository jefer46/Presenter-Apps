// Nama kitab dalam urutan kanon Protestan (66 kitab). Nomor = indeks + 1,
// sama dengan urutan record di file .ewb.
// Format: [nama Indonesia, nama Inggris, singkatan tambahan...]

const BOOKS: [string, string, ...string[]][] = [
  ["Kejadian", "Genesis", "kej", "kj", "gen"],
  ["Keluaran", "Exodus", "kel", "kl", "ex", "exo"],
  ["Imamat", "Leviticus", "im", "ima", "lev"],
  ["Bilangan", "Numbers", "bil", "num"],
  ["Ulangan", "Deuteronomy", "ul", "ula", "deu", "dt"],
  ["Yosua", "Joshua", "yos", "josh"],
  ["Hakim-hakim", "Judges", "hak", "hakim", "judg"],
  ["Rut", "Ruth", "rut"],
  ["1 Samuel", "1 Samuel", "1sam", "1sm"],
  ["2 Samuel", "2 Samuel", "2sam", "2sm"],
  ["1 Raja-raja", "1 Kings", "1raj", "1raja", "1kgs"],
  ["2 Raja-raja", "2 Kings", "2raj", "2raja", "2kgs"],
  ["1 Tawarikh", "1 Chronicles", "1taw", "1chr"],
  ["2 Tawarikh", "2 Chronicles", "2taw", "2chr"],
  ["Ezra", "Ezra", "ezr"],
  ["Nehemia", "Nehemiah", "neh"],
  ["Ester", "Esther", "est"],
  ["Ayub", "Job", "ayb"],
  ["Mazmur", "Psalms", "mzm", "maz", "mz", "psalm", "ps"],
  ["Amsal", "Proverbs", "ams", "prov"],
  ["Pengkhotbah", "Ecclesiastes", "pkh", "pen", "ecc"],
  ["Kidung Agung", "Song of Solomon", "kid", "kidung", "song"],
  ["Yesaya", "Isaiah", "yes", "isa"],
  ["Yeremia", "Jeremiah", "yer", "jer"],
  ["Ratapan", "Lamentations", "rat", "lam"],
  ["Yehezkiel", "Ezekiel", "yeh", "ezek"],
  ["Daniel", "Daniel", "dan"],
  ["Hosea", "Hosea", "hos"],
  ["Yoel", "Joel", "yl"],
  ["Amos", "Amos", "am", "amo"],
  ["Obaja", "Obadiah", "ob", "oba"],
  ["Yunus", "Jonah", "yun"],
  ["Mikha", "Micah", "mi", "mik"],
  ["Nahum", "Nahum", "nah"],
  ["Habakuk", "Habakkuk", "hab"],
  ["Zefanya", "Zephaniah", "zef"],
  ["Hagai", "Haggai", "hag"],
  ["Zakharia", "Zechariah", "za", "zak"],
  ["Maleakhi", "Malachi", "mal"],
  ["Matius", "Matthew", "mat", "mt"],
  ["Markus", "Mark", "mrk", "mr", "mk"],
  ["Lukas", "Luke", "luk", "lk"],
  ["Yohanes", "John", "yoh", "yh"],
  ["Kisah Para Rasul", "Acts", "kis", "kisah"],
  ["Roma", "Romans", "rm", "rom"],
  ["1 Korintus", "1 Corinthians", "1kor", "1cor"],
  ["2 Korintus", "2 Corinthians", "2kor", "2cor"],
  ["Galatia", "Galatians", "gal"],
  ["Efesus", "Ephesians", "ef", "efe", "eph"],
  ["Filipi", "Philippians", "flp", "fil", "phil"],
  ["Kolose", "Colossians", "kol", "col"],
  ["1 Tesalonika", "1 Thessalonians", "1tes", "1thess"],
  ["2 Tesalonika", "2 Thessalonians", "2tes", "2thess"],
  ["1 Timotius", "1 Timothy", "1tim"],
  ["2 Timotius", "2 Timothy", "2tim"],
  ["Titus", "Titus", "tit"],
  ["Filemon", "Philemon", "flm", "phlm"],
  ["Ibrani", "Hebrews", "ibr", "heb"],
  ["Yakobus", "James", "yak", "jas"],
  ["1 Petrus", "1 Peter", "1ptr", "1pet"],
  ["2 Petrus", "2 Peter", "2ptr", "2pet"],
  ["1 Yohanes", "1 John", "1yoh", "1jn"],
  ["2 Yohanes", "2 John", "2yoh", "2jn"],
  ["3 Yohanes", "3 John", "3yoh", "3jn"],
  ["Yudas", "Jude", "yud"],
  ["Wahyu", "Revelation", "why", "wah", "rev"],
];

export const BOOK_COUNT = BOOKS.length;
/** Kitab Perjanjian Baru dimulai dari Matius. */
export const FIRST_NT_BOOK = 40;

/** Menyamakan tulisan: huruf kecil, tanpa titik, spasi, atau tanda hubung. */
export function normalizeBookName(text: string): string {
  return text.toLowerCase().replace(/[\s.\-]+/g, "");
}

const ALIASES = new Map<string, number>();
BOOKS.forEach(([id, en, ...short], i) => {
  for (const name of [id, en, ...short]) {
    const key = normalizeBookName(name);
    if (!ALIASES.has(key)) ALIASES.set(key, i + 1);
  }
});
const PREFIX_ORDER: [string, number][] = [
  ...BOOKS.map(([id], i): [string, number] => [normalizeBookName(id), i + 1]),
  ...BOOKS.map(([, en], i): [string, number] => [normalizeBookName(en), i + 1]),
];

/**
 * Mencari nomor kitab dari tulisan pengguna. `extra` berisi singkatan dari
 * file Alkitab yang diimpor (mis. "Kej.", "Gen."). Urutan: nama/singkatan
 * persis, lalu awalan nama lengkap (Indonesia dulu, lalu Inggris).
 */
export function resolveBook(text: string, extra?: ReadonlyMap<string, number>): number | null {
  const key = normalizeBookName(text);
  if (!key) return null;
  const exact = ALIASES.get(key) ?? extra?.get(key);
  if (exact) return exact;
  const prefix = PREFIX_ORDER.find(([name]) => name.startsWith(key));
  return prefix ? prefix[1] : null;
}

/** Hanya nama/singkatan yang persis (tanpa awalan), untuk mendeteksi referensi di teks bebas. */
export function resolveBookExact(text: string): number | null {
  return ALIASES.get(normalizeBookName(text)) ?? null;
}

/** Nama kitab untuk ditampilkan, sesuai bahasa Alkitab yang dipakai. */
export function bookDisplayName(book: number, language?: string | null, fileName?: string): string {
  const entry = BOOKS[book - 1];
  const lang = (language ?? "").toLowerCase();
  if (entry && (lang.startsWith("indones") || lang === "")) return entry[0];
  if (entry && lang.startsWith("engl")) return entry[1];
  return fileName?.replace(/\.$/, "") || entry?.[0] || `Kitab ${book}`;
}
