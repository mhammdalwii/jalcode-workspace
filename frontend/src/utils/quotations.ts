import useSWR from "swr";
import { fetchWithAuth } from "@/utils/fetchApi";
import type { BadgeTone } from "@/components/ui/kit";

const API = process.env.NEXT_PUBLIC_API_URL;
export const QUOTATION_API = `${API}/api/quotations`;
export const TASK_TEMPLATE_API = `${API}/api/task-templates`;

// ---- Quotation (penawaran harga) ----

export type QuotationStatus = "draft" | "sent" | "negotiation" | "accepted" | "rejected";

export interface QuotationItem {
  description: string;
  features: string;
  duration: string;
  cost: number;
}

export interface Quotation {
  id: number;
  number: string;
  project_id: number;
  project_title: string;
  project_status: string;
  client_name: string;
  status: QuotationStatus;
  status_label: string;
  service: string;
  description: string;
  tech: string;
  maintenance: number;
  includes_domain_hosting: boolean;
  items: QuotationItem[];
  total: number;
  issue_date: string;
  valid_until: string;
  sent_at: string | null;
  decided_at: string | null;
  note: string;
  created_by_id: number | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  /** Hari sejak dikirim, hanya untuk penawaran yang masih menunggu jawaban. */
  waiting_days?: number;
}

export type QuotationInput = Pick<Quotation, "service" | "description" | "tech" | "maintenance" | "includes_domain_hosting" | "items"> & { project_id: number };

export const QUOTATION_STATUS: Record<QuotationStatus, { label: string; tone: BadgeTone; hint: string }> = {
  draft: { label: "Draf", tone: "gray", hint: "Belum dikirim ke klien" },
  sent: { label: "Terkirim", tone: "blue", hint: "Menunggu jawaban klien" },
  negotiation: { label: "Negosiasi", tone: "yellow", hint: "Sedang dibahas dengan klien" },
  accepted: { label: "Diterima", tone: "green", hint: "Lanjut ke SPK" },
  rejected: { label: "Ditolak", tone: "red", hint: "Tidak berlanjut" },
};

export const QUOTATION_ORDER: QuotationStatus[] = ["draft", "sent", "negotiation", "accepted", "rejected"];

/** Status tujuan yang boleh dari setiap status (sama dengan backend). */
export const QUOTATION_NEXT: Record<QuotationStatus, QuotationStatus[]> = {
  draft: ["sent"],
  sent: ["negotiation", "accepted", "rejected", "draft"],
  negotiation: ["sent", "accepted", "rejected"],
  accepted: ["negotiation"],
  rejected: ["negotiation"],
};

/** Penawaran yang terkirim selama ini tanpa jawaban perlu di-follow up. */
export const FOLLOW_UP_DAYS = 7;

export const isQuotationOpen = (s: QuotationStatus) => s === "sent" || s === "negotiation";

const fetcher = async <T>(url: string): Promise<T> => {
  const res = await fetchWithAuth(url);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Gagal memuat data");
  return json.data as T;
};

export const isQuotationKey = (key: unknown) => typeof key === "string" && key.startsWith(QUOTATION_API);

export function useQuotations(params: { project_id?: number | null; status?: string } = {}, enabled = true) {
  const qs = new URLSearchParams();
  if (params.project_id) qs.set("project_id", String(params.project_id));
  if (params.status) qs.set("status", params.status);
  const key = enabled ? `${QUOTATION_API}${qs.toString() ? `?${qs}` : ""}` : null;
  const { data, error, isLoading, mutate } = useSWR<Quotation[]>(key, fetcher);
  return { quotations: data ?? [], error, isLoading, mutate };
}

async function request<T>(url: string, method: string, body?: unknown): Promise<T & { message?: string }> {
  const res = await fetchWithAuth(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Permintaan gagal");
  return json;
}

export const saveQuotation = (input: QuotationInput, id?: number) =>
  request<{ data: Quotation }>(id ? `${QUOTATION_API}/${id}` : QUOTATION_API, id ? "PUT" : "POST", input).then((r) => r.data);

export const changeQuotationStatus = (id: number, status: QuotationStatus, note = "") =>
  request<{ data: Quotation; message: string; project_moved: boolean }>(`${QUOTATION_API}/${id}/status`, "POST", { status, note });

export const deleteQuotation = (id: number) => request(`${QUOTATION_API}/${id}`, "DELETE");

// ---- Template tugas ----

export interface TaskTemplateItem {
  title: string;
  description: string;
  /** Tenggat N hari setelah tanggal mulai (0 = tanpa tenggat). */
  due_days: number;
}

export interface TaskTemplate {
  id: number;
  name: string;
  description: string;
  items: TaskTemplateItem[];
  created_by_id: number | null;
  created_by_name: string;
  updated_at: string;
}

export function useTaskTemplates(enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<TaskTemplate[]>(enabled ? TASK_TEMPLATE_API : null, fetcher);
  return { templates: data ?? [], error, isLoading, mutate };
}

export const saveTaskTemplate = (input: { name: string; description: string; items?: TaskTemplateItem[]; from_project_id?: number }, id?: number) =>
  request<{ data: TaskTemplate }>(id ? `${TASK_TEMPLATE_API}/${id}` : TASK_TEMPLATE_API, id ? "PUT" : "POST", input).then((r) => r.data);

export const deleteTaskTemplate = (id: number) => request(`${TASK_TEMPLATE_API}/${id}`, "DELETE");

export const applyTaskTemplate = (id: number, body: { project_id: number; start_date: string; assignee_id?: number | null; skip_existing: boolean }) =>
  request<{ message: string; created: number; skipped: number }>(`${TASK_TEMPLATE_API}/${id}/apply`, "POST", body);
