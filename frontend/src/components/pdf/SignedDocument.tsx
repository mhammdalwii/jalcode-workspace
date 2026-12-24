import { forwardRef } from "react";
import SPKDocument from "./SPKDocument";
import BASTDocument from "./BASTDocument";
import type { BASTPayload, SignatureDocFields, SPKPayload } from "@/utils/signatures";
import { LEGACY_COMPANY } from "@/utils/company";

interface SignedDocumentProps {
  doc: SignatureDocFields;
  /** Pratinjau tanda tangan klien sebelum dikirim (halaman publik). */
  draftClientSignature?: string | null;
  draftClientName?: string | null;
}

/** Merender SPK/BAST dari isi dokumen yang dibekukan saat link dibuat, lengkap dengan tanda tangan kedua pihak. */
const SignedDocument = forwardRef<HTMLDivElement, SignedDocumentProps>(({ doc, draftClientSignature, draftClientName }, ref) => {
  const signed = !!doc.signer_signature;
  const common = {
    issuerSignature: doc.issuer_signature || null,
    issuerSignedAt: doc.issuer_signed_at ?? null,
    clientSignature: signed ? doc.signer_signature : (draftClientSignature ?? null),
    clientSignedBy: signed ? doc.signer_name : draftClientName,
    clientSignedAt: signed ? (doc.signed_at ?? null) : null,
  };

  if (doc.doc_type === "spk") {
    const p = doc.payload as SPKPayload;
    return <SPKDocument ref={ref} project={p.project} company={p.company ?? LEGACY_COMPANY} spkData={p.spkData} pj={p.pj} docDate={p.doc_date} {...common} />;
  }
  const p = doc.payload as BASTPayload;
  return <BASTDocument ref={ref} project={p.project} company={p.company ?? LEGACY_COMPANY} bastData={p.bastData} docDate={p.doc_date} {...common} />;
});

SignedDocument.displayName = "SignedDocument";
export default SignedDocument;
