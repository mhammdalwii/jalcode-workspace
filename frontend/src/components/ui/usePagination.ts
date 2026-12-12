import { useMemo, useState } from "react";

/**
 * Pagination sisi klien. Hanya baris di halaman aktif yang dirender, jadi tabel tetap ringan
 * meski datanya ratusan baris. Halaman kembali ke 1 setiap `resetKey` berubah (mis. kata kunci/filter).
 */
export function usePagination<T>(items: T[], pageSize = 15, resetKey?: unknown) {
  const [page, setPage] = useState(1);
  const [lastResetKey, setLastResetKey] = useState(resetKey);

  // Reset saat pencarian/filter berubah (pola "adjust state during render" dari dokumentasi React)
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  // Jaga agar halaman tetap valid setelah data terhapus
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const pageItems = useMemo(() => items.slice(startIndex, endIndex), [items, startIndex, endIndex]);

  return { pageItems, currentPage, totalPages, startIndex, endIndex, totalItems: items.length, setPage };
}
