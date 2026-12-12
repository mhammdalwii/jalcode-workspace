import Image from "next/image";
import logoMark from "@/assets/logo/logo-mark.png";

/** Logo Jalcode (simbol saja) di kotak putih, agar kontras di tema terang maupun gelap. */
export default function BrandMark({ className = "" }: { className?: string }) {
  return (
    <div className={`flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200/80 ${className}`}>
      <Image src={logoMark} alt="Jalcode" className="h-full w-full object-contain" sizes="40px" loading="eager" />
    </div>
  );
}
