/**
 * UI kit bersama untuk seluruh tabel, form, modal, dan panel Jalcode Workspace.
 * Pakai komponen & kelas di sini agar tampilan konsisten di semua fitur.
 */
import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { Loader2, X, type LucideIcon } from "lucide-react";

export const cn = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ */
/* Overlay helpers                                                     */
/* ------------------------------------------------------------------ */

function useOverlay(isOpen: boolean, onClose: () => void, locked = false) {
  // Simpan callback terbaru di ref agar listener tidak dipasang ulang di setiap render
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, locked]);
}

const MODAL_SIZES = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
  "2xl": "max-w-6xl",
} as const;

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  size?: keyof typeof MODAL_SIZES;
  /** Area tombol aksi di bagian bawah (sticky). */
  footer?: React.ReactNode;
  /** Cegah menutup modal (mis. saat sedang menyimpan). */
  locked?: boolean;
  /** Konten di sebelah tombol tutup pada header. */
  headerActions?: React.ReactNode;
  bodyClassName?: string;
  /**
   * Tanya dulu sebelum menutup (Esc, klik latar, tombol ×) jika pengguna sudah mengubah isian.
   * Default aktif. Tombol "Batal" di footer tetap menutup langsung karena itu pilihan eksplisit.
   */
  confirmDiscard?: boolean;
  children: React.ReactNode;
}

/**
 * Modal dialog standar: header (judul, deskripsi, tombol tutup), body yang bisa di-scroll,
 * footer sticky. Esc & klik latar menutup modal. Di HP tampil sebagai bottom-sheet.
 */
export function Modal({ isOpen, onClose, title, description, icon: Icon, size = "md", footer, locked, headerActions, bodyClassName, confirmDiscard = true, children }: ModalProps) {
  const [isDirty, setIsDirty] = useState(false);
  const [showDiscard, setShowDiscard] = useState(false);

  // Reset status "ada perubahan" setiap kali modal dibuka
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setIsDirty(false);
      setShowDiscard(false);
    }
  }

  const requestClose = () => {
    if (locked) return;
    if (showDiscard) return setShowDiscard(false); // Esc saat konfirmasi tampil = lanjut mengedit
    if (confirmDiscard && isDirty) return setShowDiscard(true);
    onClose();
  };

  useOverlay(isOpen, requestClose, locked);
  const titleId = useId();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-scrim/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && requestClose()}
    >
      <div
        onInputCapture={() => !isDirty && setIsDirty(true)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn("relative flex max-h-[92dvh] w-full animate-in flex-col overflow-hidden rounded-t-2xl bg-surface text-slate-900 shadow-2xl sm:max-h-[88dvh] sm:rounded-2xl", MODAL_SIZES[size])}
      >
        <div className="flex shrink-0 items-start gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          {Icon && (
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/[0.07] text-primary">
              <Icon size={18} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-semibold leading-6 text-slate-900">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
          </div>
          {headerActions}
          <button type="button" onClick={requestClose} disabled={locked} aria-label="Tutup" className="-mr-1.5 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40">
            <X size={18} />
          </button>
        </div>

        <div className={cn("flex-1 overflow-y-auto px-5 py-5 sm:px-6", bodyClassName)}>{children}</div>

        {footer && <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:justify-end sm:px-6">{footer}</div>}

        {showDiscard && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-surface/75 p-4 backdrop-blur-[1px]">
            <div role="alertdialog" aria-modal="true" aria-label="Buang perubahan?" className="w-full max-w-xs animate-in rounded-xl border border-slate-200 bg-surface p-5 shadow-xl">
              <p className="text-sm font-semibold text-slate-900">Buang perubahan?</p>
              <p className="mt-1 text-sm text-slate-500">Isian yang belum disimpan akan hilang.</p>
              <div className="mt-4 flex gap-2">
                <Button variant="secondary" className="flex-1" autoFocus onClick={() => setShowDiscard(false)}>
                  Lanjut edit
                </Button>
                <Button variant="danger" className="flex-1" onClick={onClose}>
                  Buang
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface DrawerProps extends Omit<ModalProps, "size"> {
  width?: "md" | "lg" | "xl";
}

const DRAWER_WIDTHS = { md: "sm:max-w-md", lg: "sm:max-w-xl", xl: "sm:max-w-3xl" } as const;

/** Panel samping (slide-over) untuk detail, riwayat, dan brankas. */
export function Drawer({ isOpen, onClose, title, description, icon: Icon, width = "lg", footer, locked, headerActions, bodyClassName, children }: DrawerProps) {
  useOverlay(isOpen, onClose, locked);
  const titleId = useId();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[55] flex justify-end bg-scrim/40 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && !locked && onClose()}>
      <aside role="dialog" aria-modal="true" aria-labelledby={titleId} className={cn("flex h-full w-full animate-slide-in-right flex-col bg-surface text-slate-900 shadow-2xl", DRAWER_WIDTHS[width])}>
        <div className="flex shrink-0 items-start gap-3 border-b border-slate-100 px-5 py-4">
          {Icon && (
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/[0.07] text-primary">
              <Icon size={18} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-base font-semibold leading-6 text-slate-900">
              {title}
            </h2>
            {description && <div className="mt-0.5 text-sm text-slate-500">{description}</div>}
          </div>
          {headerActions}
          <button type="button" onClick={onClose} aria-label="Tutup" className="-mr-1.5 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
            <X size={18} />
          </button>
        </div>
        <div className={cn("flex-1 overflow-y-auto px-5 py-5", bodyClassName)}>{children}</div>
        {footer && <div className="flex shrink-0 gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">{footer}</div>}
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

const BUTTON_VARIANTS = {
  primary: "bg-primary text-white shadow-sm shadow-primary/20 hover:bg-primary-dark",
  secondary: "border border-slate-200 bg-surface text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  danger: "bg-red-600 text-white shadow-sm hover:bg-red-500",
  success: "bg-emerald-600 text-white shadow-sm hover:bg-emerald-500",
  dark: "bg-ink text-on-ink shadow-sm hover:bg-ink/90",
} as const;

const BUTTON_SIZES = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-9 px-3.5 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2",
} as const;

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof BUTTON_VARIANTS;
  size?: keyof typeof BUTTON_SIZES;
  loading?: boolean;
  icon?: LucideIcon;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "primary", size = "md", loading, icon: Icon, className, children, disabled, type = "button", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 size={size === "sm" ? 14 : 16} className="animate-spin" /> : Icon && <Icon size={size === "sm" ? 14 : 16} />}
      {children}
    </button>
  );
});

const ICON_BUTTON_TONES = {
  default: "text-slate-400 hover:bg-slate-100 hover:text-slate-700",
  primary: "text-slate-400 hover:bg-primary/[0.07] hover:text-primary",
  danger: "text-slate-400 hover:bg-red-50 hover:text-red-600",
  success: "text-slate-400 hover:bg-emerald-50 hover:text-emerald-600",
  warning: "text-slate-400 hover:bg-amber-50 hover:text-amber-600",
} as const;

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  /** Wajib: dipakai sebagai tooltip & aria-label. */
  label: string;
  tone?: keyof typeof ICON_BUTTON_TONES;
  size?: number;
}

/** Tombol ikon untuk aksi baris tabel/kartu (edit, hapus, dll). */
export function IconButton({ icon: Icon, label, tone = "default", size = 16, className, type = "button", ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} className={cn("inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40", ICON_BUTTON_TONES[tone], className)} {...rest}>
      <Icon size={size} />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Form                                                                */
/* ------------------------------------------------------------------ */

const controlBase =
  "block w-full rounded-lg border bg-surface text-sm text-slate-900 outline-none transition placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";
const controlOk = "border-slate-200 hover:border-slate-300 focus:border-primary/50 focus:ring-4 focus:ring-primary/10";
const controlErr = "border-red-300 focus:border-red-400 focus:ring-4 focus:ring-red-100";

/** Kelas untuk <input>. `inputClass(!!errors.x)` saat ada error. */
export const inputClass = (hasError = false) => cn(controlBase, "h-10 px-3", hasError ? controlErr : controlOk);
/** Kelas untuk <select>. */
export const selectClass = (hasError = false) => cn(controlBase, "h-10 px-3 pr-8", hasError ? controlErr : controlOk);
/** Kelas untuk <textarea>. */
export const textareaClass = (hasError = false) => cn(controlBase, "min-h-[88px] px-3 py-2.5 leading-relaxed", hasError ? controlErr : controlOk);

interface FieldProps {
  label?: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

/** Pembungkus label + kontrol + hint/error. */
export function Field({ label, htmlFor, required, hint, error, className, children }: FieldProps) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
      )}
      {children}
      {error ? <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

/** Judul kecil untuk memisahkan kelompok field dalam form panjang. */
export function FormSection({ title, description, children, className }: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-4", className)}>
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Data display                                                        */
/* ------------------------------------------------------------------ */

const BADGE_TONES = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200/60",
  blue: "bg-blue-50 text-blue-700 ring-blue-200/60",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200/60",
  yellow: "bg-amber-50 text-amber-700 ring-amber-200/60",
  red: "bg-red-50 text-red-700 ring-red-200/60",
  purple: "bg-violet-50 text-violet-700 ring-violet-200/60",
  pink: "bg-pink-50 text-pink-700 ring-pink-200/60",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200/60",
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ tone = "gray", dot, className, children }: { tone?: BadgeTone; dot?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", BADGE_TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
}

/** Warna badge standar untuk semua status di aplikasi. */
export function statusTone(status?: string | null): BadgeTone {
  switch (status) {
    case "Selesai":
    case "Lulus":
    case "Paid":
    case "Lunas":
    case "Publish":
    case "Done":
      return "green";
    case "Proses":
    case "Aktif":
    case "Drafting":
    case "Terjadwal":
      return "blue";
    case "Revisi":
    case "Review":
    case "Unpaid":
      return "yellow";
    case "Overdue":
    case "Drop Out":
    case "Ditolak":
      return "red";
    case "Ide":
      return "purple";
    default:
      return "gray";
  }
}

const AVATAR_COLORS = ["bg-blue-100 text-blue-700", "bg-violet-100 text-violet-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-700", "bg-pink-100 text-pink-700", "bg-cyan-100 text-cyan-700"];

export function initials(name?: string | null) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, size = "md", className }: { name?: string | null; size?: "xs" | "sm" | "md"; className?: string }) {
  const color = AVATAR_COLORS[(name || "").split("").reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  const sizes = { xs: "h-6 w-6 text-[10px]", sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-xs" };
  return (
    <span title={name || undefined} className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-surface", sizes[size], color, className)}>
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ names, max = 3 }: { names: string[]; max?: number }) {
  if (names.length === 0) return <span className="text-sm text-slate-400">—</span>;
  return (
    <div className="flex items-center -space-x-1.5">
      {names.slice(0, max).map((n, i) => (
        <Avatar key={`${n}-${i}`} name={n} size="sm" />
      ))}
      {names.length > max && <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600 ring-2 ring-surface">+{names.length - max}</span>}
    </div>
  );
}

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      {Icon && (
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Icon size={22} />
        </span>
      )}
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="mt-1 max-w-xs text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Table                                                               */
/* ------------------------------------------------------------------ */

/**
 * Kelas tabel standar. Contoh:
 * <div className={table.wrap}><table className={table.root}><thead className={table.thead}><tr><th className={table.th}>…
 * <tbody className={table.tbody}><tr className={table.tr}><td className={table.td}>…
 */
export const table = {
  wrap: "overflow-x-auto",
  // < sm: setiap baris tampil sebagai kartu 2 kolom dengan label (data-label); ≥ sm: tabel biasa
  root: "block w-full text-left text-sm sm:table sm:min-w-[640px] sm:border-collapse",
  thead: "hidden bg-slate-50/80 sm:table-header-group",
  th: "whitespace-nowrap border-b border-slate-100 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 first:pl-5 last:pr-5",
  tbody: "block divide-y divide-slate-100 bg-surface sm:table-row-group",
  tr: "group grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-slate-50/70 sm:table-row sm:p-0",
  /** Beri `data-label="…"` pada <td> agar labelnya tampil di kartu HP. */
  td: "block min-w-0 text-slate-600 first:col-span-2 sm:table-cell sm:px-4 sm:py-3 sm:align-middle sm:first:pl-5 sm:last:pr-5",
  /** Tambahan untuk sel berisi panjang (catatan, deskripsi): selebar kartu di HP. */
  wide: "max-sm:col-span-2",
  /** Tambahan untuk sel tombol aksi: baris sendiri di bagian bawah kartu HP. */
  actionsCell: "max-sm:col-span-2 max-sm:border-t max-sm:border-slate-100 max-sm:pt-2",
  /** Kolom aksi: rata kanan. */
  actions: "flex items-center justify-end gap-0.5",
} as const;

/** Format Rupiah yang dipakai bersama. */
export const rupiah = (value: number | string | null | undefined) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0);

/** Format tanggal pendek, aman untuk nilai kosong/invalid. */
export const formatDate = (value?: string | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat("id-ID", opts).format(d);
};
