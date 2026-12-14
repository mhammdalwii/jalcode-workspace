import { useState, useEffect, useRef, forwardRef } from "react";
import { Save, Lock, LogOut, Building, ShieldCheck, Upload, EyeOff, Eye, Info, ListTree, Plus, Trash2, Tag, PenLine, type LucideIcon } from "lucide-react";
import toast from "react-hot-toast";

// IMPORT ZOD & REACT-HOOK-FORM
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { clearSessionAndRedirect, fetchWithAuth, storeSessionTokens } from "@/utils/fetchApi";
import { isAdminOrFounder } from "@/utils/auth";
import { Category } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import MySignatureSettings from "@/components/dashboard/MySignatureSettings";
import { Button, IconButton, Field, Badge, EmptyState, inputClass, cn } from "@/components/ui/kit";

const securitySchema = z
  .object({
    currentPassword: z.string().min(1, { message: "Password saat ini wajib diisi" }),
    newPassword: z.string().min(8, { message: "Password baru minimal 8 karakter" }),
    confirmPassword: z.string().min(1, { message: "Konfirmasi password wajib diisi" }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Password baru dan konfirmasi tidak cocok!",
    path: ["confirmPassword"],
  });

type SecurityFormValues = z.infer<typeof securitySchema>;

interface SettingsViewProps {
  onSuccess: () => void;
  /** Profil agensi (logo, nama, kontak di dokumen) hanya diubah Founder. */
  canEditAgency?: boolean;
}

type SubTab = "profile" | "security" | "categories" | "signature";

const TABS: { id: SubTab; label: string; icon: LucideIcon }[] = [
  { id: "profile", label: "Profil Agensi", icon: Building },
  { id: "categories", label: "Master Kategori", icon: ListTree },
  { id: "signature", label: "Tanda tangan", icon: PenLine },
  { id: "security", label: "Keamanan", icon: ShieldCheck },
];

/** Kartu pengaturan dua kolom: judul/deskripsi di kiri, form di kanan (lg). */
function SettingsCard({ title, description, aside, children, footer }: { title: string; description: string; aside?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-surface shadow-sm">
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{description}</p>
          {aside && <div className="mt-3">{aside}</div>}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
      {footer && <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">{footer}</div>}
    </section>
  );
}

type PasswordInputProps = React.InputHTMLAttributes<HTMLInputElement> & { show: boolean; onToggle: () => void; hasError?: boolean };

const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput({ id, show, onToggle, hasError, ...rest }, ref) {
  return (
    <div className="relative">
      <input ref={ref} id={id} type={show ? "text" : "password"} className={cn(inputClass(hasError), "pr-11")} {...rest} />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
        className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 transition hover:text-slate-600"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
});

export default function SettingsView({ onSuccess, canEditAgency = false }: SettingsViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<SubTab>("profile");
  const [isSubmittingProfile, setIsSubmittingProfile] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [profileData, setProfileData] = useState({
    name: "Muhammad Alwi",
    email: "jalcodeid@gmail.com",
    company: "Jalcode Agency",
    phone: "08804207761",
    logo: "/logo/logoRemove.png",
  });

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [isSubmittingCategory, setIsSubmittingCategory] = useState(false);

  const [categoryToDelete, setCategoryToDelete] = useState<number | null>(null);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);

  // Akhiri semua sesi akun ini (termasuk perangkat ini), lalu kembali ke halaman login
  const logoutEverywhere = async () => {
    setIsLoggingOutAll(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/logout-all`, { method: "POST" });
      if (!res.ok) throw new Error();
      clearSessionAndRedirect();
    } catch {
      toast.error("Gagal mengakhiri sesi, coba lagi");
      setIsLoggingOutAll(false);
    }
  };
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting: isSubmittingSecurity },
  } = useForm<SecurityFormValues>({ resolver: zodResolver(securitySchema) });

  useEffect(() => {
    setIsAdmin(isAdminOrFounder());
    const fetchInitData = async () => {
      try {
        const resAgency = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/agency/`);
        const resultAgency = await resAgency.json();
        if (resultAgency.data) setProfileData(resultAgency.data);

        const resDashboard = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/dashboard-utama`);
        const resultDashboard = await resDashboard.json();
        if (resultDashboard.data?.categories) setCategories(resultDashboard.data.categories);
      } catch {
        console.error("Gagal menarik data inisialisasi");
      }
    };
    fetchInitData();
  }, []);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) return toast.error("Ukuran foto maksimal 2MB!");
      const reader = new FileReader();
      reader.onloadend = () => setProfileData({ ...profileData, logo: reader.result as string });
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditAgency) return toast.error("Hanya Founder yang dapat mengubah profil agensi");
    setIsSubmittingProfile(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/agency/`, { method: "PUT", body: JSON.stringify(profileData) });
      if (res.ok) {
        toast.success("Profil berhasil disimpan ke Database!");
        onSuccess();
      } else throw new Error("Gagal menyimpan");
    } catch {
      toast.error("Koneksi ke server gagal");
    } finally {
      setIsSubmittingProfile(false);
    }
  };

  const onSubmitSecurity = async (data: SecurityFormValues) => {
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/update-password`, { method: "PUT", body: JSON.stringify({ current_password: data.currentPassword, new_password: data.newPassword }) });
      const result = await res.json();
      if (!res.ok) {
        if (result.error?.toLowerCase().includes("password") || result.error?.toLowerCase().includes("salah")) {
          setError("currentPassword", { type: "server", message: "Password saat ini tidak sesuai!" });
          return;
        }
        throw new Error(result.error || "Terjadi kesalahan saat mengubah password");
      }
      // Backend menerbitkan token baru (sesi di perangkat lain otomatis keluar)
      storeSessionTokens(result.token, result.refresh_token);
      toast.success(result.message || "Password berhasil diubah!");
      reset();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan saat mengubah password");
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setIsSubmittingCategory(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/categories/`, { method: "POST", body: JSON.stringify({ name: newCategoryName.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menambah kategori");
      toast.success("Kategori ditambahkan!");
      setCategories([...categories, data.data]);
      setNewCategoryName("");
      onSuccess();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menambah kategori");
    } finally {
      setIsSubmittingCategory(false);
    }
  };

  // FUNGSI EKSEKUSI HAPUS (DIPANGGIL OLEH MODAL)
  const executeDeleteCategory = async () => {
    if (!categoryToDelete) return;
    setIsDeletingCategory(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/categories/${categoryToDelete}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Gagal menghapus kategori");
      toast.success("Kategori dihapus!");
      setCategories(categories.filter((c) => c.id !== categoryToDelete));
      onSuccess();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus kategori");
    } finally {
      setIsDeletingCategory(false);
      setCategoryToDelete(null); // Tutup modal
    }
  };

  const profileReadOnlyBadge = !canEditAgency && (
    <Badge tone="yellow" className="gap-1">
      <Lock size={12} /> Hanya Founder yang dapat mengubah
    </Badge>
  );

  const readOnlyBadge = !isAdmin && (
    <Badge tone="yellow" className="gap-1">
      <Lock size={12} /> Mode hanya lihat
    </Badge>
  );

  return (
    <>
      <div className="space-y-5">
        {/* NAVIGASI SUB-TAB */}
        <div role="tablist" aria-label="Menu pengaturan" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-slate-200/70 bg-surface p-1 shadow-sm">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeSubTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSubTab(id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition",
                  active ? "bg-primary/[0.07] text-primary" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                <Icon size={16} /> {label}
              </button>
            );
          })}
        </div>

        {activeSubTab === "profile" && (
          <form onSubmit={handleSaveProfile} className="animate-in space-y-5">
            <SettingsCard title="Logo agensi" description="Logo tampil di Invoice dan dokumen. Disarankan rasio kotak (1:1), maksimal 2MB." aside={profileReadOnlyBadge}>
              <div className="flex items-center gap-5">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={profileData.logo || "/logo/logoRemove.png"} alt="Logo" className="h-full w-full object-contain" />
                </div>
                <div>
                  <input type="file" accept="image/*" ref={fileInputRef} onChange={handleLogoChange} className="hidden" disabled={!canEditAgency} />
                  {canEditAgency ? (
                    <>
                      <Button variant="secondary" icon={Upload} onClick={() => fileInputRef.current?.click()}>
                        Pilih Logo Baru
                      </Button>
                      <p className="mt-2 text-xs text-slate-500">PNG, JPG, atau SVG — maks. 2MB.</p>
                    </>
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-slate-500">
                      <Info size={14} /> Hanya Founder yang dapat mengubah logo.
                    </p>
                  )}
                </div>
              </div>
            </SettingsCard>

            <SettingsCard
              title="Profil agensi"
              description="Perbarui informasi dasar perusahaan yang akan tampil di Invoice."
              footer={
                canEditAgency && (
                  <Button type="submit" icon={Save} loading={isSubmittingProfile}>
                    {isSubmittingProfile ? "Menyimpan…" : "Simpan Perubahan"}
                  </Button>
                )
              }
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Nama Founder / CEO" htmlFor="set-name">
                  <input id="set-name" type="text" value={profileData.name} onChange={(e) => setProfileData({ ...profileData, name: e.target.value })} disabled={!canEditAgency} className={inputClass()} />
                </Field>
                <Field label="Nama Agensi / Perusahaan" htmlFor="set-company">
                  <input id="set-company" type="text" value={profileData.company} onChange={(e) => setProfileData({ ...profileData, company: e.target.value })} disabled={!canEditAgency} className={inputClass()} />
                </Field>
                <Field label="Email kontak" htmlFor="set-email">
                  <input id="set-email" type="email" value={profileData.email} onChange={(e) => setProfileData({ ...profileData, email: e.target.value })} disabled={!canEditAgency} className={inputClass()} />
                </Field>
                <Field label="Nomor WhatsApp / Telepon" htmlFor="set-phone">
                  <input id="set-phone" type="text" inputMode="tel" value={profileData.phone} onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })} disabled={!canEditAgency} className={inputClass()} />
                </Field>
              </div>
            </SettingsCard>
          </form>
        )}

        {activeSubTab === "categories" && (
          <div className="animate-in">
            <SettingsCard
              title="Master kategori proyek"
              description="Kelola daftar kategori dinamis yang akan muncul di form tambah proyek baru."
              aside={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="gray">{categories.length} kategori</Badge>
                  {readOnlyBadge}
                </div>
              }
            >
              {isAdmin && (
                <form onSubmit={handleAddCategory} className="mb-4 flex gap-2">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Misal: Data Science, IoT, Branding…"
                    aria-label="Nama kategori baru"
                    className={inputClass()}
                  />
                  <Button type="submit" icon={Plus} loading={isSubmittingCategory} disabled={!newCategoryName.trim()} className="h-10">
                    Tambah
                  </Button>
                </form>
              )}

              <div className="overflow-hidden rounded-xl border border-slate-200/70">
                {categories.length === 0 ? (
                  <EmptyState icon={ListTree} title="Belum ada kategori" description="Silakan tambahkan kategori pertama." className="py-10" />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {categories.map((cat) => (
                      <li key={cat.id} className="group flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50/70">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/[0.07] text-primary">
                            <Tag size={14} />
                          </span>
                          <span className="truncate text-sm font-medium text-slate-800">{cat.name}</span>
                        </span>
                        {isAdmin && <IconButton icon={Trash2} label="Hapus Kategori" tone="danger" onClick={() => setCategoryToDelete(cat.id)} />}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </SettingsCard>
          </div>
        )}

        {activeSubTab === "signature" && (
          <div className="animate-in">
            <MySignatureSettings />
          </div>
        )}

        {activeSubTab === "security" && (
          <div className="animate-in space-y-6">
            <form onSubmit={handleSubmit(onSubmitSecurity)}>
            <SettingsCard
              title="Keamanan akun"
              description="Ganti kata sandi secara berkala untuk menjaga keamanan akun Workspace Anda."
              footer={
                <Button type="submit" variant="dark" icon={ShieldCheck} loading={isSubmittingSecurity}>
                  {isSubmittingSecurity ? "Memperbarui…" : "Update Password"}
                </Button>
              }
            >
              <div className="max-w-md space-y-4">
                <Field label="Password saat ini" htmlFor="set-current-password" error={errors.currentPassword?.message}>
                  <PasswordInput id="set-current-password" show={showCurrent} onToggle={() => setShowCurrent(!showCurrent)} hasError={!!errors.currentPassword} placeholder="••••••••" autoComplete="current-password" {...register("currentPassword")} />
                </Field>
                <div className="space-y-4 border-t border-slate-100 pt-4">
                  <Field label="Password baru" htmlFor="set-new-password" error={errors.newPassword?.message} hint="Minimal 8 karakter.">
                    <PasswordInput id="set-new-password" show={showNew} onToggle={() => setShowNew(!showNew)} hasError={!!errors.newPassword} placeholder="Minimal 8 karakter" autoComplete="new-password" {...register("newPassword")} />
                  </Field>
                  <Field label="Konfirmasi password baru" htmlFor="set-confirm-password" error={errors.confirmPassword?.message}>
                    <PasswordInput id="set-confirm-password" show={showConfirm} onToggle={() => setShowConfirm(!showConfirm)} hasError={!!errors.confirmPassword} placeholder="Ulangi password baru" autoComplete="new-password" {...register("confirmPassword")} />
                  </Field>
                </div>
              </div>
            </SettingsCard>
            </form>

            <SettingsCard
              title="Sesi login"
              description="Lupa logout di komputer lain, atau HP hilang? Akhiri semua sesi akun ini sekaligus. Anda juga akan keluar dari perangkat ini."
              footer={
                <Button variant="danger" icon={LogOut} onClick={() => setConfirmLogoutAll(true)}>
                  Keluar dari semua perangkat
                </Button>
              }
            >
              <p className="max-w-md text-sm text-slate-600">Tombol Logout biasa hanya mengakhiri sesi di perangkat yang sedang dipakai. Perangkat lain tetap login sampai sesinya habis (maksimal 7 hari).</p>
            </SettingsCard>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={confirmLogoutAll}
        onClose={() => setConfirmLogoutAll(false)}
        onConfirm={logoutEverywhere}
        title="Keluar dari semua perangkat?"
        message="Semua sesi akun ini akan diakhiri, termasuk di perangkat ini. Anda perlu login ulang di setiap perangkat."
        confirmText="Ya, keluarkan semua"
        isLoading={isLoggingOutAll}
      />

      <ConfirmModal
        isOpen={categoryToDelete !== null}
        onClose={() => setCategoryToDelete(null)}
        onConfirm={executeDeleteCategory}
        title="Hapus Kategori?"
        message="Yakin ingin menghapus kategori ini? Proyek yang menggunakan kategori ini mungkin akan kehilangan label pencariannya."
        isLoading={isDeletingCategory}
      />
    </>
  );
}
