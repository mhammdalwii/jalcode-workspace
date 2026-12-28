/* eslint-disable @next/next/no-img-element */
import { useState, useRef } from "react";
import { Trash2, Plus, Briefcase, CalendarClock, Pencil, UserRound, Paperclip, FileText, Eye, Printer, FileSignature, ShieldCheck, ClipboardList, FolderKanban, Upload, ListChecks, LayoutTemplate, Save, Handshake, type LucideIcon } from "lucide-react";
import toast from "react-hot-toast";
import useSWR, { mutate as globalMutate } from "swr";
import { useReactToPrint } from "react-to-print";

import { fetchWithAuth } from "@/utils/fetchApi";
import { useSignatureRequests } from "@/utils/signatures";
import { QUOTATION_STATUS, useQuotations, type Quotation } from "@/utils/quotations";
import { Project, Task, Attachment, TaskStatus, TeamMember } from "@/types";
import TaskStatusSelect from "@/components/ui/TaskStatusSelect";
import { isTaskDueToday, isTaskOverdue, sortTasks, taskPermissions, taskStatus, tasksKey } from "@/utils/tasks";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Drawer, Badge, Button, IconButton, EmptyState, Avatar, statusTone, formatDate, rupiah, cn } from "@/components/ui/kit";
import dynamic from "next/dynamic";

// Modal dokumen & tanda tangan cukup berat (react-to-print, signature canvas, template PDF),
// jadi baru dimuat ketika benar-benar dibuka.
const QuotationModal = dynamic(() => import("@/components/ui/QuotationModal"), { ssr: false });
const SignatureRequestsModal = dynamic(() => import("./SignatureRequestsModal"), { ssr: false });
const SPKModal = dynamic(() => import("./SPKModal"), { ssr: false });
const ApplyTaskTemplateModal = dynamic(() => import("./ProjectTemplateModals").then((m) => m.ApplyTaskTemplateModal), { ssr: false });
const SaveAsTemplateModal = dynamic(() => import("./ProjectTemplateModals").then((m) => m.SaveAsTemplateModal), { ssr: false });
const BASTModal = dynamic(() => import("./BASTModal"), { ssr: false });
const RequirementModal = dynamic(() => import("./RequirementModal"), { ssr: false });
const TaskModal = dynamic(() => import("./TaskModal"), { ssr: false });


/** Sama dengan daftar yang diizinkan backend (middleware/security_middleware.go). */
const ALLOWED_UPLOAD_EXT = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".csv", ".txt", ".zip", ".rar", ".fig"];
interface ProjectDetailPanelProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  onRefresh: () => void;
  /** Admin/Founder: akses penuh termasuk dokumen klien (quotation, SPK, BAST). */
  isAdmin?: boolean;
  /** Untuk Member: hanya bisa mengubah task & lampiran jika ditugaskan di proyek ini. */
  currentUserId?: number | null;
  /** Founder: penanda tangan default BAST/Quotation (tanda tangan tersimpan dipasang otomatis). */
  isFounder?: boolean;
  /** Daftar anggota untuk memilih penanggung jawab tugas. */
  teams?: TeamMember[];
}

function SectionTitle({ icon: Icon, title, meta, action }: { icon: LucideIcon; title: string; meta?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Icon size={16} className="text-slate-400" />
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {meta}
      </div>
      {action}
    </div>
  );
}

function DocAction({ icon: Icon, title, description, tone, onClick }: { icon: LucideIcon; title: string; description: string; tone: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-start gap-3 rounded-xl border border-slate-200/70 bg-surface p-3 text-left shadow-sm transition hover:-translate-y-px hover:border-slate-300 hover:shadow-md active:scale-[0.99]"
    >
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", tone)}>
        <Icon size={17} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-800 group-hover:text-slate-900">{title}</span>
        <span className="mt-0.5 block text-xs leading-snug text-slate-500">{description}</span>
      </span>
    </button>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2 p-2" aria-busy="true" aria-label="Memuat">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-9 animate-pulse rounded-lg bg-slate-100" />
      ))}
    </div>
  );
}

const detailFetcher = async (url: string) => {
  const res = await fetchWithAuth(url);
  if (!res.ok) throw new Error("Gagal memuat detail proyek");
  return res.json();
};

export default function ProjectDetailPanel({ isOpen, onClose, project: baseProject, onRefresh: refreshDashboard, isAdmin = false, isFounder = false, currentUserId = null, teams = [] }: ProjectDetailPanelProps) {
  // Tugas & lampiran tidak lagi ikut di payload dashboard; diambil di sini hanya saat panel dibuka.
  const detailKey = isOpen && baseProject ? `${process.env.NEXT_PUBLIC_API_URL}/api/projects/${baseProject.id}` : null;
  const {
    data: detailRes,
    mutate: mutateDetail,
    isLoading: isDetailLoading,
  } = useSWR<{ data: Pick<Project, "tasks" | "attachments"> }>(detailKey, detailFetcher, {
    revalidateOnFocus: false,
    onError: () => toast.error("Gagal memuat tugas & lampiran proyek"),
  });

  // Data utama (judul, status, tim) tetap dari dashboard agar selalu sinkron; tugas & lampiran dari detail
  const project: Project | null = baseProject ? { ...baseProject, tasks: detailRes?.data?.tasks ?? [], attachments: detailRes?.data?.attachments ?? [] } : null;

  const onRefresh = () => {
    void mutateDetail();
    refreshDashboard();
  };

  // Daftar tugas lintas proyek (menu Tugas) ikut diperbarui setelah perubahan di panel ini
  const refreshTasks = () => {
    void mutateDetail();
    void globalMutate(tasksKey());
  };

  const [taskModal, setTaskModal] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const spkPrintRef = useRef<HTMLDivElement>(null);
  const [isQuotationModalOpen, setIsQuotationModalOpen] = useState(false);
  // Penawaran tersimpan yang sedang dibuka (null = penawaran baru)
  const [openQuotation, setOpenQuotation] = useState<Quotation | null>(null);
  const { quotations } = useQuotations({ project_id: baseProject?.id }, isOpen && isAdmin && !!baseProject);
  const [templateModal, setTemplateModal] = useState<"apply" | "save" | null>(null);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  // Member hanya menerima dokumen yang ia tanda tangani sebagai pihak Jalcode
  const signatures = useSignatureRequests(isOpen ? baseProject?.id : null);
  const [isSPKModalOpen, setIsSPKModalOpen] = useState(false);
  const [isBASTModalOpen, setIsBASTModalOpen] = useState(false);
  const [isRequirementModalOpen, setIsRequirementModalOpen] = useState(false);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handlePrintSPK = useReactToPrint({
    contentRef: spkPrintRef,
    documentTitle: `SPK_${project?.title?.replace(/\s+/g, "_")}`,
  });

  // STATE UNTUK KONTROL MODAL HAPUS
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    type: "task" | "attachment" | null;
    id: number | null;
  }>({ isOpen: false, type: null, id: null });
  const [isDeleting, setIsDeleting] = useState(false);

  if (!isOpen || !project) return null;

  // --- FUNGSI TUGAS ---
  const changeTaskStatus = async (task: Task, status: TaskStatus) => {
    // Update optimistis: status langsung berubah tanpa menunggu server
    void mutateDetail(
      (current) =>
        current
          ? { ...current, data: { ...current.data, tasks: (current.data.tasks ?? []).map((t) => (t.id === task.id ? { ...t, status, is_done: status === "done" } : t)) } }
          : current,
      { revalidate: false },
    );
    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/tasks/${task.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal mengubah status tugas");
      }
      if (status === "review") toast.success("Ditandai perlu dicek. Pemberi tugas akan mengonfirmasi.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status tugas");
    } finally {
      refreshTasks();
    }
  };

  // --- FUNGSI ATTACHMENT (UPLOAD FILE) ---
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // VALIDASI LAPIS 1 (Maksimal 5 MB)
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (!ALLOWED_UPLOAD_EXT.includes(ext)) {
      toast.error("Tipe file tidak diizinkan. Gunakan PDF, gambar, dokumen Office, CSV/TXT, atau ZIP.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    const MAX_FILE_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      toast.error("Ukuran file terlalu besar! Maksimal 5 MB.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploading(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${project.id}/attachments`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Gagal mengunggah file");
      }

      toast.success("File berhasil dilampirkan!");
      onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah file");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // FUNGSI EKSEKUSI HAPUS (GABUNGAN UNTUK TUGAS & LAMPIRAN)
  const executeDelete = async () => {
    if (!deleteModal.id || !deleteModal.type) return;

    setIsDeleting(true);
    try {
      if (deleteModal.type === "task") {
        const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/tasks/${deleteModal.id}`, { method: "DELETE" });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Gagal menghapus tugas");
        }
        toast.success("Tugas berhasil dihapus");
        void globalMutate(tasksKey());
      } else if (deleteModal.type === "attachment") {
        await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/attachments/${deleteModal.id}`, { method: "DELETE" });
        toast.success("Lampiran berhasil dihapus");
      }
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Gagal menghapus ${deleteModal.type === "task" ? "tugas" : "lampiran"}`);
    } finally {
      setIsDeleting(false);
      setDeleteModal({ isOpen: false, type: null, id: null }); // Tutup modal
    }
  };

  // --- KALKULASI PROGRES ---
  const totalTasks = project.tasks?.length || 0;
  const completedTasks = project.tasks?.filter((t) => taskStatus(t) === "done").length || 0;
  const progressPercent = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
  const reviewCount = project.tasks?.filter((t) => taskStatus(t) === "review").length || 0;

  // Member hanya bisa mengubah proyek yang ia tangani (backend juga memeriksa)
  const isProjectMember = !!project.team_members?.some((m) => m.id === currentUserId);
  const canEdit = isAdmin || isProjectMember;

  // Ringkasan status tanda tangan untuk kartu dokumen
  const needsMySignature = signatures.requests.filter((r) => r.issuer_id === currentUserId && !r.issuer_signature && r.status !== "cancelled").length;
  const waitingClient = signatures.requests.filter((r) => r.status === "pending").length;
  const hasSignatureDocs = signatures.requests.length > 0;
  const signatureSummary =
    needsMySignature > 0 ? `${needsMySignature} menunggu tanda tangan Anda` : waitingClient > 0 ? `${waitingClient} menunggu klien` : hasSignatureDocs ? "Status SPK & BAST klien" : "Kirim SPK/BAST via link";

  const allDocActions: { icon: LucideIcon; title: string; description: string; tone: string; onClick: () => void; adminOnly?: boolean }[] = [
    { icon: ClipboardList, title: "Analisis Kebutuhan", description: "Dokumen requirement proyek", tone: "bg-violet-50 text-violet-600", onClick: () => setIsRequirementModalOpen(true) },
    { icon: FileText, title: "Buat Quotation", description: "Penawaran harga untuk klien", tone: "bg-primary/[0.07] text-primary", onClick: () => {
        setOpenQuotation(null);
        setIsQuotationModalOpen(true);
      },
      adminOnly: true,
    },
    { icon: Printer, title: "Cetak SPK", description: "Surat perintah kerja", tone: "bg-slate-100 text-slate-700", onClick: () => setIsSPKModalOpen(true), adminOnly: true },
    { icon: ShieldCheck, title: "Serah Terima (BAST)", description: "Berita acara serah terima", tone: "bg-amber-50 text-amber-600", onClick: () => setIsBASTModalOpen(true), adminOnly: true },
    { icon: FileSignature, title: "Tanda tangan dokumen", description: signatureSummary, tone: needsMySignature > 0 ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600", onClick: () => setIsSignatureModalOpen(true), adminOnly: !hasSignatureDocs },
  ];
  const docActions = allDocActions.filter((a) => !a.adminOnly || isAdmin);

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        width="xl"
        // Kunci Esc/klik latar selama ada modal anak terbuka agar panel tidak ikut tertutup.
        locked={deleteModal.isOpen || taskModal.open || !!templateModal || isQuotationModalOpen || isRequirementModalOpen || isSignatureModalOpen || isSPKModalOpen || isBASTModalOpen}
        icon={FolderKanban}
        title={project.title}
        description={
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {project.status && (
              <Badge tone={statusTone(project.status)} dot>
                {project.status}
              </Badge>
            )}
            {project.category && <Badge tone="indigo">{project.category}</Badge>}
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Briefcase size={13} className="text-slate-400" />
              {project.client?.company || "Proyek Internal"}
            </span>
          </div>
        }
        bodyClassName="space-y-8 bg-slate-50/40"
      >
        {/* --- BAGIAN 1: DOKUMEN --- */}
        <section>
          <SectionTitle icon={FileText} title="Dokumen" />
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {docActions.map((a) => (
              <DocAction key={a.title} {...a} />
            ))}
          </div>
          {isAdmin && quotations.length > 0 && (
            <div className="mt-3 rounded-2xl border border-slate-200/70 bg-surface p-3 shadow-sm">
              <p className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-500">
                <Handshake size={14} /> Penawaran tersimpan
              </p>
              <ul className="divide-y divide-slate-100">
                {quotations.map((q) => (
                  <li key={q.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenQuotation(q);
                        setIsQuotationModalOpen(true);
                      }}
                      className="flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left transition hover:bg-slate-50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{q.number}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {q.service || "Penawaran"} · {rupiah(q.total)}
                        </span>
                      </span>
                      <Badge tone={QUOTATION_STATUS[q.status].tone}>{QUOTATION_STATUS[q.status].label}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* --- BAGIAN 2: TUGAS --- */}
        <section>
          <SectionTitle
            icon={ListChecks}
            title="Tugas"
            meta={
              <span className="text-xs font-medium text-slate-500">
                {completedTasks}/{totalTasks} selesai
                {reviewCount > 0 && <span className="ml-1.5 font-semibold text-amber-600">· {reviewCount} perlu dicek</span>}
              </span>
            }
            action={
              canEdit ? (
                <div className="flex flex-wrap justify-end gap-1.5">
                  {isAdmin && (
                    <>
                      {totalTasks > 0 && <IconButton icon={Save} label="Simpan tugas proyek ini jadi template" onClick={() => setTemplateModal("save")} />}
                      <Button variant="ghost" size="sm" icon={LayoutTemplate} onClick={() => setTemplateModal("apply")}>
                        Pakai template
                      </Button>
                    </>
                  )}
                  <Button variant="secondary" size="sm" icon={Plus} onClick={() => setTaskModal({ open: true, task: null })}>
                    Tugas baru
                  </Button>
                </div>
              ) : undefined
            }
          />

          <div className="rounded-2xl border border-slate-200/70 bg-surface p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div className={cn("h-full rounded-full transition-all duration-500", progressPercent === 100 ? "bg-emerald-500" : "bg-primary")} style={{ width: `${progressPercent}%` }} />
              </div>
              <span className="text-xs font-semibold tabular-nums text-slate-600">{progressPercent}%</span>
            </div>

            {!canEdit && <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">Hanya tim proyek dan Admin yang dapat menambah tugas. Tugas yang ditugaskan ke kamu tetap bisa kamu perbarui statusnya.</p>}

            {isDetailLoading ? (
              <ListSkeleton rows={3} />
            ) : project.tasks && project.tasks.length > 0 ? (
              <ul className="-mx-1 divide-y divide-slate-100">
                {sortTasks(project.tasks).map((task) => {
                  const status = taskStatus(task);
                  const perms = taskPermissions(task, { isAdmin, currentUserId, isProjectMember });
                  const overdue = isTaskOverdue(task);
                  const dueToday = isTaskDueToday(task);
                  return (
                    <li key={task.id} className="group flex flex-col gap-2 px-1 py-3 sm:flex-row sm:items-start sm:gap-3">
                      <div className="min-w-0 flex-1">
                        <p className={cn("text-sm font-medium", status === "done" ? "text-slate-400 line-through" : "text-slate-800")}>{task.title}</p>
                        {task.description && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-xs text-slate-500">{task.description}</p>}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            {task.assignee ? (
                              <>
                                <Avatar name={task.assignee.name} size="xs" />
                                <span className={cn(task.assignee_id === currentUserId && "font-semibold text-slate-700")}>{task.assignee_id === currentUserId ? "Kamu" : task.assignee.name}</span>
                              </>
                            ) : (
                              <>
                                <UserRound size={13} className="text-slate-400" /> Belum ditugaskan
                              </>
                            )}
                          </span>
                          {task.due_date && (
                            <span className={cn("inline-flex items-center gap-1", overdue ? "font-semibold text-red-600" : dueToday ? "font-semibold text-amber-600" : "")}>
                              <CalendarClock size={13} />
                              {overdue ? "Terlambat · " : dueToday ? "Hari ini · " : ""}
                              {formatDate(task.due_date, { day: "numeric", month: "short" })}
                            </span>
                          )}
                          {task.created_by && <span className="text-slate-400">dari {task.created_by_id === currentUserId ? "kamu" : task.created_by.name}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 sm:pt-0.5">
                        <TaskStatusSelect
                          id={`panel-task-${task.id}`}
                          value={status}
                          taskTitle={task.title}
                          canUpdate={perms.canUpdateStatus}
                          canConfirm={perms.canConfirm}
                          onChange={(next) => changeTaskStatus(task, next)}
                        />
                        {perms.canManage && (
                          <div className="flex opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                            <IconButton icon={Pencil} label="Edit tugas" tone="primary" size={14} onClick={() => setTaskModal({ open: true, task })} />
                            <IconButton icon={Trash2} label="Hapus tugas" tone="danger" size={14} onClick={() => setDeleteModal({ isOpen: true, type: "task", id: task.id })} />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                icon={ListChecks}
                title="Belum ada tugas"
                description={canEdit ? "Buat tugas, tugaskan ke anggota tim, lalu pantau progresnya di sini." : "Tugas proyek akan tampil di sini."}
                className="py-8"
                action={
                  canEdit ? (
                    <Button size="sm" icon={Plus} onClick={() => setTaskModal({ open: true, task: null })}>
                      Tugas baru
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>
        </section>

        {/* --- BAGIAN 3: LAMPIRAN FILE --- */}
        <section>
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept={ALLOWED_UPLOAD_EXT.join(",")} className="hidden" />
          <SectionTitle
            icon={Paperclip}
            title="Lampiran"
            meta={project.attachments && project.attachments.length > 0 ? <span className="text-xs font-medium text-slate-500">{project.attachments.length} file</span> : undefined}
            action={
              canEdit ? (
                <Button variant="secondary" size="sm" icon={Upload} loading={isUploading} onClick={() => fileInputRef.current?.click()}>
                  {isUploading ? "Mengunggah…" : "Upload File"}
                </Button>
              ) : undefined
            }
          />

          <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-surface shadow-sm">
            {isDetailLoading ? (
              <ListSkeleton rows={2} />
            ) : project.attachments && project.attachments.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {project.attachments.map((file: Attachment) => {
                  const isImage = file.file_type.match(/\.(jpeg|jpg|gif|png|webp)$/i);

                  return (
                    <li key={file.id} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50/70">
                      {isImage ? (
                        <a href={file.file_url} target="_blank" rel="noopener noreferrer" className="block shrink-0" title="Lihat Gambar Penuh">
                          <img src={file.file_url} alt={file.file_name} className="h-10 w-10 rounded-lg border border-slate-200 object-cover transition hover:opacity-80" />
                        </a>
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/[0.07] text-primary">
                          <FileText size={18} />
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800" title={file.file_name}>
                          {file.file_name}
                        </p>
                        <p className="text-xs uppercase text-slate-400">{file.file_type.replace(".", "")}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <a
                          href={file.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={isImage ? "Lihat Penuh" : "Baca Dokumen"}
                          title={isImage ? "Lihat Penuh" : "Baca Dokumen"}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-primary/[0.07] hover:text-primary"
                        >
                          <Eye size={16} />
                        </a>
                        {/* TOMBOL HAPUS LAMPIRAN */}
                        {canEdit && <IconButton icon={Trash2} label="Hapus lampiran" tone="danger" onClick={() => setDeleteModal({ isOpen: true, type: "attachment", id: file.id })} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={Paperclip} title="Belum ada lampiran" description="Unggah dokumen atau gambar pendukung (maks. 5 MB)." className="py-10" />
            )}
          </div>
        </section>
      </Drawer>

      {/* MODAL KONFIRMASI & QUOTATION */}
      <ConfirmModal
        isOpen={deleteModal.isOpen}
        title={deleteModal.type === "task" ? "Hapus Tugas?" : "Hapus Lampiran?"}
        message={deleteModal.type === "task" ? "Apakah kamu yakin ingin menghapus tugas ini? Aksi ini tidak dapat dibatalkan." : "Apakah kamu yakin ingin menghapus file ini secara permanen dari server?"}
        isLoading={isDeleting}
        onClose={() => setDeleteModal({ isOpen: false, type: null, id: null })}
        onConfirm={executeDelete}
      />

      {isQuotationModalOpen && (
        <QuotationModal
          isOpen
          onClose={() => {
            setIsQuotationModalOpen(false);
            setOpenQuotation(null);
          }}
          project={project}
          isFounder={isFounder}
          quotation={openQuotation}
          onSaved={setOpenQuotation}
        />
      )}
      {templateModal === "apply" && (
        <ApplyTaskTemplateModal project={project} members={project.team_members?.length ? project.team_members : teams} onClose={() => setTemplateModal(null)} onApplied={refreshTasks} />
      )}
      {templateModal === "save" && <SaveAsTemplateModal project={project} onClose={() => setTemplateModal(null)} />}
      {taskModal.open && (
        <TaskModal
          isOpen
          onClose={() => setTaskModal({ open: false, task: null })}
          onSaved={refreshTasks}
          task={taskModal.task}
          fixedProject={project}
          teams={teams}
        />
      )}
      {isRequirementModalOpen && <RequirementModal isOpen onClose={() => setIsRequirementModalOpen(false)} project={project} onRefresh={onRefresh} />}
      {isSignatureModalOpen && (
        <SignatureRequestsModal
          isOpen
          onClose={() => setIsSignatureModalOpen(false)}
          project={project}
          isAdmin={isAdmin}
          currentUserId={currentUserId}
          requests={signatures.requests}
          isLoading={signatures.isLoading}
          onChanged={() => void signatures.mutate()}
        />
      )}
      {isSPKModalOpen && <SPKModal isOpen onClose={() => setIsSPKModalOpen(false)} project={project} currentUserId={currentUserId} isFounder={isFounder} onRequested={() => void signatures.mutate()} onInvoicesCreated={refreshDashboard} />}
      {isBASTModalOpen && <BASTModal isOpen onClose={() => setIsBASTModalOpen(false)} project={project} isFounder={isFounder} onRequested={() => void signatures.mutate()} />}
    </>
  );
}
