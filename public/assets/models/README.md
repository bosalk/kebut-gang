# Model 3D `.glb` — KEBUT GANG

Taruh file `.glb` bertekstur & ber-rig di folder ini:

| File | Wajib? | Keterangan |
|---|---|---|
| `dog.glb` | **Wajib** | Anjing kampung raksasa (auto-scale ke tinggi `1.48m`, hadap `-Z`, menapak `Y = 0`) |
| `rider.glb` | **Wajib** | Pemuda komplek helm proyek kuning (auto-scale ke tinggi `1.55m`, dipasang ke anchor punggung anjing) |
| `gerobak.glb` | Opsional | Gerobak bakso; jika tidak ada, game memakai model prosedural kayu & kaca bergaya lokal |

## Klip Animasi yang Dikenali (case-insensitive, substring match)
- **dog.glb**:
  - `idle` (`idle`, `breathe`, `stand`, `wait`)
  - `run` (`run`, `gallop`, `sprint`, `trot`, `walk`)
  - `jump` (`jump`, `leap`, `hop`, `air`)
  - `hit` (`hit`, `hurt`, `death`, `die`, `fall`, `crash`, `stun`)
- **rider.glb**:
  - `idle`, `run`/`ride`, `jump`, `hit`, dan opsional `duck`/`crouch`/`slide`

## Anchor Punggung Anjing (`riderAnchorBones`)
Loader otomatis mencari bone dengan nama yang mengandung salah satu dari:
`saddle`, `back`, `spine2`, `spine_02`, `spine1`, `spine_01`, `spine`, `torso`, `chest`.
Kalau tidak ketemu, rider dipasang ke offset punggung di `src/config/game-config.json` (`assets.dog.riderFallbackOffset`).

## Orientasi Model
Kalau model `.glb` Anda menghadap `+Z` atau `+X`, cukup ubah `facingYawDeg` di `src/config/game-config.json` (misal `180`, `90`, atau `-90`).
