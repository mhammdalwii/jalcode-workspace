import { useEffect, useRef, useState } from "react";
import { FileText, Printer } from "lucide-react";
import { useReactToPrint } from "react-to-print";
import KuitansiDocument from "@/components/pdf/KuitansiDocument";
import { Button, Modal } from "@/components/ui/kit";
import { financeRequest, type FinanceTransaction, type KuitansiData } from "@/utils/finance";
import { useCompany } from "@/utils/company";
import { useMySignature } from "@/utils/signatures";

interface KuitansiModalProps {
  transaction: FinanceTransaction;
  /** Founder: tanda tangan tersimpan dipasang otomatis sebagai penerima. */
  signAsFounder: boolean;
  onClose: () => void;
}

/** Pratinjau & cetak kuitansi untuk satu pembayaran klien. */
export default function KuitansiModal({ transaction, signAsFounder, onClose }: KuitansiModalProps) {
  const printRef = useRef<HTMLDivElement>(null);
  const company = useCompany();
  const { signature } = useMySignature(signAsFounder);
  const [data, setData] = useState<KuitansiData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    financeRequest<KuitansiData>(`/transactions/${transaction.id}/kuitansi`, "GET")
      .then((d) => active && setData(d))
      .catch((err) => active && setError(err instanceof Error ? err.message : "Gagal memuat kuitansi"));
    return () => {
      active = false;
    };
  }, [transaction.id]);

  const print = useReactToPrint({ contentRef: printRef, documentTitle: data ? `Kuitansi_${data.number.replace(/\//g, "-")}` : "Kuitansi" });

  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={FileText}
      size="xl"
      title="Kuitansi pembayaran"
      description={data ? `${data.number} · ${transaction.invoice_number ?? ""}` : "Memuat data pembayaran…"}
      bodyClassName="p-0!"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button icon={Printer} onClick={print} disabled={!data}>
            Cetak / Simpan PDF
          </Button>
        </>
      }
    >
      <div className="max-h-[70dvh] overflow-auto bg-slate-100 p-4 sm:p-6">
        {error ? (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        ) : !data ? (
          <p className="py-16 text-center text-sm text-slate-500">Memuat kuitansi…</p>
        ) : (
          <div className="light-scope mx-auto w-fit overflow-hidden rounded-sm bg-surface shadow-lg ring-1 ring-slate-200 [zoom:0.42] sm:[zoom:0.65] lg:[zoom:0.8]">
            <KuitansiDocument ref={printRef} data={data} company={company} issuerSignature={signAsFounder ? signature : null} />
          </div>
        )}
      </div>
    </Modal>
  );
}
