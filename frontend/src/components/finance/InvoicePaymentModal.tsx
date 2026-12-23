import { useEffect } from "react";
import toast from "react-hot-toast";
import { useSWRConfig } from "swr";
import type { Invoice, Project, TeamMember } from "@/types";
import { isFinanceKey, useFinanceAccounts, useFinanceMeta } from "@/utils/finance";
import TransactionModal from "./TransactionModal";

interface InvoicePaymentModalProps {
  invoice: Invoice;
  invoices: Invoice[];
  projects: Project[];
  teams: TeamMember[];
  onClose: () => void;
  /** Segarkan data tagihan (status & sisa ikut berubah). */
  onSaved: () => void;
}

/** "Catat pembayaran" dari Data Tagihan: pemasukan kas yang langsung terhubung ke invoice. */
export default function InvoicePaymentModal({ invoice, invoices, projects, teams, onClose, onSaved }: InvoicePaymentModalProps) {
  const { accounts, isLoading } = useFinanceAccounts();
  const { categories } = useFinanceMeta();
  const { mutate } = useSWRConfig();
  const noAccounts = !isLoading && accounts.filter((a) => !a.archived).length === 0;

  useEffect(() => {
    if (noAccounts) {
      toast.error("Belum ada rekening kas. Founder perlu menambahkannya dulu di menu Keuangan.");
      onClose();
    }
  }, [noAccounts, onClose]);

  if (isLoading || noAccounts || categories.length === 0) return null;

  return (
    <TransactionModal
      preset={{ type: "income", category: "client_payment", invoiceId: invoice.id }}
      accounts={accounts}
      categories={categories}
      projects={projects}
      invoices={invoices}
      teams={teams}
      onClose={onClose}
      onSaved={() => {
        void mutate(isFinanceKey);
        onSaved();
      }}
    />
  );
}
