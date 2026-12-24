import useSWR from "swr";
import type { Client, Project } from "@/types";
import type { BadgeTone } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";
import type { CompanyInfo } from "@/utils/company";

const API = process.env.NEXT_PUBLIC_API_URL;

export type SignDocType = "spk" | "bast";
export type SignatureStatus = "pending" | "signed" | "cancelled" | "expired";

/** Data proyek minimal yang dibekukan ke dalam dokumen (tidak ikut berubah bila proyek diedit). */
export type DocProject = Pick<Project, "id" | "title"> & { client?: Pick<Client, "name" | "company" | "address" | "phone"> | null };

export interface SPKData {
  duration: string;
  cost: number;
  dpPercent: number;
  t2Percent: number;
  revisions: number;
  maintenance: number;
}

export interface BASTData {
  spkNumber: string;
  spkDate: string;
  warrantyMonths: number;
  assets: string[];
}

export interface DocPerson {
  id: number;
  name: string;
  role: string;
}

/** `company`: identitas perusahaan saat link dibuat; kosong pada dokumen lama (sebelum berstatus PT). */
export type SPKPayload = { project: DocProject; spkData: SPKData; pj: DocPerson | null; doc_date: string; company?: CompanyInfo };
export type BASTPayload = { project: DocProject; bastData: BASTData; doc_date: string; company?: CompanyInfo };
export type SignPayload = SPKPayload | BASTPayload;

/** Data tanda tangan yang sama-sama dipakai tampilan internal dan halaman publik klien. */
export interface SignatureDocFields {
  doc_type: SignDocType;
  payload: SignPayload;
  status: SignatureStatus;
  expires_at: string;
  issuer_name: string;
  issuer_signature?: string;
  issuer_signed_at?: string | null;
  signer_name?: string;
  signer_signature?: string;
  signed_at?: string | null;
}

export interface SignatureRequest extends SignatureDocFields {
  id: number;
  project_id: number;
  issuer_id?: number | null;
  signer_ip?: string;
  signer_user_agent?: string;
  created_by_id?: number | null;
  created_at: string;
  /** Hanya untuk Founder/Admin dan selama link masih menunggu klien. */
  token?: string;
}

export interface PublicSignature extends SignatureDocFields {
  project_title: string;
}

export const DOC_LABEL: Record<SignDocType, string> = { spk: "SPK", bast: "BAST" };
export const DOC_TITLE: Record<SignDocType, string> = { spk: "Surat Perjanjian Kerja", bast: "Berita Acara Serah Terima" };

/** Status yang dilihat tim: link yang sudah ditandatangani klien tapi belum oleh Jalcode diberi label tersendiri. */
export function signatureStatusMeta(r: SignatureDocFields): { label: string; tone: BadgeTone } {
  switch (r.status) {
    case "signed":
      return r.issuer_signature ? { label: "Selesai", tone: "green" } : { label: "Menunggu TTD Jalcode", tone: "yellow" };
    case "cancelled":
      return { label: "Dibatalkan", tone: "gray" };
    case "expired":
      return { label: "Kedaluwarsa", tone: "red" };
    default:
      return { label: "Menunggu klien", tone: "blue" };
  }
}

export const signLinkFor = (token: string) => `${window.location.origin}/tanda-tangan/${token}`;

/** Nomor lokal (08…) diubah ke format internasional untuk wa.me. */
export function whatsappUrl(text: string, phone?: string | null) {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  return `https://wa.me/${digits.length >= 9 ? digits : ""}?text=${encodeURIComponent(text)}`;
}

export function signInviteMessage(docType: SignDocType, projectTitle: string, link: string) {
  return `Halo, berikut ${DOC_TITLE[docType]} (${DOC_LABEL[docType]}) untuk proyek "${projectTitle}" dari Jalcode. Silakan baca lalu tanda tangani lewat link ini (berlaku 7 hari):\n${link}`;
}

export function docProject(p: Project): DocProject {
  return {
    id: p.id,
    title: p.title,
    client: p.client ? { name: p.client.name, company: p.client.company, address: p.client.address, phone: p.client.phone } : null,
  };
}

/** Format tanggal untuk keterangan tanda tangan elektronik, mis. "14 Des 2026, 10.20". */
export const signedAtLabel = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

// ---- Tanda tangan tersimpan milik pengguna yang login ----

export const MY_SIGNATURE_KEY = `${API}/api/me/signature`;

const mySignatureFetcher = async (url: string): Promise<string> => {
  const res = await fetchWithAuth(url);
  if (!res.ok) throw new Error("Gagal memuat tanda tangan");
  const json = await res.json();
  return json?.data?.image ?? "";
};

export function useMySignature(enabled = true) {
  const { data, isLoading, mutate } = useSWR(enabled ? MY_SIGNATURE_KEY : null, mySignatureFetcher, { revalidateOnFocus: false });
  return { signature: data ?? "", isLoading, mutate };
}

// ---- Daftar permintaan tanda tangan per proyek ----

export const signatureRequestsKey = (projectId: number) => `${API}/api/projects/${projectId}/signature-requests`;

const requestsFetcher = async (url: string): Promise<SignatureRequest[]> => {
  const res = await fetchWithAuth(url);
  if (!res.ok) throw new Error("Gagal memuat dokumen tanda tangan");
  const json = await res.json();
  return json?.data ?? [];
};

export function useSignatureRequests(projectId: number | null | undefined) {
  const { data, isLoading, error, mutate } = useSWR(projectId ? signatureRequestsKey(projectId) : null, requestsFetcher, { revalidateOnFocus: true });
  return { requests: data ?? [], isLoading, error, mutate };
}

export async function createSignatureRequest(projectId: number, docType: SignDocType, payload: SignPayload, issuerId: number): Promise<SignatureRequest> {
  const res = await fetchWithAuth(signatureRequestsKey(projectId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ doc_type: docType, payload, issuer_id: issuerId }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Gagal membuat link tanda tangan");
  return json.data as SignatureRequest;
}
