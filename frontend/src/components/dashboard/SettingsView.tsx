import { useState, useEffect, forwardRef } from "react";
import { Save, Lock, LogOut, Building, ShieldCheck, EyeOff, Eye, Info, ListTree, Plus, Trash2, Tag, PenLine, ClipboardList, type LucideIcon } from "lucide-react";
import toast from "react-hot-toast";

// IMPORT ZOD & REACT-HOOK-FORM
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { clearSessionAndRedirect, fetchWithAuth, storeSessionTokens } from "@/utils/fetchApi";
import { isAdminOrFounder } from "@/utils/auth";
import { Category } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { mutate } from "swr";
import { AGENCY_KEY, type AgencyProfileData } from "@/utils/company";
import MySignatureSettings from "@/components/dashboard/MySignatureSettings";
import TaskTemplateManager from "@/components/ui/TaskTemplateManager";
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
  /** Kelola template tugas proyek (Admin & Founder). */
  canManageTemplates?: boolean;
}

type SubTab = "profile" | "security" | "categories" | "templates" | "signature";

const TABS: { id: SubTab; label: string; icon: LucideIcon }[] = [
  { id: "profile", label: "Profil Agensi", icon: Building },
  { id: "categories", label: "Master Kategori", icon: ListTree },
  { id: "templates", label: "Template tugas", icon: ClipboardList },
  { id: "signature", label: "Tanda tangan", icon: PenLine },
  { id: "security", label: "Keamanan", icon: ShieldCheck },
];

/** Kartu pengaturan dua kolom: judul/deskripsi di kiri, form di kanan (lg). */
function FieldGroup({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function ProfileInput({ id, label, ...props }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} htmlFor={id}>
      <input id={id} type="text" {...props} className={inputClass()} />
    </Field>
  );
}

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

export default function SettingsView({ onSuccess, canEditAgency = false, canManageTemplates = false }: SettingsViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<SubTab>("profile");
  const [isSubmittingProfile, setIsSubmittingProfile] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [profileData, setProfileData] = useState<Required<Omit<AgencyProfileData, "id">>>({
    name: "Muhammad Alwi",
    email: "jalcodeid@gmail.com",
    company: "PT Jalcode Solusi Digital",
    phone: "0888-0420-7761",
    logo: "",
    title: "Direktur",
    address: "",
    website: "",
    instagram: "",
    nib: "",
    npwp: "",
    ahu: "",
    bank_name: "",
    bank_account_name: "",
    bank_account_number: "",
  });
  const setProfileField = (key: keyof typeof profileData) => (e: React.ChangeEvent<HTMLInputElement>) => setProfileData((prev) => ({ ...prev, [key]: e.target.value }));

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
        // Kolom yang belum ada di respons (null/undefined) dijadikan string kosong agar input tetap terkontrol
        if (resultAgency.data) setProfileData((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(resultAgency.data).filter(([, v]) => typeof v === "string")) }));

        const resDashboard = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/dashboard-utama`);
        const resultDashboard = await resDashboard.json();
        if (resultDashboard.data?.categories) setCategories(resultDashboard.data.categories);
      } catch {
        console.error("Gagal menarik data inisialisasi");
      }
    };
    fetchInitData();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditAgency) return toast.error("Hanya Founder yang dapat mengubah profil agensi");
    const bankFields = [profileData.bank_name, profileData.bank_account_name, profileData.bank_account_number].map((v) => v.trim());
    if (bankFields.some(Boolean) && !bankFields.every(Boolean)) return toast.error("Lengkapi nama bank, nomor rekening, dan atas nama — atau kosongkan ketiganya");
    setIsSubmittingProfile(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/agency/`, { method: "PUT", body: JSON.stringify(profileData) });
      if (res.ok) {
        toast.success("Profil agensi tersimpan");
        mutate(AGENCY_KEY);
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
          {TABS.filter((t) => t.id !== "templates" || canManageTemplates).map(({ id, label, icon: Icon }) => {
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
            <SettingsCard title="Logo dokumen" description="Semua dokumen cetak (Invoice, Quotation, SPK, BAST) memakai logo resmi sesuai brand guide." aside={profileReadOnlyBadge}>
              <div className="flex items-center gap-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo/jalcode-horizontal-warna.svg" alt="Logo resmi Jalcode" className="h-14 w-auto" />
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <Info size={14} className="shrink-0" /> Logo tidak diunggah dari sini agar selalu sesuai brand guide.
                </p>
              </div>
            </SettingsCard>

            <SettingsCard
              title="Profil agensi"
              description="Data ini dipakai di kop surat, SPK, BAST, Quotation, dan Invoice."
              footer={
                canEditAgency && (
                  <Button type="submit" icon={Save} loading={isSubmittingProfile}>
                    {isSubmittingProfile ? "Menyimpan…" : "Simpan Perubahan"}
                  </Button>
                )
              }
            >
              <div className="space-y-6">
                <FieldGroup title="Identitas perusahaan">
                  <ProfileInput id="set-company" label="Nama badan usaha" value={profileData.company} onChange={setProfileField("company")} disabled={!canEditAgency} placeholder="PT Jalcode Solusi Digital" />
                  <ProfileInput id="set-address" label="Alamat kantor" value={profileData.address} onChange={setProfileField("address")} disabled={!canEditAgency} placeholder="Jl. Mannuruki No.13B Blok D3, Tamalate, Makassar 90223" />
                  <ProfileInput id="set-name" label="Nama penanda tangan" value={profileData.name} onChange={setProfileField("name")} disabled={!canEditAgency} placeholder="Muhammad Alwi" />
                  <ProfileInput id="set-title" label="Jabatan penanda tangan" value={profileData.title} onChange={setProfileField("title")} disabled={!canEditAgency} placeholder="Direktur" />
                </FieldGroup>
                <FieldGroup title="Kontak" hint="Tampil di kop surat semua dokumen.">
                  <ProfileInput id="set-phone" label="WhatsApp / telepon" inputMode="tel" value={profileData.phone} onChange={setProfileField("phone")} disabled={!canEditAgency} placeholder="0888-0420-7761" />
                  <ProfileInput id="set-email" label="Email" type="email" value={profileData.email} onChange={setProfileField("email")} disabled={!canEditAgency} />
                  <ProfileInput id="set-website" label="Website" value={profileData.website} onChange={setProfileField("website")} disabled={!canEditAgency} placeholder="jalcode.id" />
                  <ProfileInput id="set-instagram" label="Instagram" value={profileData.instagram} onChange={setProfileField("instagram")} disabled={!canEditAgency} placeholder="@jalcode.id" />
                </FieldGroup>
                <FieldGroup title="Legalitas" hint="Kosongkan bila belum ada — barisnya tidak akan dicetak.">
                  <ProfileInput id="set-nib" label="NIB" value={profileData.nib} onChange={setProfileField("nib")} disabled={!canEditAgency} />
                  <ProfileInput id="set-npwp" label="NPWP perusahaan" value={profileData.npwp} onChange={setProfileField("npwp")} disabled={!canEditAgency} />
                  <ProfileInput id="set-ahu" label="No. SK Kemenkumham (AHU)" value={profileData.ahu} onChange={setProfileField("ahu")} disabled={!canEditAgency} />
                </FieldGroup>
                <FieldGroup title="Rekening pembayaran" hint="Dipakai di Invoice dan Quotation. Bila kosong, dokumen memakai rekening BNI lama.">
                  <ProfileInput id="set-bank" label="Nama bank" value={profileData.bank_name} onChange={setProfileField("bank_name")} disabled={!canEditAgency} placeholder="Bank Mandiri" />
                  <ProfileInput id="set-bank-number" label="Nomor rekening" inputMode="numeric" value={profileData.bank_account_number} onChange={setProfileField("bank_account_number")} disabled={!canEditAgency} />
                  <ProfileInput id="set-bank-holder" label="Atas nama" value={profileData.bank_account_name} onChange={setProfileField("bank_account_name")} disabled={!canEditAgency} placeholder="PT Jalcode Solusi Digital" />
                </FieldGroup>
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

        {activeSubTab === "templates" && canManageTemplates && (
          <div className="animate-in">
            <SettingsCard
              title="Template tugas proyek"
              description="Daftar tugas standar per jenis proyek. Pakai dari panel detail proyek: tugas dibuat otomatis dengan tenggat dihitung dari tanggal mulai."
            >
              <TaskTemplateManager />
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
