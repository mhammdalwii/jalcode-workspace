const SATUAN = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];

function words(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${words(n - 10)} belas`;
  if (n < 100) return `${words(Math.floor(n / 10))} puluh ${words(n % 10)}`;
  if (n < 200) return `seratus ${words(n - 100)}`;
  if (n < 1_000) return `${words(Math.floor(n / 100))} ratus ${words(n % 100)}`;
  if (n < 2_000) return `seribu ${words(n - 1_000)}`;
  if (n < 1_000_000) return `${words(Math.floor(n / 1_000))} ribu ${words(n % 1_000)}`;
  if (n < 1_000_000_000) return `${words(Math.floor(n / 1_000_000))} juta ${words(n % 1_000_000)}`;
  if (n < 1_000_000_000_000) return `${words(Math.floor(n / 1_000_000_000))} miliar ${words(n % 1_000_000_000)}`;
  return `${words(Math.floor(n / 1_000_000_000_000))} triliun ${words(n % 1_000_000_000_000)}`;
}

/** Angka ke kata dalam bahasa Indonesia, mis. 1.250.000 → "Satu juta dua ratus lima puluh ribu rupiah". */
export function terbilangRupiah(amount: number): string {
  const n = Math.round(Math.abs(amount || 0));
  const text = n === 0 ? "nol" : words(n).replace(/\s+/g, " ").trim();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} rupiah`;
}
