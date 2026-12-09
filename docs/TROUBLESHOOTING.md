# Troubleshooting

## `spawn ENOEXEC` saat tool memanggil pnpm (PRoot/Android)

Gejala: create-vite atau shadcn gagal dengan `Command failed with ENOEXEC: pnpm ...`.
Penyebab: shim `pnpm` tidak bisa dieksekusi sebagai proses anak di PRoot.
Solusi:

1. `npm install -g pnpm@12.21.0`
2. Buat wrapper:
   `printf '#!/bin/sh\nexec node "%s/pnpm/bin/pnpm.mjs" "$@"\n' "$(npm root -g)" > ~/.local/bin/pnpm && chmod +x ~/.local/bin/pnpm`
3. Pastikan `~/.local/bin` ada di depan `PATH`.
4. Uji: `node -e "console.log(require('child_process').spawnSync('pnpm',['-v'],{encoding:'utf8'}).status)"` harus mencetak `0`.

## File `.js` muncul di `src/` atau root (`App.js`, `vite.config.js`)

Penyebab: `tsc` meng-emit file karena `tsconfig` root tidak berisi `references`.
Solusi: pastikan `tsconfig.json` root berisi `files: []` dan `references`, lalu hapus file `.js` yang muncul.

## `baseUrl is deprecated` (TypeScript 6)

Jangan pakai `baseUrl`. Alias cukup lewat `paths` di `tsconfig.app.json`.

## Daftar argumen trigger dari array paralel bisa bergeser

Gejala: kolom sensitif tercatat polos di audit_logs. Penyebab: dua array paralel (tabel dan kolom
yang disamarkan) tidak sejajar. Pelajaran: setiap perubahan pada trigger audit wajib disertai tes
yang memeriksa isi log (lihat skenario L1 sampai L8 di riwayat Fase 2).

## DELETE langsung ke storage.objects ditolak

Supabase memasang trigger protect_objects_delete. Hapus file lewat Storage API. Untuk tes SQL
saja: select set_config('storage.allow_delete_query', 'true', true) di transaksi yang sama.
