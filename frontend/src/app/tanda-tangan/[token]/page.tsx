import type { Metadata } from "next";
import SignDocumentPage from "./SignDocumentPage";

export const metadata: Metadata = {
  title: "Tanda tangan dokumen",
  // Link berisi token rahasia: jangan pernah muncul di mesin pencari
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SignDocumentPage token={token} />;
}
