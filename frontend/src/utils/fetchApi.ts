import Cookies from "js-cookie";

const API = process.env.NEXT_PUBLIC_API_URL;

// Durasi cookie disamakan dengan saat login
const TOKEN_COOKIE_DAYS = 1 / 24; // 1 jam
const REFRESH_COOKIE_DAYS = 7;

/**
 * Satu proses refresh yang dipakai bersama. Tanpa ini, beberapa request yang gagal 401
 * secara bersamaan akan masing-masing memanggil /refresh; jika backend merotasi refresh token,
 * request kedua memakai token yang sudah hangus dan pengguna ter-logout padahal sesinya masih valid.
 */
let refreshPromise: Promise<string | null> | null = null;

/** Simpan token sesi (dipakai juga setelah ganti password, yang menerbitkan token baru). */
export function storeSessionTokens(token?: string, refreshToken?: string) {
  if (token) Cookies.set("token", token, { expires: TOKEN_COOKIE_DAYS, sameSite: "lax", secure: isHttps() });
  if (refreshToken) Cookies.set("refresh_token", refreshToken, { expires: REFRESH_COOKIE_DAYS, sameSite: "lax", secure: isHttps() });
}

function isHttps() {
  return typeof window !== "undefined" && window.location.protocol === "https:";
}

/**
 * Keluar dari perangkat ini: sesi diakhiri di server (token yang mungkin tersalin ikut mati),
 * lalu cookie dibersihkan. Jika server tidak terjangkau, pengguna tetap dikeluarkan di browser.
 */
export async function logout() {
  const refreshToken = Cookies.get("refresh_token");
  if (refreshToken) {
    try {
      await fetch(`${API}/api/auth/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        keepalive: true,
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // server tidak terjangkau: tetap keluar di sisi browser
    }
  }
  clearSessionAndRedirect();
}

export function clearSessionAndRedirect() {
  Cookies.remove("token");
  Cookies.remove("refresh_token");
  Cookies.remove("role");
  Cookies.remove("user_id");
  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.href = "/login";
  }
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = Cookies.get("refresh_token");
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        storeSessionTokens(data.token, data.refresh_token);
        return data.token as string;
      } catch {
        return null;
      } finally {
        // Lepas kunci setelah selesai agar refresh berikutnya bisa berjalan lagi
        setTimeout(() => (refreshPromise = null), 0);
      }
    })();
  }
  return refreshPromise;
}

function buildHeaders(options: RequestInit, token: string | undefined) {
  const headers = new Headers(options.headers);
  // JSON sebagai default hanya untuk body string. FormData/Blob dibiarkan agar browser
  // mengisi Content-Type (termasuk boundary multipart) sendiri.
  if (typeof options.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return headers;
}

/**
 * fetch dengan token otomatis + perpanjangan sesi.
 * Jika access token habis (401 atau cookie sudah kedaluwarsa), token diperbarui memakai
 * refresh token lalu request diulang sekali. Jika gagal, sesi dibersihkan dan diarahkan ke /login.
 */
export async function fetchWithAuth(url: string, options: RequestInit = {}) {
  let token = Cookies.get("token");

  // Cookie access token sudah hilang tapi refresh token masih ada: perbarui dulu
  if (!token && Cookies.get("refresh_token")) {
    token = (await refreshAccessToken()) ?? undefined;
  }

  let response = await fetch(url, { ...options, headers: buildHeaders(options, token) });

  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      response = await fetch(url, { ...options, headers: buildHeaders(options, newToken) });
    }
    if (!newToken || response.status === 401) {
      clearSessionAndRedirect();
    }
  }

  return response;
}
