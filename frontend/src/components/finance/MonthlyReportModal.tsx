import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FileSpreadsheet, FileText, Printer } from "lucide-react";
import { useReactToPrint } from "react-to-print";
import MonthlyReportDocument from "@/components/pdf/MonthlyReportDocument";
import { Button, Modal } from "@/components/ui/kit";
import { downloadMonthlyReportXlsx, financeRequest, monthLabel, type MonthlyReport } from "@/utils/finance";
import { useCompany } from "@/utils/company";

interface MonthlyReportModalProps {
  month: string; // YYYY-MM
  onClose: () => void;
}

/** Pratinjau laporan keuangan bulanan, cetak/simpan PDF, dan unduh Excel. */
export default function MonthlyReportModal({ month, onClose }: MonthlyReportModalProps) {
  const printRef = useRef<HTMLDivElement>(null);
  const company = useCompany();
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    financeRequest<MonthlyReport>(`/report?month=${month}`, "GET")
      .then((d) => active && setReport(d))
      .catch((err) => active && setError(err instanceof Error ? err.message : "Gagal memuat laporan"));
    return () => {
      active = false;
    };
  }, [month]);

  const print = useReactToPrint({ contentRef: printRef, documentTitle: `Laporan-Keuangan-${month}` });

  const downloadExcel = async () => {
    setDownloading(true);
    try {
      await downloadMonthlyReportXlsx(month);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunduh laporan");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={FileText}
      size="xl"
      title="Laporan bulanan"
      description={<span className="capitalize">{monthLabel(month)}</span>}
      bodyClassName="p-0!"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button variant="secondary" icon={FileSpreadsheet} onClick={downloadExcel} loading={downloading} disabled={!report}>
            Unduh Excel
          </Button>
          <Button icon={Printer} onClick={print} disabled={!report}>
            Cetak / Simpan PDF
          </Button>
        </>
      }
    >
      <div className="max-h-[70dvh] overflow-auto bg-slate-100 p-4 sm:p-6">
        {error ? (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        ) : !report ? (
          <p className="py-16 text-center text-sm text-slate-500">Menyusun laporan…</p>
        ) : (
          <div className="light-scope mx-auto w-fit overflow-hidden rounded-sm bg-surface shadow-lg ring-1 ring-slate-200 [zoom:0.42] sm:[zoom:0.65] lg:[zoom:0.8]">
            <MonthlyReportDocument ref={printRef} report={report} company={company} />
          </div>
        )}
      </div>
    </Modal>
  );
}
