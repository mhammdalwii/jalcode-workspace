"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CalendarClock, CheckCircle2, FileSignature, Loader2, Printer, ShieldCheck, ZoomIn, ZoomOut } from "lucide-react";
import { useReactToPrint } from "react-to-print";
import BrandMark from "@/components/ui/BrandMark";
import SignaturePad from "@/components/ui/SignaturePad";
import SignedDocument from "@/components/pdf/SignedDocument";
import { Button, Field, cn, inputClass } from "@/components/ui/kit";
import { DOC_LABEL, DOC_TITLE, signedAtLabel, type PublicSignature } from "@/utils/signatures";

const API = process.env.NEXT_PUBLIC_API_URL;

type LoadState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; doc: PublicSignature };

/** Halaman publik untuk klien: baca dokumen, ketik nama, setujui, lalu tanda tangan. Tanpa login. */
export default function SignDocumentPage({ token }: { token: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`${API}/api/public/sign/${encodeURIComponent(token)}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) setState({ kind: "error", message: json?.error || "Dokumen tidak dapat dibuka. Minta link baru ke tim Jalcode." });
        else setState({ kind: "ready", doc: json.data as PublicSignature });
      } catch {
        if (alive) setState({ kind: "error", message: "Tidak dapat terhubung. Periksa koneksi internet lalu muat ulang halaman." });
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b border-slate-200/70 bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <BrandMark />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">Jalcode</p>
            <p className="truncate text-xs text-slate-500">Tanda tangan dokumen elektronik</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
            <ShieldCheck size={14} /> Link pribadi
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
        {state.kind === "loading" && (
          <div className="flex flex-col items-center gap-3 py-24 text-sm text-slate-500">
            <Loader2 className="animate-spin" size={22} /> Memuat dokumen…
          </div>
        )}
        {state.kind === "error" && <Notice tone="red" title="Link tidak dapat dipakai" message={state.message} />}
        {state.kind === "ready" && <SignFlow token={token} doc={state.doc} onSigned={(doc) => setState({ kind: "ready", doc })} />}
      </main>
    </div>
  );
}

function SignFlow({ token, doc, onSigned }: { token: string; doc: PublicSignature; onSigned: (doc: PublicSignature) => void }) {
  const clientName = doc.payload.project.client?.name ?? "";
  const [name, setName] = useState(clientName);
  const [agree, setAgree] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const docRef = useRef<HTMLDivElement>(null);
  const print = useReactToPrint({ contentRef: docRef, documentTitle: `${DOC_LABEL[doc.doc_type]}_Jalcode_${doc.project_title.replace(/\s+/g, "_")}` });

  const signed = doc.status === "signed";
  const canSign = doc.status === "pending";
  const ready = name.trim().length >= 2 && agree && !!signature;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/public/sign/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), agree, signature }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Gagal menyimpan tanda tangan, coba lagi");
      onSigned(json.data as PublicSignature);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan tanda tangan, coba lagi");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">{DOC_LABEL[doc.doc_type]}</p>
        <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">{DOC_TITLE[doc.doc_type]}</h1>
        <p className="mt-1 text-sm text-slate-500">Proyek {doc.project_title}</p>
      </div>

      {signed && (
        <Notice
          tone="green"
          title="Dokumen sudah ditandatangani"
          message={`Ditandatangani oleh ${doc.signer_name} pada ${signedAtLabel(doc.signed_at)}. Simpan salinan PDF untuk arsip Anda.`}
          action={
            <Button icon={Printer} onClick={print}>
              Simpan PDF
            </Button>
          }
        />
      )}
      {doc.status === "expired" && <Notice tone="red" title="Link sudah kedaluwarsa" message="Minta link baru ke tim Jalcode untuk menandatangani dokumen ini." />}
      {doc.status === "cancelled" && <Notice tone="red" title="Link sudah dibatalkan" message="Minta link baru ke tim Jalcode." />}
      {canSign && (
        <p className="flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700">
          <CalendarClock size={14} className="shrink-0" /> Baca dokumen di bawah, lalu tanda tangani sebelum {signedAtLabel(doc.expires_at)}.
        </p>
      )}

      {/* DOKUMEN */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-100">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 bg-surface px-4 py-2.5">
          <span className="text-xs font-medium text-slate-500">Isi dokumen</span>
          <button type="button" onClick={() => setZoomed((z) => !z)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition hover:bg-primary/5">
            {zoomed ? <ZoomOut size={14} /> : <ZoomIn size={14} />} {zoomed ? "Perkecil" : "Perbesar"}
          </button>
        </div>
        <div className="overflow-auto p-3 sm:p-5">
          <div className={cn("light-scope mx-auto w-fit overflow-hidden rounded-sm bg-white shadow-lg ring-1 ring-slate-200", zoomed ? "[zoom:0.8] sm:[zoom:1]" : "[zoom:0.44] sm:[zoom:0.75] md:[zoom:0.85]")}>
            <SignedDocument ref={docRef} doc={doc} draftClientSignature={canSign ? signature : null} draftClientName={canSign ? name.trim() : null} />
          </div>
        </div>
      </section>

      {/* FORM TANDA TANGAN */}
      {canSign && (
        <form onSubmit={submit} className="space-y-5 rounded-2xl border border-slate-200/70 bg-surface p-4 shadow-sm sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <FileSignature size={18} className="text-primary" /> Tanda tangani dokumen
            </h2>
            <p className="mt-1 text-sm text-slate-500">Tanda tangan elektronik ini sah dan tercatat bersama waktu dan perangkat yang dipakai.</p>
          </div>

          <Field label="Nama lengkap" htmlFor="sign-name" required>
            <input id="sign-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" placeholder="Nama sesuai identitas" className={inputClass()} />
          </Field>

          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">
              Tanda tangan <span className="text-red-500">*</span>
            </p>
            <SignaturePad onChange={setSignature} className="light-scope" label="Tanda tangan di sini dengan jari atau mouse" />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700 transition hover:bg-slate-50">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
            <span>
              Saya telah membaca dan <strong>menyetujui seluruh isi</strong> {DOC_TITLE[doc.doc_type]} ini, dan menandatanganinya atas nama {doc.payload.project.client?.company || "pihak klien"}.
            </span>
          </label>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          <Button type="submit" size="lg" icon={CheckCircle2} loading={submitting} disabled={!ready} className="w-full">
            {submitting ? "Menyimpan…" : "Tanda tangani sekarang"}
          </Button>
          {!ready && <p className="text-center text-xs text-slate-400">Isi nama, bubuhkan tanda tangan, dan centang persetujuan untuk melanjutkan.</p>}
        </form>
      )}
    </div>
  );
}

function Notice({ tone, title, message, action }: { tone: "red" | "green"; title: string; message: string; action?: React.ReactNode }) {
  const Icon = tone === "green" ? CheckCircle2 : AlertCircle;
  return (
    <div className={cn("flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center", tone === "green" ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50")}>
      <Icon size={22} className={cn("shrink-0", tone === "green" ? "text-emerald-600" : "text-red-600")} />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-semibold", tone === "green" ? "text-emerald-900" : "text-red-900")}>{title}</p>
        <p className={cn("mt-0.5 text-sm", tone === "green" ? "text-emerald-800" : "text-red-800")}>{message}</p>
      </div>
      {action}
    </div>
  );
}
