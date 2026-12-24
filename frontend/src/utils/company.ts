import useSWR from "swr";
import { fetchWithAuth } from "@/utils/fetchApi";

const API = process.env.NEXT_PUBLIC_API_URL;

/** Identitas badan usaha yang tampil di kop surat, kontrak, quotation, dan invoice. */
export interface CompanyInfo {
  /** Nama resmi badan usaha, mis. "PT Jalcode Solusi Digital". */
  legalName: string;
  /** Nama & jabatan penanda tangan yang mewakili perusahaan. */
  director: string;
  directorTitle: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  instagram: string;
  nib: string;
  npwp: string;
  ahu: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
}

/** Bawaan sesuai brand guide v1.0. Rekening sementara memakai rekening lama sampai rekening PT diisi di Pengaturan. */
export const DEFAULT_COMPANY: CompanyInfo = {
  legalName: "PT Jalcode Solusi Digital",
  director: "Muhammad Alwi",
  directorTitle: "Direktur",
  address: "Jl. Mannuruki No.13B Blok D3, Tamalate, Makassar 90223",
  phone: "0888-0420-7761",
  email: "jalcodeid@gmail.com",
  website: "jalcode.id",
  instagram: "@jalcode.id",
  nib: "",
  npwp: "",
  ahu: "",
  bankName: "Bank Negara Indonesia (BNI)",
  bankAccountName: "Muhammad Alwi",
  bankAccountNumber: "1851048968",
};

/**
 * Identitas untuk dokumen tanda tangan yang dibekukan sebelum Jalcode berstatus PT
 * (payload lama tanpa `company`), supaya isi dokumen yang sudah ditandatangani tidak berubah.
 */
export const LEGACY_COMPANY: CompanyInfo = {
  ...DEFAULT_COMPANY,
  legalName: "Jalcode",
  directorTitle: "Founder",
  address: "Makassar, Sulawesi Selatan",
};

/** Bentuk data profil agensi dari API (`/api/agency/` atau payload dashboard). */
export interface AgencyProfileData {
  id?: number;
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  logo?: string;
  title?: string;
  address?: string;
  website?: string;
  instagram?: string;
  nib?: string;
  npwp?: string;
  ahu?: string;
  bank_name?: string;
  bank_account_name?: string;
  bank_account_number?: string;
}

const pick = (value: string | undefined | null, fallback: string) => value?.trim() || fallback;

/**
 * Gabungkan profil agensi dengan bawaan. Kontak & penanda tangan jatuh ke bawaan bila kosong;
 * NIB/NPWP/AHU tidak punya bawaan sehingga barisnya disembunyikan bila belum diisi.
 * Rekening hanya diambil dari profil bila ketiganya lengkap, agar tidak tercampur dengan rekening bawaan.
 */
export function companyFromAgency(agency?: AgencyProfileData | null): CompanyInfo {
  if (!agency) return DEFAULT_COMPANY;
  const bankComplete = !!(agency.bank_name?.trim() && agency.bank_account_name?.trim() && agency.bank_account_number?.trim());
  return {
    legalName: pick(agency.company, DEFAULT_COMPANY.legalName),
    director: pick(agency.name, DEFAULT_COMPANY.director),
    directorTitle: pick(agency.title, DEFAULT_COMPANY.directorTitle),
    address: pick(agency.address, DEFAULT_COMPANY.address),
    phone: pick(agency.phone, DEFAULT_COMPANY.phone),
    email: pick(agency.email, DEFAULT_COMPANY.email),
    website: pick(agency.website, DEFAULT_COMPANY.website),
    instagram: pick(agency.instagram, DEFAULT_COMPANY.instagram),
    nib: agency.nib?.trim() ?? "",
    npwp: agency.npwp?.trim() ?? "",
    ahu: agency.ahu?.trim() ?? "",
    bankName: bankComplete ? agency.bank_name!.trim() : DEFAULT_COMPANY.bankName,
    bankAccountName: bankComplete ? agency.bank_account_name!.trim() : DEFAULT_COMPANY.bankAccountName,
    bankAccountNumber: bankComplete ? agency.bank_account_number!.trim() : DEFAULT_COMPANY.bankAccountNumber,
  };
}

export const AGENCY_KEY = `${API}/api/agency/`;

const agencyFetcher = async (url: string): Promise<AgencyProfileData | null> => {
  const res = await fetchWithAuth(url);
  if (!res.ok) throw new Error("Gagal memuat profil agensi");
  const json = await res.json();
  return json?.data ?? null;
};

/** Identitas perusahaan terkini untuk dokumen yang dibuat dari dashboard (butuh login). */
export function useCompany(): CompanyInfo {
  const { data } = useSWR(AGENCY_KEY, agencyFetcher, { revalidateOnFocus: false });
  return companyFromAgency(data);
}
