export interface TeamMember {
  id: number;
  name: string;
  role: string;
  email: string;
}

export interface Project {
  team_members?: TeamMember[];
  team_member_id?: number;
  client_id: number;
  id: number;
  title: string;
  category: string;
  status: string;
  pic?: TeamMember;
  client?: Client;
  tasks?: Task[];
  attachments?: Attachment[];
  requirement?: ProjectRequirement;
}

export interface Client {
  id: number;
  company: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  created_at?: string;
}

export interface Mentee {
  id: number;
  name: string;
  email?: string;
  program: string;
  status: string;
  mentor_id: number;
  mentor?: {
    name: string;
    role: string;
  };
}

export type TaskStatus = "todo" | "in_progress" | "review" | "done";

/** Ringkasan anggota yang ikut dikirim bersama tugas. */
export interface TaskPerson {
  id: number;
  name: string;
  role?: string;
}

export interface Task {
  id: number;
  project_id: number;
  /** Hanya ada di daftar lintas proyek (GET /api/tasks). */
  project?: { id: number; title: string; status: string };
  title: string;
  description?: string;
  status: TaskStatus;
  /** Kompatibilitas lama: selalu sama dengan status === "done". */
  is_done: boolean;
  assignee_id?: number | null;
  assignee?: TaskPerson | null;
  created_by_id?: number | null;
  created_by?: TaskPerson | null;
  due_date?: string | null;
  completed_at?: string | null;
  /** Hanya ada di daftar lintas proyek (GET /api/tasks). */
  comment_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface TaskComment {
  id: number;
  task_id: number;
  author_id?: number | null;
  author?: TaskPerson | null;
  body: string;
  created_at: string;
}

export interface ContentComment {
  id: number;
  content_id: number;
  author_id?: number | null;
  author?: TaskPerson | null;
  body: string;
  created_at: string;
}

export type NotificationType =
  | "task_assigned"
  | "task_review"
  | "task_done"
  | "task_returned"
  | "task_comment"
  | "task_due_soon"
  | "task_overdue"
  | "content_idea"
  | "content_approved"
  | "content_rejected"
  | "content_review"
  | "content_revision"
  | "content_assigned"
  | "content_comment"
  | "content_due_soon"
  | "content_overdue"
  | "document_sign_needed"
  | "document_signed"
  | "invoice_due_soon"
  | "invoice_overdue"
  | "quotation_followup"
  | "quotation_accepted"
  | "quotation_rejected"
  | "tax_reminder";

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  task_id?: number | null;
  project_id?: number | null;
  content_id?: number | null;
  invoice_id?: number | null;
  quotation_id?: number | null;
  actor?: { id: number; name: string } | null;
  read_at?: string | null;
  created_at: string;
}

export interface Attachment {
  id: number;
  project_id: number;
  file_name: string;
  file_url: string;
  file_type: string;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  user_id: number;
  user: TeamMember;
  action: string;
  target: string;
  created_at: string;
}

export interface Credential {
  id: number;
  client_id: number;
  type: string;
  url: string;
  username: string;
  password: string; // yang ini sudah versi Decrypt (asli)
  expiry_date: string;
  notes: string;
  created_at: string;
}

export interface ContentPlan {
  id: number;
  title: string;
  platform: string[];
  status: string; // "Ide", "Drafting", "Review", "Terjadwal", "Publish", "Ditolak"
  pillar?: string;
  /** Bentuk konten: Carousel, Reels / Video, Artikel, dll. */
  format?: string;
  /** Caption / naskah final yang siap diunggah. */
  caption?: string;
  priority?: string;
  asset_url?: string;
  start_date?: string;
  publish_date: string | null;
  pics: TeamMember[];
  notes: string;
  /** Jumlah komentar diskusi. */
  comment_count?: number;
  /** Pembuat konten (null untuk data lama). */
  created_by_id?: number | null;
  created_at: string;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  project_id: number;
  project_title: string;
  client_name: string;
  amount: number;
  status: string; // "Unpaid", "Paid", "Overdue"
  issue_date: string;
  due_date: string;
  service_type: string;
  notes: string;
  items?: InvoiceItem[];
  created_at: string;
  /** Total pembayaran yang tercatat di kas & sisanya (0 bila lunas). */
  paid_amount?: number;
  remaining_amount?: number;
  /** Invoice termin dari SPK (0/kosong = invoice biasa). */
  termin_no?: number;
  termin_total?: number;
  termin_label?: string;
}

export interface InvoiceItem {
  id?: number;
  description: string;
  quantity: number;
  price: number;
  total: number;
}

export interface Pricelist {
  id: number;
  service_name: string;
  category: string;
  price: number;
  description: string;
  created_at?: string;
}

export interface Category {
  id: number;
  name: string;
}

export interface RequirementFeature {
  id?: number;
  title: string;
  description: string;
}

export interface ProjectRequirement {
  id?: number;
  project_id: number;
  business_goal: string;
  target_audience: string;
  design_preferences: string;
  tech_stack: string;
  notes: string;
  features: RequirementFeature[];
}

export interface MeetingActionItem {
  id?: number;
  meeting_id?: number;
  task: string;
  pic_ids?: number[];
  pics?: TeamMember[];
  is_done?: boolean;
}

export interface MeetingNote {
  id?: number;
  project_id?: number | null;
  title: string;
  date: string;
  notes: string;
  action_items: MeetingActionItem[];
  created_at?: string;
}
