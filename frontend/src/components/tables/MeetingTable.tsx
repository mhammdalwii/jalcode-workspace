import { useState } from "react";
import { Trash2, CalendarDays, Check, Users, Pencil } from "lucide-react";
import { MeetingNote } from "@/types";
import Pagination from "@/components/ui/Pagination";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Avatar, Badge, EmptyState, IconButton, cn, formatDate, table } from "@/components/ui/kit";

interface MeetingTableProps {
  meetings: MeetingNote[];
  onDelete: (id: number) => void;
  onEdit: (meeting: MeetingNote) => void; // 🚀 BARU
  onToggleAction: (actionId: number) => void;
  isAdmin: boolean;
  /** Member boleh mencentang action item yang PIC-nya dia sendiri. */
  currentUserId?: number | null;
}

export default function MeetingTable({ meetings, onDelete, onEdit, onToggleAction, isAdmin, currentUserId = null }: MeetingTableProps) {
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 5;

  const totalPages = Math.ceil(meetings.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const currentMeetings = meetings.slice(startIndex, endIndex);

  return (
    <>
      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={cn(table.th, "w-[25%]")}>Topik & Tanggal</th>
              <th className={cn(table.th, "w-[35%]")}>Catatan Rapat</th>
              <th className={cn(table.th, "w-[30%]")}>Action Items (Tugas)</th>
              {isAdmin && <th className={cn(table.th, "text-right")}>Aksi</th>}
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {meetings.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 4 : 3}>
                  <EmptyState icon={Users} title="Belum ada catatan rapat" description="Notulen rapat beserta tugas turunannya akan tampil di sini." />
                </td>
              </tr>
            ) : (
              currentMeetings.map((meeting) => {
                const items = meeting.action_items ?? [];
                const doneCount = items.filter((i) => i.is_done).length;

                return (
                  <tr key={meeting.id} className={cn(table.tr, "align-top")}>
                    <td className={cn(table.td, "align-top")}>
                      <p className="font-semibold leading-snug text-slate-900">{meeting.title}</p>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <CalendarDays size={13} className="text-slate-400" />
                        {formatDate(meeting.date, { day: "numeric", month: "long", year: "numeric" })}
                      </div>
                      <div className="mt-2">{meeting.project_id ? <Badge tone="blue">Rapat Proyek Klien</Badge> : <Badge tone="purple">Rapat Internal</Badge>}</div>
                    </td>

                    <td data-label="Catatan rapat" className={cn(table.td, "align-top", table.wide)}>
                      {meeting.notes ? (
                        <div className="max-h-32 overflow-y-auto whitespace-pre-line rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-600">{meeting.notes}</div>
                      ) : (
                        <span className="text-xs italic text-slate-400">Tidak ada catatan</span>
                      )}
                    </td>

                    <td data-label="Action items" className={cn(table.td, "align-top", table.wide)}>
                      {items.length > 0 ? (
                        <div>
                          <p className="mb-2 text-[11px] font-medium tabular-nums text-slate-400">
                            {doneCount}/{items.length} selesai
                          </p>
                          <ul className="space-y-2.5">
                            {items.map((item) => (
                              <li key={item.id} className="flex items-start gap-2.5">
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={!!item.is_done}
                                  aria-label={item.is_done ? `Tandai belum selesai: ${item.task}` : `Tandai selesai: ${item.task}`}
                                  title={item.is_done ? "Tandai belum selesai" : "Tandai selesai"}
                                  onClick={() => onToggleAction(item.id!)}
                                  disabled={!isAdmin && !item.pics?.some((p) => p.id === currentUserId)}
                                  className={cn(
                                    "mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition disabled:cursor-default",
                                    item.is_done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 bg-surface enabled:hover:border-primary",
                                  )}
                                >
                                  {item.is_done && <Check size={11} strokeWidth={3} />}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <span className={cn("block text-xs font-medium leading-snug", item.is_done ? "text-slate-400 line-through" : "text-slate-700")}>{item.task}</span>
                                  {/* 🚀 Mapping Banyak PIC */}
                                  <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-1">
                                    {item.pics && item.pics.length > 0 ? (
                                      item.pics.map((p) => (
                                        <span key={p.id} className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                          <Avatar name={p.name} size="xs" />
                                          {p.name}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-[11px] font-medium text-slate-400">TBA</span>
                                    )}
                                  </div>
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <span className="text-xs italic text-slate-400">Tidak ada tugas turunan</span>
                      )}
                    </td>

                    {isAdmin && (
                      <td className={cn(table.td, "align-top", table.actionsCell)}>
                        <div className={table.actions}>
                          <IconButton icon={Pencil} label="Edit rapat" tone="primary" onClick={() => onEdit(meeting)} />
                          <IconButton icon={Trash2} label="Hapus rapat" tone="danger" onClick={() => setDeleteModalId(meeting.id!)} />
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={meetings.length} startIndex={startIndex} endIndex={endIndex} onPageChange={setCurrentPage} />

      <ConfirmModal
        isOpen={deleteModalId !== null}
        title="Hapus Jurnal Rapat?"
        message="Yakin ingin menghapus catatan rapat ini beserta seluruh tugas turunannya secara permanen?"
        onClose={() => setDeleteModalId(null)}
        onConfirm={() => {
          if (deleteModalId !== null) {
            onDelete(deleteModalId);
            setDeleteModalId(null);
          }
        }}
      />
    </>
  );
}
