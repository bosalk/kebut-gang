# KEBUT GANG

Endless obstacle runner 3D komedi lokal dibangun dengan **Vite + TypeScript (`strict`) + Three.js**.

## Cara Menjalankan
```bash
npm install
npm run dev
```

## Build & Verifikasi
```bash
npm run typecheck
npm run test
npm run build
```

## Aset `.glb` (Wajib untuk Gameplay)
Taruh model `.glb` bertekstur & ber-rig di `public/assets/models/`:
- `dog.glb` (wajib) — Anjing kampung raksasa (`idle`, `run`, `jump`, `hit`)
- `rider.glb` (wajib) — Pemuda komplek helm proyek kuning (`idle`, `run`/`ride`, `jump`, `hit`, opsional `duck`)
- `gerobak.glb` (opsional) — Gerobak bakso (jika tidak ada, memakai model prosedural kayu & kaca)

Detail lengkap ada di `public/assets/models/README.md` dan `public/assets/audio/README.md`.

## Tuning Gameplay
Semua parameter physics, jalur, rintangan, pickup, kamera, audio, dan path model tersimpan di `src/config/game-config.json`.
Logika inti (`src/core/`) sepenuhnya terpisah dari Three.js.

PREVIEW !

<img width="1919" height="1012" alt="Screenshot 2026-12-25 104348" src="https://github.com/user-attachments/assets/1561743c-a9dc-4f8b-8f23-4678ab3f3e96" />


