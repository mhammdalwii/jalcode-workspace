/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Cookies from "js-cookie";
import toast, { Toaster } from "react-hot-toast";
import { BarChart3, Briefcase, Building2, CalendarDays, CalendarRange, ClipboardCheck, GraduationCap, History, KanbanSquare, LayoutList, Lightbulb, ListChecks, Lock, Menu, Monitor, Moon, Sun, Plus, Receipt, RefreshCw, Search, UserPlus, Users, WifiOff } from "lucide-react";
import dynamic from "next/dynamic";
import useSWR from "swr";

import { TeamMember, Project, Client, Mentee, ActivityLog, ContentPlan, Invoice, Pricelist, Category, MeetingNote, Task, TaskStatus } from "@/types";
import { TASK_STATUS_BY_ID, taskStatus, tasksKey } from "@/utils/tasks";
import { EmptyState } from "@/components/ui/kit";
import { getCurrentUserId, isAdminOrFounder } from "@/utils/auth";
import { setThemePreference } from "@/utils/theme";
import { fetchWithAuth, logout } from "@/utils/fetchApi";
import { contentPermissions, dateKey, isContentOverdue, todayKey, type ContentViewer } from "@/utils/contentAccess";

import Sidebar from "@/components/ui/Sidebar";
import BrandMark from "@/components/ui/BrandMark";
import StatCards from "@/components/dashboard/StatCards";
import SearchFilterBar from "@/components/dashboard/SearchFilterBar";
import SectionHeader from "@/components/dashboard/SectionHeader";
import Pagination from "@/components/ui/Pagination";
import CommandPalette, { type CommandItem } from "@/components/ui/CommandPalette";
import { usePagination } from "@/components/ui/usePagination";
import { NAV_BY_ID, NAV_ITEMS, canSeeNavItem, pathForTab, preloadTab, tabFromSlug, type TabId } from "@/components/dashboard/navigation";

const API = process.env.NEXT_PUBLIC_API_URL;

function SkeletonBlock({ className }: { className: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-slate-200/70 ${className}`} />;
}

function DashboardSkeleton() {
  return (
    <div aria-label="Memuat workspace" aria-busy="true" className="flex h-dvh overflow-hidden bg-background">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200/80 bg-surface p-5 md:block">
        <div className="mb-8 flex items-center gap-3">
          <SkeletonBlock className="h-9 w-9" />
          <SkeletonBlock className="h-5 w-24" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 10 }, (_, index) => (
            <SkeletonBlock key={index} className="h-9 w-full" />
          ))}
        </div>
      </aside>
      <main className="flex-1 overflow-hidden p-4 pt-20 md:p-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 space-y-3">
            <SkeletonBlock className="h-8 w-56" />
            <SkeletonBlock className="h-4 w-80 max-w-full" />
          </div>
          <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <SkeletonBlock key={index} className="h-36 w-full" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-5">
            <SkeletonBlock className="h-72 w-full lg:col-span-3" />
            <SkeletonBlock className="h-72 w-full lg:col-span-2" />
          </div>
        </div>
      </main>
    </div>
  );
}

const FeatureLoading = () => (
  <div aria-label="Memuat fitur" aria-busy="true" className="space-y-3 p-4 sm:p-5">
    {Array.from({ length: 6 }, (_, index) => (
      <SkeletonBlock key={index} className="h-12 w-full" />
    ))}
  </div>
);
const EMPTY_ARRAY: never[] = [];

const ProjectTable = dynamic(() => import("@/components/tables/ProjectTable"), { loading: FeatureLoading });
const TeamTable = dynamic(() => import("@/components/tables/TeamTable"), { loading: FeatureLoading });
const ClientTable = dynamic(() => import("@/components/tables/ClientTable"), { loading: FeatureLoading });
const MenteeTable = dynamic(() => import("@/components/tables/MenteeTable"), { loading: FeatureLoading });
const ProjectKanban = dynamic(() => import("@/components/tables/ProjectKanban"), { loading: FeatureLoading });
const InvoiceTable = dynamic(() => import("@/components/tables/InvoiceTable"), { loading: FeatureLoading });
const PricelistTable = dynamic(() => import("@/components/tables/PricelistTable"), { loading: FeatureLoading });
const ContentListTable = dynamic(() => import("@/components/tables/ContentListTable"), { loading: FeatureLoading });
const ContentKanban = dynamic(() => import("@/components/tables/ContentKanban"), { loading: FeatureLoading });
const ContentCalendar = dynamic(() => import("@/components/content/ContentCalendar"), { loading: FeatureLoading });
const ContentDetailDrawer = dynamic(() => import("@/components/content/ContentDetailDrawer"), { ssr: false });
const MeetingTable = dynamic(() => import("@/components/tables/MeetingTable"), { loading: FeatureLoading });
const TaskBoard = dynamic(() => import("@/components/tables/TaskBoard"), { loading: FeatureLoading });
const TaskAttentionCard = dynamic(() => import("@/components/dashboard/TaskAttentionCard"));
const TaskModal = dynamic(() => import("@/components/ui/TaskModal"), { ssr: false });
const TaskDetailDrawer = dynamic(() => import("@/components/ui/TaskDetailDrawer"), { ssr: false });
const TaskRecap = dynamic(() => import("@/components/dashboard/TaskRecap"), { loading: FeatureLoading });
const NotificationBell = dynamic(() => import("@/components/ui/NotificationBell"), { ssr: false });
const DashboardOverview = dynamic(() => import("@/components/dashboard/DashboardOverview"), { loading: FeatureLoading });
const SettingsView = dynamic(() => import("@/components/dashboard/SettingsView"), { loading: FeatureLoading });
const FinanceView = dynamic(() => import("@/components/finance/FinanceView"), { loading: FeatureLoading });
const QuotationPipeline = dynamic(() => import("@/components/quotations/QuotationPipeline"), { loading: FeatureLoading });
const InvoicePaymentModal = dynamic(() => import("@/components/finance/InvoicePaymentModal"), { ssr: false });
const ProjectModal = dynamic(() => import("@/components/ui/ProjectModal"), { ssr: false });
const ClientModal = dynamic(() => import("@/components/ui/ClientModal"), { ssr: false });
const MenteeModal = dynamic(() => import("@/components/ui/MenteeModal"), { ssr: false });
const ProjectDetailPanel = dynamic(() => import("@/components/ui/ProjectDetailPanel"), { ssr: false });
const ActivityPanel = dynamic(() => import("@/components/ui/ActivityPanel"), { ssr: false });
const CredentialPanel = dynamic(() => import("@/components/ui/CredentialPanel"), { ssr: false });
const ContentModal = dynamic(() => import("@/components/ui/ContentModal"), { ssr: false });
const InvoiceModal = dynamic(() => import("@/components/ui/InvoiceModal"), { ssr: false });
const TeamModal = dynamic(() => import("@/components/ui/TeamModal"), { ssr: false });
const FeeCalculatorModal = dynamic(() => import("@/components/ui/FeeCalculatorModal"), { ssr: false });
const PricelistModal = dynamic(() => import("@/components/ui/PricelistModal"), { ssr: false });
const MeetingModal = dynamic(() => import("@/components/ui/MeetingModal"), { ssr: false });

const fetcher = async (url: string) => {
  const res = await fetchWithAuth(url);
  const text = await res.text();
  if (!res.ok) {
    let message = "Gagal memuat data";
    try {
      message = JSON.parse(text).error || message;
    } catch {}
    throw new Error(message);
  }
  return text ? JSON.parse(text) : { data: [] };
};

const SIDEBAR_KEY = "jalcode:sidebar-collapsed";
const CONTENT_STATUS_TOAST: Record<string, string> = {
  Ide: "Ide diajukan ulang ke Founder",
  Drafting: "Konten masuk tahap produksi",
  Review: "Konten diajukan untuk review",
  Terjadwal: "Konten dijadwalkan",
  Publish: "Konten ditandai sudah tayang",
  Ditolak: "Ide ditolak, pembuatnya sudah diberi tahu",
};
const PAGE_SIZE = 15;
const VIEW_KEY = "jalcode:view";
type ViewMode = "list" | "kanban" | "calendar";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 19) return "Selamat sore";
  return "Selamat malam";
}

/** Kartu pembungkus konten setiap modul agar tampilannya seragam. */
function WorkspaceCard({ children }: { children: React.ReactNode }) {
  return <div className="workspace-card overflow-hidden rounded-2xl border border-slate-200/70 bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]">{children}</div>;
}

export default function DashboardPage() {
  const params = useParams();
  const slug = params?.slug?.[0];

  const {
    data: dashboardRes,
    mutate: mutateDashboard,
    isLoading: isDashboardLoading,
    error: dashboardError,
    isValidating: isDashboardValidating,
  } = useSWR(`${API}/api/dashboard-utama`, fetcher, {
    shouldRetryOnError: true,
    errorRetryCount: 3,
    errorRetryInterval: 5000,
    revalidateOnFocus: false,
    keepPreviousData: true,
  });

  // --- DATA UTAMA ---
  const teams: TeamMember[] = dashboardRes?.data?.teams || EMPTY_ARRAY;
  const projects: Project[] = dashboardRes?.data?.projects || EMPTY_ARRAY;
  const clients: Client[] = dashboardRes?.data?.clients || EMPTY_ARRAY;
  const mentees: Mentee[] = dashboardRes?.data?.mentees || EMPTY_ARRAY;
  const contents: ContentPlan[] = dashboardRes?.data?.contents || EMPTY_ARRAY;
  const invoices: Invoice[] = dashboardRes?.data?.invoices || EMPTY_ARRAY;
  const agencyProfile = dashboardRes?.data?.agency || null;
  const pricelists: Pricelist[] = dashboardRes?.data?.pricelists || EMPTY_ARRAY;
  const categories: Category[] = dashboardRes?.data?.categories || EMPTY_ARRAY;

  const isLoading = isDashboardLoading && !dashboardRes;
  const [isAdmin, setIsAdmin] = useState(false);
  const [isFounder, setIsFounder] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  // Tampilan papan/daftar per modul, diingat di browser
  const [projectView, setProjectView] = useState<ViewMode>("kanban");
  const [contentView, setContentView] = useState<ViewMode>("calendar");
  const [isFeeModalOpen, setIsFeeModalOpen] = useState(false);
  const [selectedInvoiceForFee, setSelectedInvoiceForFee] = useState<Invoice | null>(null);

  // --- UI & RESPONSIVE ---
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // --- TAB & URL ---
  const [activeTab, setActiveTabState] = useState<TabId>(() => tabFromSlug(slug));

  // --- PENCARIAN & FILTER ---
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [filterRole, setFilterRole] = useState("All");
  // Pencarian tidak memblokir ketikan: filter dihitung dengan prioritas rendah
  const deferredQuery = useDeferredValue(searchQuery);
  const query = deferredQuery.trim().toLowerCase();

  const resetFilters = () => {
    setSearchQuery("");
    setFilterStatus("All");
    setFilterRole("All");
  };

  // Pencarian & filter disimpan di URL (?q=&status=&role=) agar bisa dibagikan dan tidak hilang saat refresh
  const applyFiltersFromUrl = () => {
    const params = new URLSearchParams(window.location.search);
    setSearchQuery(params.get("q") ?? "");
    setFilterStatus(params.get("status") ?? "All");
    setFilterRole(params.get("role") ?? "All");
  };

  useEffect(() => {
    applyFiltersFromUrl();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    const q = deferredQuery.trim();
    if (q) params.set("q", q);
    if (filterStatus !== "All") params.set("status", filterStatus);
    if (filterRole !== "All") params.set("role", filterRole);
    const search = params.toString();
    const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next);
  }, [deferredQuery, filterStatus, filterRole]);

  const handleTabChange = useCallback((tabId: TabId) => {
    setActiveTabState(tabId);
    resetFilters();
    const path = pathForTab(tabId);
    if (window.location.pathname !== path || window.location.search) window.history.pushState(null, "", path);
    document.getElementById("workspace-scroll")?.scrollTo({ top: 0 });
  }, []);

  // Sinkronkan tab & filter dengan tombol Back/Forward browser
  useEffect(() => {
    const onPop = () => {
      const segment = window.location.pathname.replace(/^\/dashboard\/?/, "").split("/")[0];
      setActiveTabState(tabFromSlug(segment || undefined));
      applyFiltersFromUrl();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    document.title = `${NAV_BY_ID[activeTab].label} · Jalcode Workspace`;
  }, [activeTab]);

  // --- MODAL & PANEL ---
  const [isActivityPanelOpen, setIsActivityPanelOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  // Ctrl/⌘ + K membuka command palette dari halaman mana pun
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [selectedClientForVault, setSelectedClientForVault] = useState<Client | null>(null);
  const [isCredentialPanelOpen, setIsCredentialPanelOpen] = useState(false);
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const [isPricelistModalOpen, setIsPricelistModalOpen] = useState(false);
  const [editingPricelist, setEditingPricelist] = useState<Pricelist | null>(null);

  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [isMenteeModalOpen, setIsMenteeModalOpen] = useState(false);
  const [editingMentee, setEditingMentee] = useState<Mentee | null>(null);
  const [isContentModalOpen, setIsContentModalOpen] = useState(false);
  const [editingContent, setEditingContent] = useState<ContentPlan | null>(null);
  const [contentDraftDate, setContentDraftDate] = useState<string | undefined>(undefined);
  const [openContentId, setOpenContentId] = useState<number | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamMember | null>(null);
  const [isSubmittingTeam, setIsSubmittingTeam] = useState(false);
  const [teamFormData, setTeamFormData] = useState({ name: "", role: "Web Engineer Frontend", email: "", password: "" });

  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<MeetingNote | null>(null);

  // Jurnal rapat & log aktivitas dimuat saat dibutuhkan, lalu di-cache SWR
  // sehingga kembali ke tab yang sama tidak memicu loading ulang.
  const { data: meetingsRes, error: meetingsError, mutate: mutateMeetings } = useSWR(activeTab === "meetings" ? `${API}/api/meetings/` : null, fetcher, {
    revalidateOnFocus: false,
    keepPreviousData: true,
    onError: () => toast.error("Gagal mengambil data jurnal rapat"),
  });
  const meetings: MeetingNote[] = meetingsRes?.data || EMPTY_ARRAY;
  const fetchMeetings = useCallback(() => void mutateMeetings(), [mutateMeetings]);

  // Tugas lintas proyek: selalu dimuat (ringan) karena dipakai badge sidebar & menu Tugas
  const { data: tasksRes, error: tasksError, mutate: mutateTasks } = useSWR(tasksKey(), fetcher, {
    revalidateOnFocus: true,
    keepPreviousData: true,
  });
  const tasks: Task[] = tasksRes?.data || EMPTY_ARRAY;
  const [taskModal, setTaskModal] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  // Detail tugas (status + komentar). startReturn: langsung buka form "kembalikan dengan alasan".
  const [openTask, setOpenTask] = useState<{ id: number; startReturn?: boolean } | null>(null);
  const [taskView, setTaskView] = useState<"list" | "recap">("list");

  const changeTaskStatus = async (task: Task, status: TaskStatus, note?: string) => {
    void mutateTasks((current: any) => (current ? { ...current, data: (current.data || []).map((t: Task) => (t.id === task.id ? { ...t, status, is_done: status === "done" } : t)) } : current), { revalidate: false });
    try {
      const res = await fetchWithAuth(`${API}/api/tasks/${task.id}/status`, { method: "PATCH", body: JSON.stringify(note ? { status, note } : { status }) });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal mengubah status tugas");
      }
      if (status === "review") toast.success("Ditandai perlu dicek. Pemberi tugas akan mengonfirmasi.");
      if (status === "done") toast.success("Tugas dikonfirmasi selesai");
      if (status === "in_progress" && task.status === "review") toast.success("Dikembalikan ke penanggung jawab untuk diperbaiki");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status tugas");
    } finally {
      void mutateTasks();
    }
  };

  const deleteTask = async (task: Task) => {
    void mutateTasks((current: any) => (current ? { ...current, data: (current.data || []).filter((t: Task) => t.id !== task.id) } : current), { revalidate: false });
    try {
      const res = await fetchWithAuth(`${API}/api/tasks/${task.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal menghapus tugas");
      }
      toast.success("Tugas dihapus");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus tugas");
    } finally {
      void mutateTasks();
    }
  };

  const openTaskData = openTask ? tasks.find((t) => t.id === openTask.id) ?? null : null;
  // Dari notifikasi: tugasnya bisa jadi baru dibuat dan belum ada di daftar lokal → muat ulang dulu
  const openTaskFromNotification = async (id: number) => {
    if (!tasks.some((t) => t.id === id)) await mutateTasks();
    setOpenTask({ id });
  };
  // Tugas dari notifikasi bisa saja sudah dihapus
  useEffect(() => {
    if (openTask && tasksRes && !openTaskData) {
      toast.error("Tugas tidak ditemukan. Mungkin sudah dihapus.");
      setOpenTask(null);
    }
  }, [openTask, tasksRes, openTaskData]);

  const { data: activitiesRes } = useSWR(isActivityPanelOpen ? `${API}/api/activities/` : null, fetcher, {
    revalidateOnFocus: false,
    onError: () => toast.error("Gagal mengambil log aktivitas"),
  });
  const activities: ActivityLog[] = activitiesRes?.data || EMPTY_ARRAY;

  useEffect(() => {
    setIsAdmin(isAdminOrFounder());
    setCurrentUserId(getCurrentUserId());
    const currentRole = Cookies.get("role") || null;
    setRole(currentRole);
    setIsFounder(currentRole === "Founder");
    setIsSidebarCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1");
    const savedProjectView = localStorage.getItem(`${VIEW_KEY}:projects`);
    const savedContentView = localStorage.getItem(`${VIEW_KEY}:contents`);
    if (savedProjectView === "list" || savedProjectView === "kanban") setProjectView(savedProjectView);
    if (savedContentView === "list" || savedContentView === "kanban" || savedContentView === "calendar") setContentView(savedContentView);
  }, []);

  const changeView = (module: "projects" | "contents", mode: ViewMode) => {
    (module === "projects" ? setProjectView : setContentView)(mode);
    localStorage.setItem(`${VIEW_KEY}:${module}`, mode);
  };

  const toggleSidebar = (val: boolean) => {
    setIsSidebarCollapsed(val);
    localStorage.setItem(SIDEBAR_KEY, val ? "1" : "0");
  };

  // Muat chunk fitur yang paling sering dipakai saat browser sedang senggang
  useEffect(() => {
    if (isLoading) return;
    const warmUp = () => {
      preloadTab("projects");
      preloadTab("invoices");
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warmUp, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(warmUp, 1500);
    return () => clearTimeout(id);
  }, [isLoading]);

  // --- HAPUS (optimistis) ---
  // Baris langsung hilang dari tampilan; jika server menolak, data dimuat ulang sehingga baris kembali.
  type DashboardCollection = "projects" | "clients" | "teams" | "mentees" | "contents" | "invoices" | "pricelists";
  const removeFromDashboard = (collection: DashboardCollection, id: number) =>
    void mutateDashboard(
      (current: any) =>
        current?.data ? { ...current, data: { ...current.data, [collection]: (current.data[collection] || []).filter((item: { id: number }) => item.id !== id) } } : current,
      { revalidate: false },
    );

  const deleteData = async (url: string, successMsg: string, refresh: () => void, optimisticRemove?: () => void) => {
    optimisticRemove?.();
    try {
      const res = await fetchWithAuth(url, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal menghapus data");
      }
      toast.success(successMsg);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      refresh();
    }
  };

  const deleteFromDashboard = (collection: DashboardCollection, endpoint: string, id: number, successMsg: string) =>
    deleteData(`${API}/api/${endpoint}/${id}`, successMsg, mutateDashboard, () => removeFromDashboard(collection, id));

  // --- FILTER PENCARIAN TERPUSAT ---
  const filteredProjects = useMemo(
    () => projects.filter((p) => (p.title.toLowerCase().includes(query) || (p.pic?.name || "").toLowerCase().includes(query) || (p.team_members || []).some((m) => m.name.toLowerCase().includes(query))) && (filterStatus === "All" || p.status === filterStatus)),
    [projects, query, filterStatus],
  );
  const filteredTeams = useMemo(() => teams.filter((t) => (t.name.toLowerCase().includes(query) || t.email.toLowerCase().includes(query)) && (filterRole === "All" || t.role === filterRole)), [teams, query, filterRole]);
  const filteredClients = useMemo(() => clients.filter((c) => c.company.toLowerCase().includes(query) || c.name.toLowerCase().includes(query)), [clients, query]);
  const filteredMentees = useMemo(() => mentees.filter((m) => (m.name.toLowerCase().includes(query) || (m.mentor?.name || "").toLowerCase().includes(query)) && (filterStatus === "All" || m.status === filterStatus)), [mentees, query, filterStatus]);
  const contentViewer = useMemo<ContentViewer>(() => ({ isAdmin, isFounder, currentUserId }), [isAdmin, isFounder, currentUserId]);
  const filteredContents = useMemo(() => {
    const today = todayKey();
    const matches = contents.filter((c) => {
      const text = [c.title, c.format, c.pillar, ...(c.platform ?? []), ...(c.pics ?? []).map((p) => p.name)].join(" ").toLowerCase();
      if (!text.includes(query)) return false;
      switch (filterStatus) {
        case "Perlu tindakan": {
          const p = contentPermissions(c, contentViewer);
          return p.canDecideIdea || p.canSubmitReview || (p.canResubmit && p.isOwner) || (isAdmin && c.status === "Review");
        }
        case "Konten saya":
          return contentPermissions(c, contentViewer).isOwner;
        case "Lewat jadwal":
          return isContentOverdue(c);
        default:
          return true;
      }
    });
    // Urutan agenda: jadwal terdekat dulu, lalu yang belum dijadwalkan, lalu yang sudah lewat
    const rank = (c: ContentPlan) => {
      const key = dateKey(c.publish_date);
      return !key ? 1 : key >= today ? 0 : 2;
    };
    return matches.sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      const ka = dateKey(a.publish_date);
      const kb = dateKey(b.publish_date);
      if (ra === 0) return ka.localeCompare(kb);
      if (ra === 2) return kb.localeCompare(ka);
      return b.created_at.localeCompare(a.created_at);
    });
  }, [contents, query, filterStatus, contentViewer, isAdmin]);
  const openContent = openContentId === null ? null : (contents.find((c) => c.id === openContentId) ?? null);
  const filteredInvoices = useMemo(() => invoices.filter((i) => i.invoice_number.toLowerCase().includes(query) || (i.client_name || i.project_title || "").toLowerCase().includes(query) || (i.project_title || "").toLowerCase().includes(query)), [invoices, query]);
  const filteredPricelists = useMemo(() => pricelists.filter((p) => p.service_name.toLowerCase().includes(query) || p.category.toLowerCase().includes(query)), [pricelists, query]);
  const filteredMeetings = useMemo(() => meetings.filter((m) => m.title.toLowerCase().includes(query) || (m.notes || "").toLowerCase().includes(query)), [meetings, query]);

  // Badge notifikasi di sidebar
  const sidebarBadges = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const overdueInvoices = invoices.filter((i) => i.status === "Overdue" || (i.status === "Unpaid" && i.due_date && new Date(i.due_date) < today)).length;
    // Konten yang menunggu keputusan: ide untuk Founder, review untuk Admin & Founder
    const contentsToDecide = contents.filter((c) => (isFounder && c.status === "Ide") || (isAdmin && c.status === "Review")).length;
    // Admin/pemberi tugas: tugas yang menunggu konfirmasinya; anggota: tugas aktif miliknya
    const tasksToReview = tasks.filter((t) => t.status === "review" && (t.created_by_id === currentUserId || (isAdmin && t.created_by_id == null))).length;
    const myOpenTasks = tasks.filter((t) => t.assignee_id === currentUserId && t.status !== "done" && t.status !== "review").length;
    const taskBadge = isAdmin ? { count: tasksToReview, label: "tugas perlu dicek" } : { count: myOpenTasks + tasksToReview, label: "tugas aktif" };
    return {
      tasks: taskBadge,
      ...(isAdmin ? { invoices: { count: overdueInvoices, label: "tagihan jatuh tempo" } } : {}),
      ...(isAdmin ? { contents: { count: contentsToDecide, label: "konten menunggu keputusan" } } : {}),
    };
  }, [invoices, contents, tasks, currentUserId, isAdmin, isFounder]);

  // Pagination sisi klien: halaman kembali ke 1 saat kata kunci / filter berubah
  const pageKey = `${query}|${filterStatus}|${filterRole}`;
  const projectPage = usePagination(filteredProjects, PAGE_SIZE, pageKey);
  const clientPage = usePagination(filteredClients, PAGE_SIZE, pageKey);
  const teamPage = usePagination(filteredTeams, PAGE_SIZE, pageKey);
  const menteePage = usePagination(filteredMentees, PAGE_SIZE, pageKey);
  const invoicePage = usePagination(filteredInvoices, PAGE_SIZE, pageKey);
  const pricelistPage = usePagination(filteredPricelists, PAGE_SIZE, pageKey);

  const dashboardStats = useMemo(
    () => ({
      activeProjects: projects.filter((p) => p.status === "Proses" || p.status === "Antrean").length,
      graduatedMentees: mentees.filter((m) => m.status === "Lulus").length,
    }),
    [projects, mentees],
  );

  // Ubah status konten (dipakai tampilan daftar & papan). Update optimistis agar kartu langsung pindah.
  const changeContentStatus = async (id: number, newStatus: string, reason?: string) => {
    const previous = dashboardRes;
    void mutateDashboard(
      (current: any) =>
        current?.data
          ? { ...current, data: { ...current.data, contents: current.data.contents.map((c: ContentPlan) => (c.id === id ? { ...c, status: newStatus } : c)) } }
          : current,
      { revalidate: false },
    );
    try {
      const payload: any = { status: newStatus };
      if (reason) payload.reason = reason;

      const res = await fetchWithAuth(`${API}/api/contents/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Gagal memindahkan tahap konten");
      }

      toast.success(CONTENT_STATUS_TOAST[newStatus] ?? `Konten dipindah ke ${newStatus}`);
    } catch (err) {
      void mutateDashboard(previous, { revalidate: false });
      toast.error(err instanceof Error ? err.message : "Gagal memindahkan tahap konten");
    } finally {
      void mutateDashboard();
    }
  };

  // Geser jadwal tayang dari kalender (drag & drop): kirim ulang data konten dengan tanggal baru
  const rescheduleContent = async (c: ContentPlan, publishDate: string) => {
    const start = dateKey(c.start_date);
    const payload = {
      title: c.title,
      platform: c.platform ?? [],
      status: c.status,
      pillar: c.pillar || "Edukasi",
      format: c.format ?? "",
      priority: c.priority || "Sedang",
      asset_url: c.asset_url ?? "",
      caption: c.caption ?? "",
      // Tanggal mulai yang jadi melewati jadwal baru dikosongkan agar tetap valid
      start_date: start && start <= publishDate ? start : "",
      publish_date: publishDate,
      pic_ids: (c.pics ?? []).map((p) => p.id),
      notes: c.notes ?? "",
    };
    const previous = dashboardRes;
    void mutateDashboard(
      (current: any) =>
        current?.data ? { ...current, data: { ...current.data, contents: current.data.contents.map((x: ContentPlan) => (x.id === c.id ? { ...x, publish_date: `${publishDate}T00:00:00Z` } : x)) } } : current,
      { revalidate: false },
    );
    try {
      const res = await fetchWithAuth(`${API}/api/contents/${c.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Gagal memindahkan jadwal");
      }
      toast.success(`Jadwal tayang dipindah ke ${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long" }).format(new Date(`${publishDate}T00:00:00`))}`);
    } catch (err) {
      void mutateDashboard(previous, { revalidate: false });
      toast.error(err instanceof Error ? err.message : "Gagal memindahkan jadwal");
    } finally {
      void mutateDashboard();
    }
  };

  const openContentForm = (content: ContentPlan | null, publishDate?: string) => {
    setOpenContentId(null);
    setEditingContent(content);
    setContentDraftDate(publishDate);
    setIsContentModalOpen(true);
  };

  // Konten dari notifikasi: buka modul Kalender Konten lalu tampilkan detailnya
  const openContentFromNotification = async (id: number) => {
    if (activeTab !== "contents") handleTabChange("contents");
    if (!contents.some((c) => c.id === id)) {
      const fresh = await mutateDashboard();
      if (!fresh?.data?.contents?.some((c: ContentPlan) => c.id === id)) {
        toast.error("Konten tidak ditemukan. Mungkin sudah dihapus.");
        return;
      }
    }
    setOpenContentId(id);
  };

  // Pindah halaman tabel lalu gulir ke atas agar baris pertama langsung terlihat
  const changePage = (setPage: (page: number) => void) => (page: number) => {
    setPage(page);
    document.getElementById("workspace-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const [paymentInvoice, setPaymentInvoice] = useState<Invoice | null>(null);

  const openProjectDetail = (p: Project) => {
    setSelectedProject(p);
    setIsDetailPanelOpen(true);
  };
  // Notifikasi tanda tangan dokumen merujuk ke proyek
  const openProjectFromNotification = (projectId: number) => {
    const p = projects.find((item) => item.id === projectId);
    if (p) openProjectDetail(p);
    else toast.error("Proyek tidak ditemukan atau Anda tidak lagi punya akses");
  };
  const openNewProject = () => {
    setEditingProject(null);
    setIsProjectModalOpen(true);
  };
  const openNewInvoice = () => {
    setEditingInvoice(null);
    setIsInvoiceModalOpen(true);
  };
  const openNewMeeting = () => {
    setEditingMeeting(null);
    setIsMeetingModalOpen(true);
  };

  // Buka modul lalu langsung isi pencarian (dipakai hasil command palette)
  const goToWithSearch = (tab: TabId, q: string) => {
    handleTabChange(tab);
    setSearchQuery(q);
  };

  const paletteItems = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      ...(isAdmin
        ? [
            { id: "act-project", group: "Aksi cepat", label: "Tambah proyek", icon: Plus, keywords: "baru buat project", run: openNewProject },
            { id: "act-invoice", group: "Aksi cepat", label: "Buat tagihan", icon: Receipt, keywords: "invoice baru", run: openNewInvoice },
            { id: "act-meeting", group: "Aksi cepat", label: "Buat jurnal rapat", icon: ClipboardCheck, keywords: "meeting notulen", run: openNewMeeting },
            {
              id: "act-client",
              group: "Aksi cepat",
              label: "Tambah klien",
              icon: Building2,
              keywords: "perusahaan baru",
              run: () => {
                setEditingClient(null);
                setIsClientModalOpen(true);
              },
            },
            {
              id: "act-team",
              group: "Aksi cepat",
              label: "Tambah anggota tim",
              icon: UserPlus,
              keywords: "user akun baru",
              run: () => {
                setEditingTeam(null);
                setTeamFormData({ name: "", role: "Web Engineer Frontend", email: "", password: "" });
                setIsTeamModalOpen(true);
              },
            },
          ]
        : []),
      {
        id: "act-content",
        group: "Aksi cepat",
        label: "Tambah ide konten",
        icon: Lightbulb,
        keywords: "konten baru sosial media",
        run: () => {
          setEditingContent(null);
          setIsContentModalOpen(true);
        },
      },
      ...(isAdmin ? [{ id: "act-history", group: "Aksi cepat", label: "Lihat riwayat tim", icon: History, keywords: "aktivitas log", run: () => setIsActivityPanelOpen(true) }] : []),
    ];
    const themes: CommandItem[] = [
      { id: "theme-light", group: "Tema", label: "Tema terang", icon: Sun, keywords: "light mode tampilan", run: () => setThemePreference("light") },
      { id: "theme-dark", group: "Tema", label: "Tema gelap", icon: Moon, keywords: "dark mode malam tampilan", run: () => setThemePreference("dark") },
      { id: "theme-system", group: "Tema", label: "Tema ikuti sistem", icon: Monitor, keywords: "system otomatis tampilan", run: () => setThemePreference("system") },
    ];
    const menus: CommandItem[] = NAV_ITEMS.filter((item) => canSeeNavItem(item, isAdmin)).map((item) => ({ id: `nav-${item.id}`, group: "Menu", label: item.label, hint: item.description, icon: item.icon, run: () => handleTabChange(item.id) }));
    return [...actions, ...menus, ...themes];
  }, [isAdmin, handleTabChange]);

  const paletteRecords = useMemo<CommandItem[]>(
    () => [
      ...projects.map((p) => ({ id: `project-${p.id}`, group: "Proyek", label: p.title, hint: p.client?.company || p.category, icon: Briefcase, keywords: p.status, run: () => openProjectDetail(p) })),
      ...clients.map((c) => ({ id: `client-${c.id}`, group: "Klien", label: c.company, hint: c.name, icon: Building2, keywords: c.email, run: () => goToWithSearch("clients", c.company) })),
      ...invoices.map((i) => ({ id: `invoice-${i.id}`, group: "Tagihan", label: i.invoice_number, hint: i.client_name || i.project_title, icon: Receipt, keywords: i.project_title, run: () => goToWithSearch("invoices", i.invoice_number) })),
      ...tasks.map((t) => ({ id: `task-${t.id}`, group: "Tugas", label: t.title, hint: `${t.project?.title ?? ""} · ${TASK_STATUS_BY_ID[taskStatus(t)].label}`, icon: ListChecks, keywords: t.assignee?.name, run: () => goToWithSearch("tasks", t.title) })),
      ...contents.map((c) => ({ id: `content-${c.id}`, group: "Konten", label: c.title, hint: c.status, icon: CalendarRange, run: () => goToWithSearch("contents", c.title) })),
      ...teams.map((t) => ({ id: `team-${t.id}`, group: "Tim", label: t.name, hint: t.role, icon: Users, keywords: t.email, run: () => goToWithSearch("teams", t.name) })),
      ...mentees.map((m) => ({ id: `mentee-${m.id}`, group: "Mentorship", label: m.name, hint: m.program, icon: GraduationCap, run: () => goToWithSearch("mentees", m.name) })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projects, clients, invoices, tasks, contents, teams, mentees],
  );

  const searchBar = (
    <SearchFilterBar activeTab={activeTab} searchQuery={searchQuery} setSearchQuery={setSearchQuery} filterStatus={filterStatus} setFilterStatus={setFilterStatus} filterRole={filterRole} setFilterRole={setFilterRole} />
  );

  // --- RENDER KONTEN PER TAB ---
  const renderActiveTab = () => {
    switch (activeTab) {
      case "dashboard":
        return (
          <div className="space-y-4">
            <StatCards
              totalProjects={projects.length}
              activeProjects={dashboardStats.activeProjects}
              totalClients={clients.length}
              totalTeams={teams.length}
              totalMentees={mentees.length}
              graduatedMentees={dashboardStats.graduatedMentees}
              onNavigate={handleTabChange}
            />
            {role !== null && tasksRes && (
              <TaskAttentionCard
                tasks={tasks}
                isAdmin={isAdmin}
                currentUserId={currentUserId}
                onConfirm={(task) => changeTaskStatus(task, "done")}
                onReturn={(task) => setOpenTask({ id: task.id, startReturn: true })}
                onOpen={(task) => setOpenTask({ id: task.id })}
                onViewAll={() => handleTabChange("tasks")}
              />
            )}
            <DashboardOverview projects={projects} invoices={invoices} onNavigate={handleTabChange} onOpenProject={openProjectDetail} showFinance={isAdmin || role === null} currentUserId={currentUserId} />
          </div>
        );

      case "projects":
        return (
          <WorkspaceCard>
            <SectionHeader title="Proyek Klien" count={filteredProjects.length} countLabel="proyek" buttonText="Tambah Proyek" isAdmin={isAdmin} onAdd={openNewProject}>
              <ViewToggle value={projectView} onChange={(mode) => changeView("projects", mode)} />
            </SectionHeader>
            {searchBar}
            <div className="bg-slate-50/50">
              {projectView === "list" ? (
                <>
                <ProjectTable
                  projects={projectPage.pageItems}
                  isAdmin={isAdmin}
                  canDelete={isFounder}
                  onEdit={(p) => {
                    setEditingProject(p);
                    setIsProjectModalOpen(true);
                  }}
                  onDelete={(id) => deleteFromDashboard("projects", "projects", id, "Proyek dihapus")}
                />
                <Pagination currentPage={projectPage.currentPage} totalPages={projectPage.totalPages} totalItems={projectPage.totalItems} startIndex={projectPage.startIndex} endIndex={projectPage.endIndex} onPageChange={changePage(projectPage.setPage)} />
                </>
              ) : (
                <div className="overflow-x-auto p-4">
                  <ProjectKanban
                    projects={filteredProjects}
                    isAdmin={isAdmin}
                    canDelete={isFounder}
                    canChangeStatus={(p) => isAdmin || !!p.team_members?.some((m) => m.id === currentUserId)}
                    onEdit={(p) => {
                      setEditingProject(p);
                      setIsProjectModalOpen(true);
                    }}
                    onDelete={(id) => deleteFromDashboard("projects", "projects", id, "Proyek dihapus")}
                    onStatusChange={async (projectId, newStatus) => {
                      const project = projects.find((item) => item.id === projectId);
                      if (!project || project.status === newStatus) return;

                      await mutateDashboard(
                        (current: any) =>
                          current?.data
                            ? {
                                ...current,
                                data: {
                                  ...current.data,
                                  projects: current.data.projects.map((item: Project) => (item.id === projectId ? { ...item, status: newStatus } : item)),
                                },
                              }
                            : current,
                        { revalidate: false },
                      );

                      try {
                        const res = await fetchWithAuth(`${API}/api/projects/${projectId}`, {
                          method: "PUT",
                          body: JSON.stringify({
                            title: project.title,
                            category: project.category,
                            status: newStatus,
                            team_member_ids: project.team_members?.map((member) => member.id) || [],
                            client_id: project.client_id || null,
                          }),
                        });

                        if (!res.ok) {
                          const data = await res.json();
                          throw new Error(data.error || "Gagal mengubah status proyek");
                        }
                        void mutateDashboard();
                      } catch (err: any) {
                        toast.error(err.message || "Gagal mengubah status proyek");
                        void mutateDashboard();
                      }
                    }}
                    onOpenDetail={openProjectDetail}
                  />
                </div>
              )}
            </div>
          </WorkspaceCard>
        );

      case "clients":
        return (
          <WorkspaceCard>
            <SectionHeader
              title="Perusahaan Klien"
              count={filteredClients.length}
              countLabel="klien"
              buttonText="Tambah Klien"
              isAdmin={isAdmin}
              onAdd={() => {
                setEditingClient(null);
                setIsClientModalOpen(true);
              }}
            />
            {searchBar}
            <ClientTable
              clients={clientPage.pageItems}
              isAdmin={isAdmin}
              canDelete={isFounder}
              onEdit={(c) => {
                setEditingClient(c);
                setIsClientModalOpen(true);
              }}
              onDelete={(id) => deleteFromDashboard("clients", "clients", id, "Klien dihapus")}
              onOpenVault={(c) => {
                setSelectedClientForVault(c);
                setIsCredentialPanelOpen(true);
              }}
            />
            <Pagination currentPage={clientPage.currentPage} totalPages={clientPage.totalPages} totalItems={clientPage.totalItems} startIndex={clientPage.startIndex} endIndex={clientPage.endIndex} onPageChange={changePage(clientPage.setPage)} />
          </WorkspaceCard>
        );

      case "teams":
        return (
          <WorkspaceCard>
            <SectionHeader
              title="Anggota Tim"
              count={filteredTeams.length}
              countLabel="orang"
              buttonText="Tambah Anggota"
              isAdmin={isAdmin}
              onAdd={() => {
                setEditingTeam(null);
                setTeamFormData({ name: "", role: "Web Engineer Frontend", email: "", password: "" });
                setIsTeamModalOpen(true);
              }}
            />
            {searchBar}
            <TeamTable
              teams={teamPage.pageItems}
              isAdmin={isAdmin}
              isFounder={isFounder}
              currentUserId={currentUserId}
              onEdit={(t) => {
                setEditingTeam(t);
                setTeamFormData({ name: t.name, role: t.role, email: t.email, password: "" });
                setIsTeamModalOpen(true);
              }}
              onDelete={(id) => deleteFromDashboard("teams", "teams", id, "Anggota dihapus")}
            />
            <Pagination currentPage={teamPage.currentPage} totalPages={teamPage.totalPages} totalItems={teamPage.totalItems} startIndex={teamPage.startIndex} endIndex={teamPage.endIndex} onPageChange={changePage(teamPage.setPage)} />
          </WorkspaceCard>
        );

      case "mentees":
        return (
          <WorkspaceCard>
            <SectionHeader
              title="Peserta Didik"
              count={filteredMentees.length}
              countLabel="peserta"
              buttonText="Tambah Peserta"
              isAdmin={isAdmin}
              onAdd={() => {
                setEditingMentee(null);
                setIsMenteeModalOpen(true);
              }}
            />
            {searchBar}
            <MenteeTable
              mentees={menteePage.pageItems}
              isAdmin={isAdmin}
              onEdit={(m) => {
                setEditingMentee(m);
                setIsMenteeModalOpen(true);
              }}
              onDelete={(id) => deleteFromDashboard("mentees", "mentees", id, "Peserta dihapus")}
            />
            <Pagination currentPage={menteePage.currentPage} totalPages={menteePage.totalPages} totalItems={menteePage.totalItems} startIndex={menteePage.startIndex} endIndex={menteePage.endIndex} onPageChange={changePage(menteePage.setPage)} />
          </WorkspaceCard>
        );

      case "contents":
        return (
          <WorkspaceCard>
            <SectionHeader title="Kalender Konten" count={filteredContents.length} countLabel="konten" buttonText="Ajukan Ide" isAdmin={true} onAdd={() => openContentForm(null)}>
              <ViewToggle value={contentView} onChange={(mode) => changeView("contents", mode)} withCalendar />
            </SectionHeader>
            {searchBar}
            {contentView === "calendar" ? (
              <ContentCalendar contents={filteredContents} viewer={contentViewer} onOpen={(c) => setOpenContentId(c.id)} onCreate={(date) => openContentForm(null, date)} onReschedule={rescheduleContent} />
            ) : contentView === "kanban" ? (
              <div className="bg-slate-50/50">
                <ContentKanban contents={filteredContents} viewer={contentViewer} onOpen={(c) => setOpenContentId(c.id)} onStatusChange={changeContentStatus} />
              </div>
            ) : (
              <ContentListTable
                contents={filteredContents}
                viewer={contentViewer}
                onOpen={(c) => setOpenContentId(c.id)}
                onEdit={(c) => openContentForm(c)}
                onDelete={(id) => deleteFromDashboard("contents", "contents", id, "Konten dihapus")}
                onStatusChange={changeContentStatus}
              />
            )}
          </WorkspaceCard>
        );

      case "finance":
        if (role !== null && !isAdmin) {
          return (
            <WorkspaceCard>
              <EmptyState icon={Lock} title="Khusus Admin & Founder" description="Data keuangan hanya dapat diakses oleh Admin dan Founder." />
            </WorkspaceCard>
          );
        }
        return (
          <FinanceView
            isFounder={isFounder}
            projects={projects}
            invoices={invoices}
            teams={teams}
            onInvoicesChanged={() => void mutateDashboard()}
            onOpenInvoices={() => handleTabChange("invoices")}
            onOpenProject={(projectId) => {
              const p = projects.find((item) => item.id === projectId);
              if (p) openProjectDetail(p);
            }}
          />
        );

      case "quotations":
        if (role !== null && !isAdmin) {
          return (
            <WorkspaceCard>
              <EmptyState icon={Lock} title="Khusus Admin & Founder" description="Pipeline penawaran hanya dapat diakses oleh Admin dan Founder." />
            </WorkspaceCard>
          );
        }
        return <QuotationPipeline projects={projects} isFounder={isFounder} onOpenProject={openProjectFromNotification} onProjectsChanged={() => void mutateDashboard()} />;

      case "invoices":
        if (role !== null && !isAdmin) {
          return (
            <WorkspaceCard>
              <EmptyState icon={Lock} title="Khusus Admin & Founder" description="Data tagihan dan keuangan hanya dapat diakses oleh Admin dan Founder." />
            </WorkspaceCard>
          );
        }
        return (
          <WorkspaceCard>
            <SectionHeader title="Tagihan & Invoice" count={filteredInvoices.length} countLabel="tagihan" buttonText="Buat Tagihan" isAdmin={isAdmin} onAdd={openNewInvoice} />
            {searchBar}
            <InvoiceTable
              invoices={invoicePage.pageItems}
              exportInvoices={filteredInvoices}
              isAdmin={isAdmin}
              canDelete={isFounder}
              agencyProfile={agencyProfile}
              projects={projects}
              signAsFounder={isFounder}
              onEdit={(inv) => {
                setEditingInvoice(inv);
                setIsInvoiceModalOpen(true);
              }}
              onDelete={(id) => deleteFromDashboard("invoices", "invoices", id, "Tagihan dihapus")}
              onCalculateFee={(inv) => {
                setSelectedInvoiceForFee(inv);
                setIsFeeModalOpen(true);
              }}
              onRecordPayment={setPaymentInvoice}
              onChanged={() => void mutateDashboard()}
            />
            <Pagination currentPage={invoicePage.currentPage} totalPages={invoicePage.totalPages} totalItems={invoicePage.totalItems} startIndex={invoicePage.startIndex} endIndex={invoicePage.endIndex} onPageChange={changePage(invoicePage.setPage)} />
          </WorkspaceCard>
        );

      case "pricelist":
        return (
          <WorkspaceCard>
            <SectionHeader
              title="Standar Harga Layanan"
              count={filteredPricelists.length}
              countLabel="item"
              buttonText="Tambah Item"
              isAdmin={isAdmin}
              onAdd={() => {
                setEditingPricelist(null);
                setIsPricelistModalOpen(true);
              }}
            />
            {searchBar}
            <PricelistTable
              pricelists={pricelistPage.pageItems}
              startIndex={pricelistPage.startIndex}
              isAdmin={isAdmin}
              onEdit={(item) => {
                setEditingPricelist(item);
                setIsPricelistModalOpen(true);
              }}
              onDelete={(id) => deleteFromDashboard("pricelists", "pricelists", id, "Item harga dihapus")}
            />
            <Pagination currentPage={pricelistPage.currentPage} totalPages={pricelistPage.totalPages} totalItems={pricelistPage.totalItems} startIndex={pricelistPage.startIndex} endIndex={pricelistPage.endIndex} onPageChange={changePage(pricelistPage.setPage)} />
          </WorkspaceCard>
        );

      case "tasks": {
        // Proyek yang boleh diberi tugas oleh pengguna ini
        const taskProjects = isAdmin ? projects : projects.filter((p) => p.team_members?.some((m) => m.id === currentUserId));
        return (
          <WorkspaceCard>
            <SectionHeader title="Tugas Tim" count={tasks.length} countLabel="tugas" buttonText="Tugas baru" isAdmin={taskProjects.length > 0} onAdd={() => setTaskModal({ open: true, task: null })}>
              {isAdmin && (
                <div className="flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Tampilan tugas">
                  {(
                    [
                      { mode: "list", icon: LayoutList, label: "Daftar" },
                      { mode: "recap", icon: BarChart3, label: "Rekap tim" },
                    ] as const
                  ).map(({ mode, icon: Icon, label }) => (
                    <button
                      key={mode}
                      onClick={() => setTaskView(mode)}
                      aria-pressed={taskView === mode}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition ${taskView === mode ? "bg-surface text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                    >
                      <Icon size={15} />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </SectionHeader>
            {!(isAdmin && taskView === "recap") && searchBar}
            {role === null || (!tasksRes && !tasksError) ? (
              <FeatureLoading />
            ) : isAdmin && taskView === "recap" ? (
              <TaskRecap tasks={tasks} teams={teams} currentUserId={currentUserId} />
            ) : (
              <TaskBoard
                tasks={tasks}
                projects={projects}
                teams={teams}
                isAdmin={isAdmin}
                currentUserId={currentUserId}
                search={query}
                onChangeStatus={changeTaskStatus}
                onEdit={(task) => setTaskModal({ open: true, task })}
                onDelete={deleteTask}
                onOpenProject={(projectId) => {
                  const p = projects.find((item) => item.id === projectId);
                  if (p) openProjectDetail(p);
                }}
                onOpenTask={(task) => setOpenTask({ id: task.id })}
              />
            )}
          </WorkspaceCard>
        );
      }

      case "meetings":
        return (
          <WorkspaceCard>
            <SectionHeader title="Jurnal Rapat & Penugasan" count={filteredMeetings.length} countLabel="jurnal" buttonText="Buat Jurnal" isAdmin={isAdmin} onAdd={openNewMeeting} />
            {searchBar}
            {!meetingsRes && !meetingsError ? (
              <FeatureLoading />
            ) : (
              <MeetingTable
                meetings={filteredMeetings}
                isAdmin={isAdmin}
                currentUserId={currentUserId}
                onEdit={(meeting) => {
                  setEditingMeeting(meeting);
                  setIsMeetingModalOpen(true);
                }}
                onDelete={(id) =>
                  deleteData(`${API}/api/meetings/${id}`, "Jurnal rapat dihapus", fetchMeetings, () =>
                    void mutateMeetings((current: any) => (current ? { ...current, data: (current.data || []).filter((m: MeetingNote) => m.id !== id) } : current), { revalidate: false }),
                  )
                }
                onToggleAction={async (actionId) => {
                  try {
                    const res = await fetchWithAuth(`${API}/api/meetings/actions/${actionId}/status`, { method: "PATCH" });
                    if (!res.ok) {
                      const data = await res.json().catch(() => ({}));
                      throw new Error(data.error || "Gagal mengubah status tugas");
                    }
                    fetchMeetings();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Gagal mengubah status tugas");
                  }
                }}
              />
            )}
          </WorkspaceCard>
        );

      case "settings":
        return (
          <div className="animate-in">
            <SettingsView onSuccess={mutateDashboard} canEditAgency={isFounder} canManageTemplates={isAdmin} />
          </div>
        );

      default:
        return null;
    }
  };

  if (isLoading) return <DashboardSkeleton />;

  const current = NAV_BY_ID[activeTab];
  const CurrentIcon = current.icon;
  const isOverview = activeTab === "dashboard";
  const todayLabel = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-slate-900">
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: {
            borderRadius: "12px",
            fontSize: "14px",
            padding: "10px 14px",
            boxShadow: "0 10px 30px -10px rgba(15,23,42,.25)",
            // Ikut tema terang/gelap
            background: "var(--color-surface)",
            color: "var(--color-slate-900)",
            border: "1px solid var(--color-slate-200)",
          },
        }}
      />

      {/* TOP BAR MOBILE */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200/80 bg-surface/90 px-3 backdrop-blur md:hidden">
        <button onClick={() => setIsMobileMenuOpen(true)} aria-label="Buka menu" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100">
          <Menu size={20} />
        </button>
        <div className="flex items-center gap-2">
          <BrandMark className="h-7 w-7 rounded-lg p-0.5" />
          <span className="text-sm font-semibold text-slate-900">{current.label}</span>
        </div>
        <div className="flex items-center">
          {role !== null && <NotificationBell className="md:hidden" onOpenTask={openTaskFromNotification} onOpenContent={openContentFromNotification} onOpenProject={openProjectFromNotification} onOpenInvoices={() => handleTabChange("invoices")} onOpenQuotations={() => handleTabChange("quotations")} onOpenFinance={() => handleTabChange("finance")} onNewNotifications={() => void mutateTasks()} />}
          <button onClick={() => setIsPaletteOpen(true)} aria-label="Cari atau jalankan perintah" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100">
            <Search size={20} />
          </button>
        </div>
      </header>

      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        isAdmin={isAdmin}
        role={role}
        onLogout={() => void logout()}
        badges={sidebarBadges}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={toggleSidebar}
        isMobileOpen={isMobileMenuOpen}
        setIsMobileOpen={setIsMobileMenuOpen}
      />

      <main id="workspace-scroll" className={`h-dvh flex-1 overflow-y-auto pt-14 transition-[margin] duration-300 ease-out md:pt-0 ${isSidebarCollapsed ? "md:ml-[76px]" : "md:ml-64"}`}>
        <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pt-8 lg:px-8">
          {/* HEADER HALAMAN */}
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-start gap-3">
              {!isOverview && (
                <span className="mt-0.5 hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-surface text-primary shadow-sm sm:flex">
                  <CurrentIcon size={20} />
                </span>
              )}
              <div>
                {isOverview && <p className="mb-1 text-sm font-medium capitalize text-slate-500">{todayLabel}</p>}
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">
                  {isOverview ? `${greeting()}${role ? `, ${role}` : ""} 👋` : current.label}
                </h1>
                <p className="mt-1 text-sm text-slate-500">{current.description}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isDashboardValidating && !isLoading && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400" aria-live="polite">
                  <RefreshCw size={12} className="animate-spin" /> Menyinkronkan
                </span>
              )}
              {isOverview && isAdmin && (
                <>
                  <QuickAction icon={ClipboardCheck} label="Jurnal Rapat" onClick={openNewMeeting} />
                  <QuickAction icon={Receipt} label="Buat Tagihan" onClick={openNewInvoice} />
                  <button onClick={openNewProject} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-white shadow-sm shadow-primary/20 transition hover:bg-primary-dark active:scale-[0.98]">
                    <Plus size={16} strokeWidth={2.5} /> Proyek Baru
                  </button>
                </>
              )}
              {isAdmin && <QuickAction icon={History} label="Riwayat Tim" onClick={() => setIsActivityPanelOpen(true)} />}
              {role !== null && <NotificationBell className="hidden md:block" onOpenTask={openTaskFromNotification} onOpenContent={openContentFromNotification} onOpenProject={openProjectFromNotification} onOpenInvoices={() => handleTabChange("invoices")} onOpenQuotations={() => handleTabChange("quotations")} onOpenFinance={() => handleTabChange("finance")} onNewNotifications={() => void mutateTasks()} />}
              <button
                onClick={() => setIsPaletteOpen(true)}
                className="hidden h-9 items-center gap-2 rounded-lg border border-slate-200 bg-surface pl-3 pr-1.5 text-sm text-slate-400 shadow-sm transition hover:border-slate-300 hover:text-slate-600 md:inline-flex"
              >
                <Search size={15} />
                <span className="pr-4">Cari cepat…</span>
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 font-sans text-[11px] text-slate-500">Ctrl K</kbd>
              </button>
            </div>
          </div>

          {dashboardError && !dashboardRes ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-surface px-6 py-16 text-center">
              <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
                <WifiOff size={22} />
              </span>
              <h2 className="text-base font-semibold text-slate-900">Data workspace gagal dimuat</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">Periksa koneksi internet atau server, lalu coba lagi.</p>
              <button onClick={() => mutateDashboard()} className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-sm font-semibold text-on-ink hover:bg-ink/90">
                <RefreshCw size={15} /> Coba lagi
              </button>
            </div>
          ) : (
            <div key={activeTab} className="animate-in">
              {renderActiveTab()}
            </div>
          )}
        </div>
      </main>

      <CommandPalette isOpen={isPaletteOpen} onClose={() => setIsPaletteOpen(false)} items={paletteItems} records={paletteRecords} />

      {/* MODAL & PANEL */}
      {isDetailPanelOpen && <ProjectDetailPanel isOpen onClose={() => setIsDetailPanelOpen(false)} project={projects.find((p) => p.id === selectedProject?.id) || null} onRefresh={mutateDashboard} isAdmin={isAdmin} isFounder={isFounder} currentUserId={currentUserId} teams={teams} />}
      {openTaskData && (
        <TaskDetailDrawer
          key={`${openTaskData.id}-${openTask?.startReturn ? "return" : "view"}`}
          task={openTaskData}
          onClose={() => setOpenTask(null)}
          isAdmin={isAdmin}
          currentUserId={currentUserId}
          isProjectMember={!!projects.find((p) => p.id === openTaskData.project_id)?.team_members?.some((m) => m.id === currentUserId)}
          startReturn={openTask?.startReturn}
          onChangeStatus={changeTaskStatus}
          onEdit={(task) => setTaskModal({ open: true, task })}
          onOpenProject={(projectId) => {
            const p = projects.find((item) => item.id === projectId);
            if (p) {
              setOpenTask(null);
              openProjectDetail(p);
            }
          }}
          onCommentsChanged={() => void mutateTasks()}
        />
      )}
      {taskModal.open && (
        <TaskModal
          isOpen
          onClose={() => setTaskModal({ open: false, task: null })}
          onSaved={() => void mutateTasks()}
          task={taskModal.task}
          projects={isAdmin ? projects : projects.filter((p) => p.team_members?.some((m) => m.id === currentUserId))}
          teams={teams}
        />
      )}
      {isProjectModalOpen && <ProjectModal isOpen onClose={() => setIsProjectModalOpen(false)} onSuccess={mutateDashboard} teams={teams} editData={editingProject} clients={clients} categories={categories} />}
      {isClientModalOpen && <ClientModal isOpen onClose={() => setIsClientModalOpen(false)} onSuccess={mutateDashboard} editData={editingClient} />}
      {isMenteeModalOpen && <MenteeModal isOpen onClose={() => setIsMenteeModalOpen(false)} onSuccess={mutateDashboard} teams={teams} editData={editingMentee} />}
      {isTeamModalOpen && (
        <TeamModal
          isOpen={isTeamModalOpen}
          onClose={() => setIsTeamModalOpen(false)}
          onSubmit={async (e) => {
            e.preventDefault();
            setIsSubmittingTeam(true);

            try {
              const url = editingTeam ? `${API}/api/teams/${editingTeam.id}` : `${API}/api/teams/`;
              const method = editingTeam ? "PUT" : "POST";

              const res = await fetchWithAuth(url, {
                method,
                body: JSON.stringify(teamFormData),
              });

              const data = await res.json();
              if (!res.ok) throw new Error(data.error || "Gagal menyimpan data tim");

              toast.success(editingTeam ? "Data anggota diperbarui" : "Anggota baru ditambahkan");
              mutateDashboard();

              setIsTeamModalOpen(false);
            } catch (err: any) {
              toast.error(err.message);
            } finally {
              setIsSubmittingTeam(false);
            }
          }}
          isSubmitting={isSubmittingTeam}
          formData={teamFormData}
          setFormData={setTeamFormData}
          isEditMode={!!editingTeam}
          canAssignPrivileged={isFounder}
          lockRole={!isFounder && !!editingTeam && editingTeam.id === currentUserId}
        />
      )}
      {isActivityPanelOpen && <ActivityPanel isOpen onClose={() => setIsActivityPanelOpen(false)} activities={activities} />}
      {isCredentialPanelOpen && <CredentialPanel isOpen onClose={() => setIsCredentialPanelOpen(false)} client={selectedClientForVault} />}
      {isContentModalOpen && <ContentModal isOpen onClose={() => setIsContentModalOpen(false)} onSuccess={mutateDashboard} editData={editingContent} teams={teams} initialPublishDate={contentDraftDate} currentUserId={currentUserId} />}
      {openContent && (
        <ContentDetailDrawer
          content={openContent}
          viewer={contentViewer}
          onClose={() => setOpenContentId(null)}
          onEdit={(c) => openContentForm(c)}
          onDelete={(id) => deleteFromDashboard("contents", "contents", id, "Konten dihapus")}
          onStatusChange={changeContentStatus}
          onCommentsChanged={() => void mutateDashboard()}
        />
      )}
      {isInvoiceModalOpen && <InvoiceModal isOpen onClose={() => setIsInvoiceModalOpen(false)} onSuccess={mutateDashboard} editData={editingInvoice} projects={projects} />}
      {paymentInvoice && (
        <InvoicePaymentModal invoice={paymentInvoice} invoices={invoices} projects={projects} teams={teams} onClose={() => setPaymentInvoice(null)} onSaved={() => void mutateDashboard()} />
      )}
      {isFeeModalOpen && <FeeCalculatorModal isOpen readOnly={!isFounder} onClose={() => setIsFeeModalOpen(false)} invoice={selectedInvoiceForFee} project={projects.find((p) => p.id === selectedInvoiceForFee?.project_id)} />}
      {isPricelistModalOpen && <PricelistModal isOpen onClose={() => setIsPricelistModalOpen(false)} onSuccess={mutateDashboard} editData={editingPricelist} categories={categories} />}
      {isMeetingModalOpen && <MeetingModal isOpen onClose={() => setIsMeetingModalOpen(false)} project={null} teams={teams} onRefresh={fetchMeetings} editData={editingMeeting} />}
    </div>
  );
}

function QuickAction({ icon: Icon, label, onClick }: { icon: React.ComponentType<{ size?: number }>; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-surface px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50">
      <Icon size={16} /> <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function ViewToggle({ value, onChange, withCalendar = false }: { value: ViewMode; onChange: (mode: ViewMode) => void; withCalendar?: boolean }) {
  const options = [
    ...(withCalendar ? [{ mode: "calendar", icon: CalendarDays, label: "Kalender" } as const] : []),
    { mode: "kanban", icon: KanbanSquare, label: "Papan" } as const,
    { mode: "list", icon: LayoutList, label: "Daftar" } as const,
  ];
  return (
    <div className="flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Tampilan">
      {options.map(({ mode, icon: Icon, label }) => (
        <button
          key={mode}
          onClick={() => onChange(mode)}
          aria-pressed={value === mode}
          title={`Tampilan ${label.toLowerCase()}`}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition ${value === mode ? "bg-surface text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
          <Icon size={15} />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}
