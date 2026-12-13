# Jalcode Workspace (frontend)

Dashboard Jalcode Workspace, dibangun dengan Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, dan SWR.

Panduan lengkap (setup lokal, deploy, hak akses) ada di [README utama](../README.md).

## Menjalankan

```bash
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8080" > .env.local
npm run dev
```

Buka `http://localhost:3000`. Backend harus sudah berjalan.

| Perintah        | Fungsi                         |
| --------------- | ------------------------------ |
| `npm run dev`   | Server pengembangan            |
| `npm run build` | Build produksi                 |
| `npm run start` | Menjalankan hasil build        |
| `npm run lint`  | ESLint                         |
| `npx tsc --noEmit` | Cek tipe TypeScript         |

## Struktur

- `src/app/dashboard/[[...slug]]/page.tsx`: halaman dashboard. Tab dipilih dari URL (`/dashboard/proyek`, `/dashboard/tugas`, dst; lihat `src/components/dashboard/navigation.ts`).
- `src/components/ui/`: komponen dasar (modal, tombol, select, dsb).
- `src/components/tables/`: tabel dan papan (proyek, tugas, konten, dll).
- `src/components/dashboard/`: kartu, panel, sidebar, dan navigasi dashboard.
- `src/components/pdf/`: template dokumen PDF (penawaran, SPK, BAST, kop surat).
- `src/utils/`: `fetchApi.ts` (`fetchWithAuth`, refresh token otomatis), `tasks.ts` (helper tugas), tema.
- `src/proxy.ts`: mengarahkan user yang belum login ke `/login`. Di Next.js 16 file ini menggantikan `middleware.ts`.

## Catatan

- Next.js 16 punya beberapa perubahan dibanding versi sebelumnya. Baca dokumentasi di `node_modules/next/dist/docs/` sebelum memakai API yang belum familiar (lihat `AGENTS.md`).
- Warna memakai CSS variable (token) di `src/app/globals.css` agar dark mode otomatis ikut. Hindari warna hardcode seperti `bg-white`.
- Tombol yang disembunyikan untuk Member hanya soal tampilan. Aturan akses sebenarnya ada di backend.
