import { useState, useEffect, useCallback } from "react";
import { Shield, Plus, Copy, Eye, EyeOff, Trash2, ExternalLink, Key, Calendar, Lock, X, StickyNote } from "lucide-react";
import toast from "react-hot-toast";
import { Credential, Client } from "@/types";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Drawer, Button, IconButton, Field, Badge, EmptyState, inputClass, selectClass, formatDate } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";

interface CredentialPanelProps {
  isOpen: boolean;
  onClose: () => void;
  client: Client | null;
}

const EMPTY_FORM = { type: "cPanel", url: "", username: "", password: "", expiry_date: "", notes: "" };

export default function CredentialPanel({ isOpen, onClose, client }: CredentialPanelProps) {
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);

  // State untuk melacak password mana saja yang sedang di-Unmask (dilihat)
  const [visiblePasswords, setVisiblePasswords] = useState<number[]>([]);

  // State untuk konfirmasi hapus
  const [credToDelete, setCredToDelete] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // State untuk form tambah baru
  const [formData, setFormData] = useState(EMPTY_FORM);

  const clientId = client?.id;

  const fetchCredentials = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/clients/${clientId}/credentials`);
      if (!res.ok) throw new Error("Gagal memuat brankas");
      const data = await res.json();
      setCredentials(data.data || []);
    } catch {
      toast.error("Gagal memuat kredensial klien");
    } finally {
      setIsLoading(false);
    }
  }, [clientId]);

  // Tarik data saat panel dibuka
  useEffect(() => {
    if (isOpen && client) {
      fetchCredentials();
      setIsFormOpen(false); // Tutup form jika pindah klien
      setVisiblePasswords([]); // Sembunyikan semua password
    }
  }, [isOpen, client, fetchCredentials]);

  const handleAddCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/clients/${client?.id}/credentials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!res.ok) throw new Error("Gagal menyimpan ke brankas");

      toast.success("Kredensial berhasil diamankan! 🔒");
      setFormData(EMPTY_FORM);
      setIsFormOpen(false);
      fetchCredentials();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan ke brankas");
    } finally {
      setIsLoading(false);
    }
  };

  const executeDelete = async () => {
    if (credToDelete === null) return;
    setIsDeleting(true);
    try {
      await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/credentials/${credToDelete}`, {
        method: "DELETE",
      });
      toast.success("Akses dihapus");
      fetchCredentials();
    } catch {
      toast.error("Gagal menghapus akses");
    } finally {
      setIsDeleting(false);
      setCredToDelete(null);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} disalin!`, { icon: "📋" });
  };

  const togglePasswordVisibility = (id: number) => {
    setVisiblePasswords((prev) => (prev.includes(id) ? prev.filter((pid) => pid !== id) : [...prev, id]));
  };

  if (!isOpen || !client) return null;

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        width="lg"
        locked={credToDelete !== null}
        icon={Shield}
        title="Brankas Klien"
        description={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {client.company}
            <span className="text-slate-300">•</span>
            <span className="inline-flex items-center gap-1 text-emerald-600">
              <Lock size={12} /> Terenkripsi AES-256
            </span>
          </span>
        }
        headerActions={
          !isFormOpen && (
            <Button size="sm" icon={Plus} onClick={() => setIsFormOpen(true)} className="mt-0.5">
              Tambah Akses
            </Button>
          )
        }
        bodyClassName="space-y-4 bg-slate-50/40"
      >
        {/* FORM TAMBAH BARU */}
        {isFormOpen && (
          <form onSubmit={handleAddCredential} className="space-y-4 rounded-2xl border border-slate-200/70 bg-surface p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/[0.07] text-primary">
                  <Key size={14} />
                </span>
                Akses Baru
              </h3>
              <IconButton icon={X} label="Tutup form" onClick={() => setIsFormOpen(false)} />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Tipe akses" htmlFor="cred-type" required>
                <select id="cred-type" required value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value })} className={selectClass()}>
                  <option value="cPanel">cPanel</option>
                  <option value="WordPress">WordPress</option>
                  <option value="FTP">FTP / SSH</option>
                  <option value="Database">Database</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </Field>
              <Field label="Tenggat hosting" htmlFor="cred-expiry" hint="Opsional">
                <input id="cred-expiry" type="date" value={formData.expiry_date} onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })} className={inputClass()} />
              </Field>
            </div>

            <Field label="URL login" htmlFor="cred-url" hint="Opsional">
              <input id="cred-url" type="url" placeholder="https://…" value={formData.url} onChange={(e) => setFormData({ ...formData, url: e.target.value })} className={inputClass()} />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Username" htmlFor="cred-username" required>
                <input id="cred-username" type="text" required autoComplete="off" value={formData.username} onChange={(e) => setFormData({ ...formData, username: e.target.value })} className={inputClass()} />
              </Field>
              <Field label="Password" htmlFor="cred-password" required>
                <input id="cred-password" type="text" required autoComplete="off" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} className={`${inputClass()} font-mono`} />
              </Field>
            </div>

            <Field label="Catatan" htmlFor="cred-notes">
              <input id="cred-notes" type="text" placeholder="Misal: Port 2083" value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className={inputClass()} />
            </Field>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setIsFormOpen(false)}>
                Batal
              </Button>
              <Button type="submit" icon={Lock} loading={isLoading}>
                {isLoading ? "Mengamankan…" : "Simpan ke Brankas"}
              </Button>
            </div>
          </form>
        )}

        {/* DAFTAR KREDENSIAL */}
        {credentials.length === 0 && !isFormOpen && (
          <EmptyState
            icon={Shield}
            title="Brankas masih kosong"
            description="Belum ada kredensial yang disimpan untuk klien ini."
            action={
              <Button variant="secondary" icon={Plus} onClick={() => setIsFormOpen(true)}>
                Tambah Akses Baru
              </Button>
            }
          />
        )}

        {credentials.map((cred) => {
          const isVisible = visiblePasswords.includes(cred.id);
          const hasExpiry = !!cred.expiry_date && cred.expiry_date !== "0001-01-01T00:00:00Z";
          return (
            <div key={cred.id} className="overflow-hidden rounded-2xl border border-slate-200/70 bg-surface shadow-sm">
              {/* Card Header */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Badge tone="green">{cred.type}</Badge>
                  {cred.url && (
                    <a href={cred.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 truncate text-xs text-slate-500 transition hover:text-primary" title="Buka URL">
                      <ExternalLink size={12} className="shrink-0" />
                      <span className="truncate">{cred.url.replace(/^https?:\/\//, "")}</span>
                    </a>
                  )}
                </div>
                <IconButton icon={Trash2} label="Hapus akses" tone="danger" onClick={() => setCredToDelete(cred.id)} />
              </div>

              {/* Card Body */}
              <div className="space-y-2 p-4">
                {/* Username */}
                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                  <div className="min-w-0">
                    <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">Username</span>
                    <span className="block truncate font-mono text-sm text-slate-800">{cred.username}</span>
                  </div>
                  <IconButton icon={Copy} label="Salin username" tone="primary" onClick={() => copyToClipboard(cred.username, "Username")} />
                </div>

                {/* Password */}
                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">Password</span>
                    <span className="block truncate font-mono text-sm text-slate-800">{isVisible ? cred.password : "••••••••••••"}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <IconButton icon={isVisible ? EyeOff : Eye} label={isVisible ? "Sembunyikan password" : "Tampilkan password"} onClick={() => togglePasswordVisibility(cred.id)} />
                    <IconButton icon={Copy} label="Salin password" tone="primary" onClick={() => copyToClipboard(cred.password, "Password")} />
                  </div>
                </div>

                {/* Footer / Notes / Expiry */}
                {(cred.notes || hasExpiry) && (
                  <div className="flex items-center justify-between gap-2 pt-1.5">
                    {cred.notes ? (
                      <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500" title={cred.notes}>
                        <StickyNote size={12} className="shrink-0 text-slate-400" />
                        <span className="truncate">{cred.notes}</span>
                      </span>
                    ) : (
                      <span />
                    )}

                    {hasExpiry && (
                      <Badge tone="yellow" className="gap-1">
                        <Calendar size={12} />
                        {formatDate(cred.expiry_date)}
                      </Badge>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </Drawer>

      <ConfirmModal
        isOpen={credToDelete !== null}
        onClose={() => setCredToDelete(null)}
        onConfirm={executeDelete}
        title="Hapus Akses?"
        message="Hapus akses ini permanen? Kredensial tidak dapat dipulihkan setelah dihapus."
        isLoading={isDeleting}
      />
    </>
  );
}
