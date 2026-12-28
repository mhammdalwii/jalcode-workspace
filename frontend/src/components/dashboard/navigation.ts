import { Wallet, Briefcase, Building2, CalendarRange, ClipboardCheck, GraduationCap, Handshake, LayoutDashboard, ListChecks, Receipt, Settings, Tags, Users, type LucideIcon } from "lucide-react";

export type TabId = "dashboard" | "projects" | "tasks" | "finance" | "quotations" | "invoices" | "pricelist" | "teams" | "clients" | "mentees" | "contents" | "meetings" | "settings";

export interface NavItem {
  id: TabId;
  slug: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Memuat chunk fitur lebih awal saat menu di-hover, agar perpindahan tab terasa instan. */
  preload?: () => Promise<unknown>;
  /** Hanya untuk Admin/Founder (backend juga menolak akses Member). */
  adminOnly?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Ringkasan",
    items: [
      {
        id: "dashboard",
        slug: "",
        label: "Overview",
        description: "Ringkasan kondisi proyek, keuangan, dan tim hari ini.",
        icon: LayoutDashboard,
        preload: () => import("@/components/dashboard/DashboardOverview"),
      },
    ],
  },
  {
    label: "Pekerjaan",
    items: [
      {
        id: "projects",
        slug: "data-proyek",
        label: "Data Proyek",
        description: "Pantau progres proyek klien dari antrean hingga selesai.",
        icon: Briefcase,
        preload: () => Promise.all([import("@/components/tables/ProjectKanban"), import("@/components/tables/ProjectTable")]),
      },
      {
        id: "tasks",
        slug: "tugas",
        label: "Tugas Tim",
        description: "Tugaskan pekerjaan, pantau progres, dan konfirmasi yang sudah jadi.",
        icon: ListChecks,
        preload: () => import("@/components/tables/TaskBoard"),
      },
      {
        id: "contents",
        slug: "kalender-konten",
        label: "Kalender Konten",
        description: "Rencanakan, review, dan publikasikan konten pemasaran.",
        icon: CalendarRange,
        preload: () => Promise.all([import("@/components/tables/ContentListTable"), import("@/components/tables/ContentKanban")]),
      },
      {
        id: "meetings",
        slug: "jurnal-rapat",
        label: "Jurnal Rapat",
        description: "Catatan rapat dan daftar tugas tindak lanjut tim.",
        icon: ClipboardCheck,
        preload: () => import("@/components/tables/MeetingTable"),
      },
    ],
  },
  {
    label: "Keuangan",
    items: [
      {
        id: "finance",
        slug: "keuangan",
        label: "Kas & Laba",
        description: "Saldo rekening, uang masuk & keluar, untung, dan komisi tim.",
        icon: Wallet,
        preload: () => import("@/components/finance/FinanceView"),
        adminOnly: true,
      },
      {
        id: "quotations",
        slug: "penawaran",
        label: "Penawaran",
        description: "Pipeline quotation: terkirim, negosiasi, diterima, atau ditolak klien.",
        icon: Handshake,
        preload: () => import("@/components/quotations/QuotationPipeline"),
        adminOnly: true,
      },
      {
        id: "invoices",
        slug: "data-tagihan",
        label: "Data Tagihan",
        description: "Kelola invoice, status pembayaran, dan pembagian fee.",
        icon: Receipt,
        preload: () => import("@/components/tables/InvoiceTable"),
        adminOnly: true,
      },
      {
        id: "pricelist",
        slug: "katalog-harga",
        label: "Katalog Harga",
        description: "Daftar harga standar layanan sebagai acuan penawaran.",
        icon: Tags,
        preload: () => import("@/components/tables/PricelistTable"),
      },
    ],
  },
  {
    label: "Relasi & Tim",
    items: [
      {
        id: "clients",
        slug: "direktori-klien",
        label: "Direktori Klien",
        description: "Kontak perusahaan klien beserta brankas kredensialnya.",
        icon: Building2,
        preload: () => import("@/components/tables/ClientTable"),
      },
      {
        id: "teams",
        slug: "direktori-tim",
        label: "Direktori Tim",
        description: "Anggota tim, peran, dan akses akun mereka.",
        icon: Users,
        preload: () => import("@/components/tables/TeamTable"),
      },
      {
        id: "mentees",
        slug: "mentorship",
        label: "Mentorship",
        description: "Peserta didik, mentor pendamping, dan status kelulusan.",
        icon: GraduationCap,
        preload: () => import("@/components/tables/MenteeTable"),
      },
    ],
  },
  {
    label: "Sistem",
    items: [
      {
        id: "settings",
        slug: "pengaturan",
        label: "Pengaturan",
        description: "Profil agensi, kategori, dan preferensi workspace.",
        icon: Settings,
        preload: () => import("@/components/dashboard/SettingsView"),
      },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

export const NAV_BY_ID = Object.fromEntries(NAV_ITEMS.map((item) => [item.id, item])) as Record<TabId, NavItem>;

export function tabFromSlug(slug: string | undefined): TabId {
  if (!slug) return "dashboard";
  return NAV_ITEMS.find((item) => item.slug === slug)?.id ?? "dashboard";
}

export function pathForTab(tab: TabId): string {
  const slug = NAV_BY_ID[tab]?.slug;
  return slug ? `/dashboard/${slug}` : "/dashboard";
}

const preloaded = new Set<TabId>();
export function preloadTab(tab: TabId) {
  if (preloaded.has(tab)) return;
  preloaded.add(tab);
  void NAV_BY_ID[tab]?.preload?.().catch(() => preloaded.delete(tab));
}

/** Menu yang boleh dilihat role saat ini. */
export const canSeeNavItem = (item: NavItem, isAdmin: boolean) => !item.adminOnly || isAdmin;
