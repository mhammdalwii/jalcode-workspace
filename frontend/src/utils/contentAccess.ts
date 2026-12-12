import type { ContentPlan } from "@/types";

/**
 * Hak Member atas konten (cermin aturan backend, controllers/access.go):
 * - edit: konten miliknya (pembuat atau PIC)
 * - hapus: konten miliknya yang belum disetujui (Ide / Ditolak)
 * Admin/Founder: semua.
 */
export function contentPermissions(content: ContentPlan, isAdmin: boolean, currentUserId: number | null) {
  if (isAdmin) return { canEdit: true, canDelete: true };
  const isOwner = currentUserId != null && (content.created_by_id === currentUserId || !!content.pics?.some((p) => p.id === currentUserId));
  return {
    canEdit: isOwner,
    canDelete: isOwner && (content.status === "Ide" || content.status === "Ditolak"),
  };
}
