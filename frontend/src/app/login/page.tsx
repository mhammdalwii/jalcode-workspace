"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Cookies from "js-cookie";
import { storeSessionTokens } from "@/utils/fetchApi";
import { AlertCircle, ArrowRight, Briefcase, Eye, EyeOff, Loader2, Lock, Mail, Receipt, Users } from "lucide-react";
import Image from "next/image";
import logo from "@/assets/logo/logoRemove.png";
import BrandMark from "@/components/ui/BrandMark";

const HIGHLIGHTS = [
  { icon: Briefcase, title: "Proyek & papan kanban", text: "Pantau progres pekerjaan klien dari antrean sampai selesai." },
  { icon: Receipt, title: "Tagihan & dokumen", text: "Invoice, SPK, BAST, dan penawaran dalam beberapa klik." },
  { icon: Users, title: "Tim & mentorship", text: "Kelola anggota, peran, dan peserta didik di satu tempat." },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal login, periksa kembali email & password!");
      }

      storeSessionTokens(data.token, data.refresh_token);
      // Role hanya untuk tampilan (sembunyikan tombol). Hak akses sebenarnya dicek backend dari token.
      Cookies.set("role", data.user.role, { expires: 7, sameSite: "lax", secure: window.location.protocol === "https:" });
      Cookies.set("user_id", String(data.user.id), { expires: 7, sameSite: "lax", secure: window.location.protocol === "https:" });

      router.replace("/dashboard");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      setError(err instanceof TypeError ? "Tidak dapat terhubung ke server. Periksa koneksi Anda." : err.message);
      setIsLoading(false);
    }
  };

  const inputClass =
    "block h-11 w-full rounded-xl border border-slate-200 bg-surface pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary/50 focus:ring-4 focus:ring-primary/10";

  return (
    <div className="grid min-h-dvh bg-surface lg:grid-cols-2">
      {/* PANEL BRAND (desktop) */}
      <aside className="relative hidden overflow-hidden bg-[#0b1f5c] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/60 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-secondary/20 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <BrandMark className="h-10 w-10" />
          <span className="text-lg font-semibold tracking-tight">Jalcode Workspace</span>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            Semua operasional agensi, <span className="text-secondary">satu workspace.</span>
          </h2>
          <ul className="mt-10 space-y-6">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon size={18} />
                </span>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="mt-0.5 text-sm text-white/65">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/45">© {new Date().getFullYear()} Jalcode. Sistem internal.</p>
      </aside>

      {/* FORM */}
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8">
            <Image src={logo} alt="Jalcode" width={72} height={72} loading="eager" className="-ml-2 mb-6 h-18 w-18 object-contain" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Masuk ke workspace</h1>
            <p className="mt-1.5 text-sm text-slate-500">Gunakan akun tim Jalcode Anda untuk melanjutkan.</p>
          </div>

          {error && (
            <div role="alert" className="mb-5 flex animate-in items-start gap-2.5 rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm text-red-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
                Email
              </label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input id="email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="nama@jalcode.com" required />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} pr-11`}
                  placeholder="Masukkan password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 transition hover:text-slate-700"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white shadow-lg shadow-primary/25 transition hover:bg-primary-dark active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isLoading ? (
                <>
                  <Loader2 size={17} className="animate-spin" /> Memverifikasi…
                </>
              ) : (
                <>
                  Masuk <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-xs text-slate-400">Lupa password? Hubungi Admin atau Founder untuk reset akun.</p>
        </div>
      </main>
    </div>
  );
}
