import { useState, useEffect, useMemo } from "react";
import { Calculator, PieChart, Wallet, Users, AlertTriangle, Save, Loader2, Building2 } from "lucide-react";
import { Invoice, Project } from "@/types";
import toast from "react-hot-toast";
import { Avatar, Badge, Button, EmptyState, Modal, cn, statusTone } from "@/components/ui/kit";
import { fetchWithAuth } from "@/utils/fetchApi";

interface FeeCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  project: Project | undefined;
  /** Hanya lihat (Admin): menyimpan pembagian komisi khusus Founder. */
  readOnly?: boolean;
}

export default function FeeCalculatorModal({ isOpen, onClose, invoice, project, readOnly = false }: FeeCalculatorModalProps) {
  const [agencyPct, setAgencyPct] = useState(20);
  const [memberPcts, setMemberPcts] = useState<Record<number, number>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // useMemo: tanpa ini, proyek tanpa anggota membuat array baru tiap render dan memicu fetch berulang
  const teamMembers = useMemo(() => project?.team_members || [], [project?.team_members]);
  const memberCount = teamMembers.length;

  useEffect(() => {
    if (isOpen && invoice) {
      setIsLoading(true);

      const fetchSavedData = async () => {
        try {
          const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/invoices/${invoice.id}/profit`);
          const json = await res.json();

          if (json.data && json.data.length > 0) {
            // SKENARIO 1: DATA SUDAH PERNAH DISIMPAN SEBELUMNYA
            const savedProfits = json.data;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const totalTeamCut = savedProfits.reduce((acc: number, curr: any) => acc + curr.amount, 0);
            const calcAgencyCut = invoice.amount - totalTeamCut;

            // Kembalikan nominal menjadi bentuk persentase
            setAgencyPct(Math.round((calcAgencyCut / invoice.amount) * 100));

            const loadedMemberPcts: Record<number, number> = {};
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            savedProfits.forEach((p: any) => {
              loadedMemberPcts[p.member_id] = Math.round((p.amount / totalTeamCut) * 100);
            });
            setMemberPcts(loadedMemberPcts);
          } else {
            // SKENARIO 2: BELUM ADA DATA, PAKAI ATURAN TIERED OTOMATIS
            if (invoice.amount <= 500000) setAgencyPct(10);
            else setAgencyPct(20);

            const initialPcts: Record<number, number> = {};
            if (memberCount > 0) {
              const evenSplit = Math.floor(100 / memberCount);
              teamMembers.forEach((m, index) => {
                initialPcts[m.id] = index === memberCount - 1 ? 100 - evenSplit * (memberCount - 1) : evenSplit;
              });
            }
            setMemberPcts(initialPcts);
          }
        } catch (error) {
          console.error("Gagal menarik data profit", error);
        } finally {
          setIsLoading(false);
        }
      };

      fetchSavedData();
    }
  }, [isOpen, invoice, memberCount, teamMembers]);

  if (!isOpen || !invoice) return null;

  const formatRupiah = (amount: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
  };

  const teamPct = 100 - agencyPct;
  const totalAmount = invoice.amount;
  const agencyCut = (totalAmount * agencyPct) / 100;
  const teamCut = (totalAmount * teamPct) / 100;

  const totalMemberPct = Object.values(memberPcts).reduce((acc, curr) => acc + (curr || 0), 0);

  const handleMemberPctChange = (id: number, value: number) => {
    setMemberPcts((prev) => ({ ...prev, [id]: value }));
  };

  const handleSaveToDB = async () => {
    if (totalMemberPct !== 100) {
      return toast.error("Total persentase tim harus 100%!");
    }

    setIsSaving(true);
    const distributions = teamMembers.map((member) => ({
      member_id: member.id,
      amount: (teamCut * (memberPcts[member.id] || 0)) / 100,
    }));

    try {
      const res = await fetchWithAuth(`${process.env.NEXT_PUBLIC_API_URL}/api/invoices/${invoice.id}/profit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ distributions }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error || "Gagal menyimpan data profit sharing");
      }

      toast.success("Catatan komisi berhasil dikunci di database!");
      onClose();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const pctValid = totalMemberPct === 100;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      locked={isSaving}
      icon={Calculator}
      size="lg"
      title="Kalkulator profit sharing"
      description={readOnly ? `Invoice ${invoice.invoice_number} · hanya lihat, pembagian diatur Founder` : `Invoice ${invoice.invoice_number}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Tutup
          </Button>
          {!readOnly && (
            <Button icon={Save} onClick={handleSaveToDB} loading={isSaving} disabled={isLoading || memberCount === 0}>
              {isSaving ? "Menyimpan..." : "Kunci & simpan komisi"}
            </Button>
          )}
        </>
      }
    >
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <Loader2 className="mb-3 animate-spin text-primary" size={28} />
          <p className="text-sm text-slate-500">Menyelaraskan data komisi...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* TOTAL INVOICE */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-500">Total nilai proyek{project?.title ? ` · ${project.title}` : ""}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-slate-900 sm:text-3xl">{formatRupiah(totalAmount)}</p>
              </div>
              <Badge tone={statusTone(invoice.status)} dot>
                {invoice.status}
              </Badge>
            </div>
          </div>

          {/* SLIDER PENGATURAN KAS AGENSI */}
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <label htmlFor="fee-agency-pct" className="flex items-center gap-1.5 font-medium text-slate-700">
                <PieChart size={15} className="text-slate-400" /> Potongan agensi <span className="tabular-nums text-primary">{agencyPct}%</span>
              </label>
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <Users size={15} className="text-slate-400" /> Jatah tim <span className="tabular-nums text-indigo-600">{teamPct}%</span>
              </span>
            </div>
            <input
              id="fee-agency-pct"
              type="range"
              min="0"
              max="100"
              step="5"
              value={agencyPct}
              disabled={readOnly}
              onChange={(e) => setAgencyPct(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-primary disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          {/* DISTRIBUSI KAS UTAMA */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-surface p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Building2 size={14} className="text-primary" /> Masuk kas agensi
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatRupiah(agencyCut)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-surface p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Users size={14} className="text-indigo-600" /> Dibagikan ke tim
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatRupiah(teamCut)}</p>
            </div>
          </div>

          {/* RINCIAN PER ANGGOTA TIM */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Wallet size={16} className="text-slate-400" /> Rincian transfer tim
              </h4>
              {memberCount > 0 &&
                (pctValid ? (
                  <Badge tone="green">Total {totalMemberPct}%</Badge>
                ) : (
                  <Badge tone="red">
                    <AlertTriangle size={12} /> Total {totalMemberPct}%
                  </Badge>
                ))}
            </div>

            {memberCount === 0 ? (
              <EmptyState icon={Users} title="Belum ada anggota tim" description="Proyek ini belum memiliki anggota tim (PIC)." className="rounded-xl border border-dashed border-slate-200 py-8" />
            ) : (
              <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {teamMembers.map((member) => {
                  const mPct = memberPcts[member.id] || 0;
                  const mCut = (teamCut * mPct) / 100;

                  return (
                    <div key={member.id} className="flex items-center gap-3 px-3 py-2.5 transition hover:bg-slate-50/70">
                      <Avatar name={member.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">{member.name}</p>
                        <p className="truncate text-xs text-slate-500">{member.role}</p>
                      </div>

                      <div className={cn("flex h-8 items-center rounded-lg border bg-surface px-2", pctValid ? "border-slate-200" : "border-red-200")}>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          aria-label={`Persentase ${member.name}`}
                          value={mPct}
                          disabled={readOnly}
                          onChange={(e) => handleMemberPctChange(member.id, Number(e.target.value))}
                          className="w-10 bg-transparent text-center text-sm font-semibold tabular-nums text-slate-700 focus:outline-none"
                        />
                        <span className="text-xs font-medium text-slate-400">%</span>
                      </div>
                      <p className="w-28 text-right text-sm font-semibold tabular-nums text-emerald-600">{formatRupiah(mCut)}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
