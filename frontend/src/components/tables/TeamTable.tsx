import { Check, Copy, KeyRound, Pencil, Trash2, Users } from "lucide-react";
import { Avatar, Badge, Button, EmptyState, IconButton, Modal, table, cn } from "@/components/ui/kit";
import { TeamMember } from "@/types";
import toast from "react-hot-toast";
import { useState } from "react";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { fetchWithAuth } from "@/utils/fetchApi";
import { isPrivilegedRole } from "@/utils/auth";

interface TeamTableProps {
  teams: TeamMember[];
  onEdit: (team: TeamMember) => void;
  onDelete: (id: number) => void;
  isAdmin: boolean;
  /** Founder mengelola semua akun & satu-satunya yang boleh menghapus anggota. */
  isFounder?: boolean;
  currentUserId?: number | null;
}

export default function TeamTable({ teams, onEdit, onDelete, isAdmin, isFounder = false, currentUserId = null }: TeamTableProps) {
  // 🚀 STATE UNTUK MODAL HAPUS
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);

  // 🚀 STATE UNTUK MODAL RESET PASSWORD
  const [resetModalData, setResetModalData] = useState<{ id: number | null; name: string }>({ id: null, name: "" });
  const [isResetting, setIsResetting] = useState(false);
  // Password sementara dari server: hanya ditampilkan sekali, tidak disimpan di mana pun
  const [tempPassword, setTempPassword] = useState<{ name: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const copyTempPassword = async () => {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Gagal menyalin, salin manual saja.");
    }
  };

  // Fungsi Eksekusi Reset Password (Dipanggil oleh Modal)
  const executeResetPassword = async () => {
    if (!resetModalData.id) return;

    setIsResetting(true);
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/teams/${resetModalData.id}/reset-password`, {
        method: "PUT",
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Gagal mereset password");

      setCopied(false);
      setTempPassword({ name: resetModalData.name, password: data.temporary_password });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mereset password");
    } finally {
      setIsResetting(false);
      setResetModalData({ id: null, name: "" }); // Tutup modal setelah selesai
    }
  };

  if (!teams || teams.length === 0) {
    return <EmptyState icon={Users} title="Belum ada anggota tim" description="Anggota yang ditambahkan atau cocok dengan pencarian akan tampil di sini." />;
  }

  return (
    <>
      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={table.th}>Anggota</th>
              <th className={table.th}>Peran</th>
              <th className={table.th}>Email</th>
              {isAdmin && <th className={`${table.th} text-right`}>Aksi</th>}
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {teams.map((t) => (
              <tr key={t.id} className={table.tr}>
                <td className={table.td}>
                  <div className="flex items-center gap-3">
                    <Avatar name={t.name} />
                    <span className="font-medium text-slate-900">{t.name}</span>
                  </div>
                </td>
                <td data-label="Peran" className={table.td}>
                  <Badge tone={t.role === "Admin" || t.role === "Founder" ? "purple" : "blue"}>{t.role}</Badge>
                </td>
                <td data-label="Email" className={cn(table.td, table.wide)}>
                  <a href={`mailto:${t.email}`} className="hover:text-primary hover:underline">
                    {t.email}
                  </a>
                </td>
                {isAdmin && (
                  <td className={cn(table.td, table.actionsCell)}>
                    <div className={table.actions}>
                      {(() => {
                        // Admin hanya mengelola anggota biasa (+ mengedit akunnya sendiri)
                        const isSelf = t.id === currentUserId;
                        const canManage = isFounder || !isPrivilegedRole(t.role);
                        if (!canManage && !isSelf) return <span className="text-xs text-slate-300">Khusus Founder</span>;
                        return (
                          <>
                            {canManage && !isSelf && <IconButton icon={KeyRound} label="Reset password" tone="warning" onClick={() => setResetModalData({ id: t.id, name: t.name })} />}
                            <IconButton icon={Pencil} label={isSelf ? "Edit akun saya" : "Edit anggota"} tone="primary" onClick={() => onEdit(t)} />
                            {isFounder && !isSelf && <IconButton icon={Trash2} label="Hapus anggota" tone="danger" onClick={() => setDeleteModalId(t.id)} />}
                          </>
                        );
                      })()}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 🚀 MODAL KONFIRMASI HAPUS ANGGOTA */}
      <ConfirmModal
        isOpen={deleteModalId !== null}
        title="Hapus anggota tim?"
        message="Apakah kamu yakin ingin menghapus anggota tim ini?"
        onClose={() => setDeleteModalId(null)}
        onConfirm={() => {
          if (deleteModalId !== null) {
            onDelete(deleteModalId);
            setDeleteModalId(null);
          }
        }}
      />

      {/* 🚀 MODAL KONFIRMASI RESET PASSWORD */}
      <ConfirmModal
        isOpen={resetModalData.id !== null}
        title="Reset password?"
        confirmText="Ya, reset"
        message={`Password ${resetModalData.name} akan diganti dengan password sementara acak dan sesi login-nya di semua perangkat akan dikeluarkan.`}
        isLoading={isResetting}
        onClose={() => setResetModalData({ id: null, name: "" })}
        onConfirm={executeResetPassword}
      />

      {/* Password sementara hasil reset: tampil sekali */}
      <Modal
        isOpen={tempPassword !== null}
        onClose={() => setTempPassword(null)}
        title="Password sementara"
        description={tempPassword ? `Berikan ke ${tempPassword.name} lewat jalur pribadi.` : undefined}
        icon={KeyRound}
        size="sm"
        confirmDiscard={false}
        footer={
          <Button variant="primary" onClick={() => setTempPassword(null)}>
            Selesai
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 pl-3">
            <code className="min-w-0 flex-1 select-all break-all font-mono text-base font-semibold tracking-wide text-slate-900">{tempPassword?.password}</code>
            <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copyTempPassword}>
              {copied ? "Tersalin" : "Salin"}
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            Password ini hanya ditampilkan sekali. Minta anggota segera menggantinya di menu <span className="font-medium text-slate-700">Pengaturan → Keamanan</span> setelah login.
          </p>
        </div>
      </Modal>
    </>
  );
}
