import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Proxy (dulu "middleware" sebelum Next.js 16): penjaga halaman sebelum dirender.
 * Hanya mengecek ada/tidaknya sesi; validasi token sebenarnya dilakukan backend.
 */
export function proxy(request: NextRequest) {
  // Halaman tanda tangan klien bersifat publik (akses lewat token di link), tanpa login.
  // Link berisi token rahasia: jangan diindeks mesin pencari dan jangan bocor lewat header Referer.
  if (request.nextUrl.pathname.startsWith("/tanda-tangan/")) {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  }

  // Ambil token JWT dari Cookies browser
  // Access token cookie hanya hidup 1 jam; selama refresh token masih ada, sesi dianggap aktif
  // dan fetchWithAuth akan memperbarui access token secara otomatis.
  const token = request.cookies.get("token")?.value || request.cookies.get("refresh_token")?.value;

  //  halaman apa yang sedang ingin dibuka oleh user
  const isLoginPage = request.nextUrl.pathname === "/login";

  //  User belum login, tapi mencoba masuk ke halaman utama (Dashboard)
  if (!token && !isLoginPage) {
    // Tendang kembali ke halaman Login
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // User sudah login, tapi malah iseng buka halaman Login lagi
  if (token && isLoginPage) {
    // Arahkan langsung ke Dashboard
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // Jika semua aman, persilakan lanjut
  return NextResponse.next();
}

// Konfigurasi: Tentukan halaman mana saja yang harus dijaga oleh satpam ini
export const config = {
  // Jaga semua halaman, KECUALI API, aset Next.js, dan file statis berekstensi
  // (mis. /icon.png, /logo.svg) agar favicon & gambar di halaman login tetap termuat.
  matcher: ["/((?!api|_next/static|_next/image|.*\\..*).*)"],
};
