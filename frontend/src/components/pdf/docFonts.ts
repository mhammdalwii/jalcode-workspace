import { JetBrains_Mono, Poppins, Unbounded } from "next/font/google";

// Huruf brand guide Jalcode, hanya dipakai di dokumen cetak (tidak di-preload untuk halaman lain).
const display = Unbounded({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-doc-display", display: "swap", preload: false });
const body = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], style: ["normal", "italic"], variable: "--font-doc-body", display: "swap", preload: false });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-doc-mono", display: "swap", preload: false });

/** Kelas yang memasang variabel huruf dokumen; pasang bersama kelas `jc-doc`. */
export const docFontVars = `${display.variable} ${body.variable} ${mono.variable}`;
