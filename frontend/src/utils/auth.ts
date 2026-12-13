import Cookies from "js-cookie";

// Fungsi untuk mendapatkan role pengguna saat ini
export const getUserRole = (): string | null => {
  return Cookies.get("role") || null;
};

/** Role pengelola (Founder/Admin). Role lain adalah jabatan anggota biasa dengan akses Member. */
export const isPrivilegedRole = (role?: string | null): boolean => {
  const r = (role ?? "").trim().toLowerCase();
  return r === "founder" || r === "admin";
};

// Fungsi bantuan untuk menyembunyikan/menampilkan tombol CRUD
export const isAdminOrFounder = (): boolean => {
  const role = Cookies.get("role");
  return role === "Founder" || role === "Admin";
};

/**
 * ID pengguna yang sedang login, dibaca dari payload access token (tanpa verifikasi).
 * Hanya untuk tampilan (mis. menampilkan tombol edit pada konten milik sendiri);
 * hak akses sebenarnya tetap diperiksa backend.
 */
export const getCurrentUserId = (): number | null => {
  const token = Cookies.get("token");
  if (token) {
    try {
      const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const id = Number(JSON.parse(atob(payload)).id);
      if (Number.isFinite(id) && id > 0) return id;
    } catch {
      // token rusak: pakai cadangan di bawah
    }
  }
  const fallback = Number(Cookies.get("user_id"));
  return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
};
