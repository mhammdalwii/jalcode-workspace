import useSWR from "swr";
import { fetchWithAuth } from "@/utils/fetchApi";

const API = process.env.NEXT_PUBLIC_API_URL;
export const FINANCE_API = `${API}/api/finance`;

export type TxType = "income" | "expense" | "transfer";
export type AccountType = "bank" | "ewallet" | "cash";

export interface FinanceCategory {
  key: string;
  label: string;
  type: Exclude<TxType, "transfer">;
  /** false = uang pemilik (modal/prive): memengaruhi saldo, bukan untung. */
  business: boolean;
}

export interface FinanceAccount {
  id: number;
  name: string;
  type: AccountType;
  type_label: string;
  opening_balance: number;
  balance: number;
  archived: boolean;
}

export interface FinanceTransaction {
  id: number;
  type: TxType;
  date: string; // YYYY-MM-DD
  amount: number;
  account_id: number;
  account_name?: string;
  to_account_id?: number | null;
  to_account_name?: string;
  category: string;
  category_label: string;
  business: boolean;
  description: string;
  project_id?: number | null;
  project_title?: string;
  invoice_id?: number | null;
  invoice_number?: string;
  member_id?: number | null;
  member_name?: string;
  receipt_url: string;
  created_by_id?: number | null;
  created_by_name?: string;
  created_at: string;
}

export interface MonthTotals {
  month: string;
  income: number;
  expense: number;
  profit: number;
  capital_in: number;
  owner_draw: number;
}

export interface CategoryTotal {
  category: string;
  label: string;
  type: TxType;
  business: boolean;
  amount: number;
}

export interface FinanceSummary {
  month: MonthTotals;
  total_balance: number;
  safe_balance: number;
  accounts: FinanceAccount[];
  by_category: CategoryTotal[];
  trend: MonthTotals[];
  receivables: { amount: number; count: number };
  commissions_unpaid: { amount: number; count: number; ready_amount: number };
}

export interface ProjectProfit {
  project_id: number;
  title: string;
  client: string;
  invoiced: number;
  received: number;
  commission_paid: number;
  other_cost: number;
  profit: number;
  commission_unpaid: number;
  receivable: number;
}

export interface Commission {
  id: number;
  invoice_id: number;
  invoice_number: string;
  invoice_status: string;
  project_id: number;
  project_title: string;
  member_id: number;
  member_name: string;
  amount: number;
  paid_at: string | null;
  transaction_id: number | null;
  client_paid: boolean;
}

export const TX_TYPE_LABEL: Record<TxType, string> = { income: "Pemasukan", expense: "Pengeluaran", transfer: "Pindah saldo" };

const fetcher = async <T>(url: string): Promise<T> => {
  const res = await fetchWithAuth(url);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Gagal memuat data keuangan");
  return json.data as T;
};

/** Semua kunci SWR keuangan diawali FINANCE_API, jadi bisa disegarkan sekaligus. */
export const isFinanceKey = (key: unknown) => typeof key === "string" && key.startsWith(FINANCE_API);

export function useFinanceMeta() {
  const { data } = useSWR<{ categories: FinanceCategory[]; account_types: Record<AccountType, string> }>(`${FINANCE_API}/meta`, fetcher, { revalidateOnFocus: false });
  return { categories: data?.categories ?? [], accountTypes: data?.account_types ?? ({} as Record<AccountType, string>) };
}

export function useFinanceSummary(month: string) {
  return useSWR<FinanceSummary>(`${FINANCE_API}/summary?month=${month}`, fetcher, { keepPreviousData: true });
}

export function useFinanceAccounts(enabled = true) {
  const { data, mutate, isLoading } = useSWR<FinanceAccount[]>(enabled ? `${FINANCE_API}/accounts` : null, fetcher);
  return { accounts: data ?? [], mutate, isLoading };
}

export function useFinanceTransactions(params: Record<string, string | number | undefined | null>, enabled = true) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  });
  return useSWR<FinanceTransaction[]>(enabled ? `${FINANCE_API}/transactions?${qs}` : null, fetcher, { keepPreviousData: true });
}

export function useFinanceProjects(enabled = true) {
  return useSWR<ProjectProfit[]>(enabled ? `${FINANCE_API}/projects` : null, fetcher);
}

export function useFinanceLocks(enabled = true) {
  const { data } = useSWR<FinanceLock[]>(enabled ? `${FINANCE_API}/locks` : null, fetcher);
  return { locks: data ?? [] };
}

export function useCommissions(status: "unpaid" | "paid", enabled = true) {
  return useSWR<Commission[]>(enabled ? `${FINANCE_API}/commissions?status=${status}` : null, fetcher);
}

/** Kirim JSON ke API keuangan; melempar Error berisi pesan dari backend. */
export async function financeRequest<T = unknown>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetchWithAuth(`${FINANCE_API}${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Permintaan gagal");
  return json.data as T;
}

export async function uploadReceipt(txId: number, file: File) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetchWithAuth(`${FINANCE_API}/transactions/${txId}/receipt`, { method: "POST", body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Gagal mengunggah bukti");
}

// ---- Tanggal ----

const pad = (n: number) => String(n).padStart(2, "0");
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const currentMonth = () => todayISO().slice(0, 7);

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
}

export const monthLabel = (month: string, style: "long" | "short" = "long") => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("id-ID", { month: style, year: "numeric" });
};

export const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
};

/** Data kuitansi satu pembayaran klien (GET /api/finance/transactions/:id/kuitansi). */
export interface KuitansiData {
  number: string;
  date: string; // YYYY-MM-DD
  amount: number;
  description: string;
  account: { name?: string; type?: string };
  invoice: { id: number; number: string; amount: number; termin_no: number; termin_total: number; termin_label: string };
  project: { id: number; title: string };
  client: { name?: string; company?: string; address?: string };
  /** Total dibayar untuk invoice ini sampai (dan termasuk) pembayaran ini. */
  paid_to_date: number;
  remaining_after: number;
}

/** Laporan keuangan bulanan (GET /api/finance/report?month=YYYY-MM). */
export interface MonthlyReport {
  month: string;
  start: string;
  end: string;
  generated_at: string;
  totals: MonthTotals;
  previous: MonthTotals;
  income_by_category: CategoryTotal[];
  expense_by_category: CategoryTotal[];
  accounts: { id: number; name: string; type: AccountType; opening: number; in: number; out: number; closing: number }[];
  income_by_project: { project_id: number | null; title: string; client: string; amount: number }[];
  /** Sisa invoice yang belum dibayar per akhir bulan. */
  receivables: { invoice_id: number; invoice_number: string; project_title: string; client: string; due_date: string; amount: number; remaining: number; overdue: boolean }[];
  invoiced: { count: number; amount: number };
  tax: { omzet: number; rate: number; pph_final: number; due_date: string };
  commissions: { paid_count: number; paid_amount: number };
  /** Terisi bila bulan ini sudah tutup buku (laporan final). */
  lock: FinanceLock | null;
  transactions: {
    id: number;
    date: string;
    type: TxType;
    category: string;
    category_label: string;
    business: boolean;
    description: string;
    account: string;
    to_account?: string;
    project?: string;
    invoice?: string;
    member?: string;
    amount: number;
  }[];
}

/** Unduh laporan bulanan sebagai file Excel (.xlsx). */
export async function downloadMonthlyReportXlsx(month: string) {
  const res = await fetchWithAuth(`${FINANCE_API}/report/export?month=${month}`);
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error || "Gagal mengunduh laporan");
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `Laporan-Keuangan-${month}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Bulan yang sudah tutup buku: transaksinya tidak bisa diubah sampai Founder membuka kunci. */
export interface FinanceLock {
  month: string; // YYYY-MM
  locked_at: string;
  locked_by_id: number | null;
  locked_by_name: string;
}
