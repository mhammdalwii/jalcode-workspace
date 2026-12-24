import { useRef, useState } from "react";
import { Pencil, Trash2, Printer, ReceiptText, Calendar, FileDown, Calculator, HandCoins } from "lucide-react";
import { Invoice, Project } from "@/types";
import { useMySignature } from "@/utils/signatures";
import toast from "react-hot-toast";
import { useReactToPrint } from "react-to-print"; // 🚀 IMPORT REACT-TO-PRINT
import InvoiceTemplate from "@/components/ui/InvoiceTemplate";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Badge, Button, EmptyState, IconButton, formatDate, rupiah, statusTone, table, cn } from "@/components/ui/kit";

interface InvoiceTableProps {
  invoices: Invoice[];
  onEdit: (invoice: Invoice) => void;
  onDelete: (id: number) => void;
  isAdmin: boolean;
  /** Hapus tagihan: khusus Founder. */
  canDelete?: boolean;
  onCalculateFee?: (invoice: Invoice) => void;
  /** Catat uang masuk untuk invoice ini (menu Keuangan). */
  onRecordPayment?: (invoice: Invoice) => void;
  /** Untuk data klien (nama, alamat) di invoice cetak. */
  projects?: Project[];
  /** Founder: tanda tangan tersimpan dipasang otomatis di invoice cetak. */
  signAsFounder?: boolean;
  /** Semua tagihan hasil filter (untuk ekspor CSV & jumlah total) saat `invoices` hanya satu halaman. */
  exportInvoices?: Invoice[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  agencyProfile: any;
}

/** Label Indonesia untuk status invoice (nilai asli tetap Paid/Unpaid/Overdue). */
const STATUS_LABELS: Record<string, string> = {
  Paid: "Lunas",
  Unpaid: "Belum dibayar",
  Overdue: "Jatuh tempo",
};

/** Samakan kapitalisasi status (mis. "paid" → "Paid") hanya untuk tampilan. */
const normalizeStatus = (status: string) => Object.keys(STATUS_LABELS).find((k) => k.toLowerCase() === (status || "").toLowerCase()) ?? status;

export default function InvoiceTable({ invoices, onEdit, onDelete, isAdmin, canDelete = false, agencyProfile, onCalculateFee, onRecordPayment, exportInvoices, projects = [], signAsFounder = false }: InvoiceTableProps) {
  const { signature: mySignature } = useMySignature(signAsFounder);
  const allInvoices = exportInvoices ?? invoices;
  const printRef = useRef<HTMLDivElement>(null);
  const [printingId, setPrintingId] = useState<number | null>(null);
  const [selectedInvoiceForPrint, setSelectedInvoiceForPrint] = useState<Invoice | null>(null);

  // STATE UNTUK KONTROL MODAL HAPUS
  const [deleteModalId, setDeleteModalId] = useState<number | null>(null);

  // --- FUNGSI EXPORT KE CSV (EXCEL) ---
  const handleExportCSV = () => {
    try {
      const headers = ["No Invoice", "Nama Klien/Proyek", "Layanan", "Tenggat Waktu", "Nominal (Rp)", "Status"];
      const csvRows = allInvoices.map((inv) => {
        const clientName = inv.client_name || inv.project_title;
        return `"${inv.invoice_number}","${clientName.replace(/"/g, '""')}","${inv.service_type}","${formatDate(inv.due_date)}","${inv.amount}","${inv.status}"`;
      });
      const csvString = [headers.join(","), ...csvRows].join("\n");
      const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `Laporan_Tagihan_Jalcode_${new Date().toISOString().split("T")[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Data berhasil diekspor ke Excel/CSV!");
    } catch (error) {
      console.error("Gagal export CSV:", error);
      toast.error("Gagal mengekspor data");
    }
  };

  // 🚀 FUNGSI PEMICU PRINT / PREVIEW BROWSER
  const handlePrintTrigger = useReactToPrint({
    contentRef: printRef,
    documentTitle: selectedInvoiceForPrint ? `Invoice_Jalcode_${selectedInvoiceForPrint.invoice_number}` : "Invoice_Jalcode",
  });

  // 🚀 LOGIKA BARU: Masukkan data ke state, tunggu 300ms agar render selesai, lalu buka Preview!
  const handlePreviewPDF = (invoice: Invoice) => {
    setPrintingId(invoice.id);
    setSelectedInvoiceForPrint(invoice);

    setTimeout(() => {
      handlePrintTrigger();
      setPrintingId(null);
    }, 300);
  };

  if (!invoices || invoices.length === 0) {
    return <EmptyState icon={ReceiptText} title="Belum ada tagihan" description="Tagihan (invoice) yang diterbitkan atau cocok dengan pencarian akan tampil di sini." />;
  }

  return (
    <>
      {isAdmin && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <p className="text-xs text-slate-500">
            <span className="font-semibold tabular-nums text-slate-700">{allInvoices.length}</span> tagihan
          </p>
          <Button variant="secondary" size="sm" icon={FileDown} onClick={handleExportCSV}>
            Export ke Excel (CSV)
          </Button>
        </div>
      )}

      <div className={table.wrap}>
        <table className={table.root}>
          <thead className={table.thead}>
            <tr>
              <th className={table.th}>No. Invoice & Klien</th>
              <th className={table.th}>Layanan</th>
              <th className={table.th}>Tenggat Waktu</th>
              <th className={`${table.th} text-right`}>Nominal</th>
              <th className={table.th}>Status</th>
              {isAdmin && <th className={`${table.th} text-right`}>Aksi</th>}
            </tr>
          </thead>
          <tbody className={table.tbody}>
            {invoices.map((inv) => {
              const isPrinting = printingId === inv.id;
              return (
                <tr key={inv.id} className={table.tr}>
                  <td className={table.td}>
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/[0.07] text-primary">
                        <ReceiptText size={17} />
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold tabular-nums text-slate-900">{inv.invoice_number}</p>
                        <p className="truncate text-xs text-slate-500">{inv.client_name || inv.project_title}</p>
                      </div>
                    </div>
                  </td>
                  <td data-label="Layanan" className={`${table.td} font-medium text-slate-700`}>{inv.service_type}</td>
                  <td data-label="Tenggat" className={table.td}>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Calendar size={14} className="text-slate-400" />
                      {formatDate(inv.due_date)}
                    </span>
                  </td>
                  <td data-label="Nominal" className={`${table.td} whitespace-nowrap tabular-nums sm:text-right`}>
                    <p className="font-semibold text-slate-900">{rupiah(inv.amount)}</p>
                    {!!inv.paid_amount && inv.paid_amount > 0 && !!inv.remaining_amount && <p className="text-xs text-slate-500">Dibayar {rupiah(inv.paid_amount)} · sisa {rupiah(inv.remaining_amount)}</p>}
                  </td>
                  <td data-label="Status" className={table.td}>
                    <Badge tone={statusTone(normalizeStatus(inv.status))} dot>
                      {STATUS_LABELS[normalizeStatus(inv.status)] ?? inv.status}
                    </Badge>
                  </td>

                  {isAdmin && (
                    <td className={cn(table.td, table.actionsCell)}>
                      <div className={table.actions}>
                        {onRecordPayment && (inv.remaining_amount ?? 0) > 0 && <IconButton icon={HandCoins} label="Catat pembayaran" tone="success" onClick={() => onRecordPayment(inv)} />}
                        {onCalculateFee && <IconButton icon={Calculator} label="Hitung profit sharing" tone="success" onClick={() => onCalculateFee(inv)} />}
                        <IconButton icon={Pencil} label="Edit tagihan" tone="primary" onClick={() => onEdit(inv)} />
                        {canDelete && <IconButton icon={Trash2} label="Hapus tagihan" tone="danger" onClick={() => setDeleteModalId(inv.id)} />}
                        {/* 🚀 TOMBOL CETAK / PREVIEW */}
                        <Button variant="secondary" size="sm" icon={Printer} loading={isPrinting} onClick={() => handlePreviewPDF(inv)} className="ml-1.5">
                          {isPrinting ? "Memuat..." : "Cetak"}
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Template cetak tersembunyi (dipakai react-to-print) */}
      <InvoiceTemplate
        ref={printRef}
        invoice={selectedInvoiceForPrint}
        agency={agencyProfile}
        client={projects.find((p) => p.id === selectedInvoiceForPrint?.project_id)?.client ?? null}
        issuerSignature={signAsFounder ? mySignature : null}
      />

      <ConfirmModal
        isOpen={deleteModalId !== null}
        title="Hapus Tagihan?"
        message="Apakah kamu yakin ingin menghapus tagihan (invoice) ini?"
        onClose={() => setDeleteModalId(null)}
        onConfirm={() => {
          if (deleteModalId !== null) {
            onDelete(deleteModalId);
            setDeleteModalId(null);
          }
        }}
      />
    </>
  );
}
