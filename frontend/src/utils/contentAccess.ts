import type { ContentPlan } from "@/types";
import type { BadgeTone } from "@/components/ui/kit";

/** Tahap konten, berurutan sesuai alur kerja. `id` = nilai di database. */
export const CONTENT_STATUSES = [
  { id: "Ide", label: "Ide", dot: "bg-violet-500", hint: "Menunggu persetujuan Founder" },
  { id: "Drafting", label: "Produksi", dot: "bg-amber-500", hint: "Desain / naskah sedang dikerjakan" },
  { id: "Review", label: "Review", dot: "bg-blue-500", hint: "Menunggu dicek Admin" },
  { id: "Terjadwal", label: "Terjadwal", dot: "bg-indigo-500", hint: "Siap tayang sesuai jadwal" },
  { id: "Publish", label: "Published", dot: "bg-emerald-500", hint: "Sudah tayang" },
  { id: "Ditolak", label: "Ditolak", dot: "bg-red-500", hint: "Perlu diperbaiki & diajukan ulang" },
] as const;

export type ContentStatus = (typeof CONTENT_STATUSES)[number]["id"];

export const contentStatusLabel = (status: string) => CONTENT_STATUSES.find((s) => s.id === status)?.label ?? status;

export const PLATFORM_OPTIONS = ["Instagram", "TikTok", "LinkedIn", "YouTube", "Facebook", "Twitter", "Blog SEO"];

export const FORMAT_OPTIONS = ["Single post", "Carousel", "Reels / Video", "Story", "Artikel", "Thread"];

export const PILLAR_OPTIONS = [
  { value: "Edukasi", label: "Edukasi & Tips" },
  { value: "Portofolio Proyek", label: "Portofolio Proyek" },
  { value: "Hard Selling", label: "Hard Selling" },
  { value: "Behind the Scene", label: "Behind the Scene" },
  { value: "Artikel SEO", label: "Artikel SEO" },
];

export const PRIORITY_TONE: Record<string, BadgeTone> = { Tinggi: "red", Sedang: "yellow", Rendah: "green" };

const PLATFORM_TONE: Record<string, BadgeTone> = {
  instagram: "pink",
  tiktok: "gray",
  linkedin: "blue",
  youtube: "red",
  facebook: "indigo",
  twitter: "gray",
  "blog seo": "green",
};

export const platformTone = (platform: string): BadgeTone => PLATFORM_TONE[platform.toLowerCase()] ?? "blue";

export const platformsOf = (content: ContentPlan): string[] => (Array.isArray(content.platform) ? content.platform : content.platform ? [content.platform] : []).filter(Boolean);

/** Tanggal "YYYY-MM-DD" dari nilai API (tanpa pergeseran zona waktu). */
export const dateKey = (value?: string | null) => (value && !value.startsWith("0001-") ? value.slice(0, 10) : "");

export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Lewat jadwal tayang tapi belum Published (atau ditolak). */
export const isContentOverdue = (content: ContentPlan) => {
  const key = dateKey(content.publish_date);
  return !!key && key < todayKey() && content.status !== "Publish" && content.status !== "Ditolak";
};

export interface ContentViewer {
  isAdmin: boolean;
  isFounder: boolean;
  currentUserId: number | null;
}

export const isContentOwner = (content: ContentPlan, userId: number | null) =>
  userId != null && (content.created_by_id === userId || !!content.pics?.some((p) => p.id === userId));

/**
 * Hak atas satu konten. Cermin aturan backend (controllers/content_controller.go, checkContentTransition):
 * - Founder menyetujui/menolak ide; ide yang ditolak diajukan ulang oleh pemilik/Admin.
 * - PIC/pembuat: edit kontennya, ajukan review (Produksi → Review) atau tarik kembali.
 * - Admin/Founder: pindahkan tahap konten yang sudah disetujui.
 */
export function contentPermissions(content: ContentPlan, viewer: ContentViewer) {
  const { isAdmin, isFounder, currentUserId } = viewer;
  const isOwner = isContentOwner(content, currentUserId);
  const s = content.status;
  return {
    isOwner,
    canEdit: isAdmin || isOwner,
    canDelete: isAdmin || (isOwner && (s === "Ide" || s === "Ditolak")),
    canDecideIdea: isFounder && s === "Ide",
    canResubmit: (isAdmin || isOwner) && s === "Ditolak",
    canSubmitReview: isOwner && s === "Drafting",
    canWithdrawReview: isOwner && !isAdmin && s === "Review",
    /** Admin/Founder memindahkan tahap bebas (konten yang sudah disetujui). */
    canMove: isAdmin && s !== "Ide" && (s !== "Ditolak" || isFounder),
  };
}

/** Apakah perpindahan status ini diizinkan untuk pengguna (dipakai drag & drop). */
export function canMoveContent(content: ContentPlan, to: string, viewer: ContentViewer) {
  const from = content.status;
  if (from === to) return false;
  const p = contentPermissions(content, viewer);
  if (from === "Ide") return p.canDecideIdea;
  if (to === "Ide") return p.canResubmit;
  if (from === "Ditolak") return viewer.isFounder;
  if (viewer.isAdmin) return true;
  return (from === "Drafting" && to === "Review" && p.isOwner) || (from === "Review" && to === "Drafting" && p.isOwner);
}
