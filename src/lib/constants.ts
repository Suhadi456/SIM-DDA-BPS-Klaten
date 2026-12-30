export const KLATEN_KECAMATAN: string[] = [
  "Prambanan",
  "Gantiwarno",
  "Wedi",
  "Bayat",
  "Cawas",
  "Trucuk",
  "Kalikotes",
  "Kebonarum",
  "Jogonalan",
  "Manisrenggo",
  "Karangnongko",
  "Ngawen",
  "Ceper",
  "Pedan",
  "Karangdowo",
  "Juwiring",
  "Wonosari",
  "Delanggu",
  "Polanharjo",
  "Karanganom",
  "Tulung",
  "Jatinom",
  "Kemalang",
  "Klaten Selatan",
  "Klaten Tengah",
  "Klaten Utara",
];

export const MONTHS_ID: string[] = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export const DDA_CHAPTERS: Array<{ bab: number; name: string }> = [
  { bab: 1, name: "Geografi dan Iklim" },
  { bab: 2, name: "Pemerintahan" },
  { bab: 3, name: "Penduduk dan Ketenagakerjaan" },
  { bab: 4, name: "Sosial dan Kesejahteraan Rakyat" },
  { bab: 5, name: "Pertanian, Kehutanan, Peternakan, dan Perikanan" },
  { bab: 6, name: "Industri, Pertambangan, dan Energi" },
  { bab: 7, name: "Pariwisata" },
  { bab: 8, name: "Transportasi dan Komunikasi" },
  { bab: 9, name: "Perbankan, Koperasi, dan Harga-Harga" },
  { bab: 10, name: "Pengeluaran Penduduk" },
  { bab: 11, name: "Perdagangan" },
  { bab: 12, name: "Sistem Neraca Regional (PDRB)" },
  { bab: 13, name: "Perbandingan Antar Kabupaten/Kota" },
];

export function getChapterName(bab: number): string {
  return DDA_CHAPTERS.find((c) => c.bab === bab)?.name ?? `Bab ${bab}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
}

export function generateAccessCode(name: string, suffixYear = "26"): string {
  const stopWords = new Set([
    "dinas",
    "badan",
    "kabupaten",
    "klaten",
    "dan",
    "daerah",
    "sekretariat",
    "kantor",
    "bagian",
    "kota",
    "provinsi",
  ]);
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const meaningful = words.filter((w) => !stopWords.has(w.toLowerCase()));
  const baseSource = meaningful.length > 0 ? meaningful : words;

  let prefix = "";
  if (baseSource.length === 1) {
    prefix = baseSource[0].slice(0, 4);
  } else {
    prefix = baseSource
      .map((w) => w[0])
      .join("")
      .slice(0, 4);
    if (prefix.length < 3) {
      prefix = (baseSource[0] ?? "OPD").slice(0, 4);
    }
  }

  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let rand = "";
  for (let i = 0; i < 2; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix.toUpperCase()}${suffixYear}${rand}`;
}

export function formatNumberID(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  const hasDecimals = Math.abs(value % 1) > 0.0001;
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(value);
}

export function formatPctID(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  const sign = value > 0 ? "+" : "";
  return `${sign}${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

export function formatDateTimeID(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}
