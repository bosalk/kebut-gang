import type { GameSnapshot } from '../core/types';

export interface UiCallbacks {
  onStart: () => void;
  onRetryAssets: () => void;
  onTogglePreview: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onReturnMenu: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export class UiController {
  private readonly root: HTMLElement;
  private readonly callbacks: UiCallbacks;
  private lastPhase = '';
  private lastAssetSignature = '';
  private lastCalloutId = -1;

  // Live HUD element refs to avoid full DOM re-render during gameplay
  private scoreEl: HTMLElement | null = null;
  private distEl: HTMLElement | null = null;
  private comboWrapEl: HTMLElement | null = null;
  private comboTextEl: HTMLElement | null = null;
  private comboBarEl: HTMLElement | null = null;
  private boostWrapEl: HTMLElement | null = null;
  private boostBarEl: HTMLElement | null = null;
  private boostTextEl: HTMLElement | null = null;
  private muteBtnEl: HTMLButtonElement | null = null;
  private calloutEl: HTMLElement | null = null;

  constructor(root: HTMLElement, callbacks: UiCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.root.addEventListener('click', this.handleClick);
  }

  private readonly handleClick = (event: Event): void => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
    if (!target) return;
    const action = target.dataset['action'];
    if (!action) return;

    switch (action) {
      case 'start':
        this.callbacks.onStart();
        break;
      case 'retry-assets':
        this.callbacks.onRetryAssets();
        break;
      case 'preview':
        this.callbacks.onTogglePreview();
        break;
      case 'mute':
        this.callbacks.onToggleMute();
        break;
      case 'pause':
        this.callbacks.onTogglePause();
        break;
      case 'menu':
        this.callbacks.onReturnMenu();
        break;
    }
  };

  render(snapshot: GameSnapshot): void {
    const assetSig = snapshot.assetsReport.items
      .map((i) => `${i.id}:${i.loaded ? 1 : 0}:${i.reason ?? ''}`)
      .join('|');

    if (snapshot.phase !== this.lastPhase || assetSig !== this.lastAssetSignature) {
      this.lastPhase = snapshot.phase;
      this.lastAssetSignature = assetSig;
      this.mountScreen(snapshot);
    }

    this.updateLiveHud(snapshot);
  }

  private mountScreen(snap: GameSnapshot): void {
    this.scoreEl = null;
    this.distEl = null;
    this.comboWrapEl = null;
    this.comboTextEl = null;
    this.comboBarEl = null;
    this.boostWrapEl = null;
    this.boostBarEl = null;
    this.boostTextEl = null;
    this.muteBtnEl = null;
    this.calloutEl = null;

    if (snap.phase === 'loading') {
      this.root.innerHTML = `
        <div class="center-screen">
          <div class="sign-title-wrap">
            <h1 class="sign-title">KEBUT GANG</h1>
          </div>
          <div class="status-pill">Memuat aset 3D &amp; gang komplek...</div>
        </div>
      `;
      return;
    }

    if (snap.phase === 'preview') {
      this.root.innerHTML = `
        <div class="preview-bar">
          <div class="preview-chip">Mode Keliling Gang</div>
          <button class="btn-secondary" data-action="preview">Kembali ke Menu</button>
        </div>
      `;
      return;
    }

    if (snap.phase === 'menu' || snap.phase === 'missing_assets') {
      const missingItems = snap.assetsReport.missingRequired;
      const optionalItems = snap.assetsReport.items.filter((i) => !i.required);
      const isReady = snap.assetsReport.ready;

      const missingHtml = !isReady
        ? `
          <div class="asset-panel" role="alert">
            <div class="asset-panel-head">
              <span class="asset-badge-warn">Aset .GLB Kurang</span>
              <span class="asset-sub">Tidak diganti primitif / wireframe</span>
            </div>
            <ul class="asset-list">
              ${missingItems
                .map(
                  (item) => `
                <li class="asset-row missing">
                  <div class="asset-row-main">
                    <strong>${escapeHtml(item.label)}</strong>
                    <code class="asset-path">${escapeHtml(item.url.replace('./', 'public/'))}</code>
                  </div>
                  <div class="asset-reason">${escapeHtml(item.reason ?? 'File tidak ditemukan')}</div>
                </li>
              `,
                )
                .join('')}
              ${optionalItems
                .map(
                  (item) => `
                <li class="asset-row ${item.loaded ? 'ok' : 'optional'}">
                  <div class="asset-row-main">
                    <strong>${escapeHtml(item.label)}</strong>
                    <code class="asset-path">${escapeHtml(item.url.replace('./', 'public/'))}</code>
                  </div>
                  <div class="asset-reason">${item.loaded ? 'Siap dipakai' : 'Opsional — memakai gerobak prosedural'}</div>
                </li>
              `,
                )
                .join('')}
            </ul>
            <p class="asset-hint">
              Sertakan rig animasi <code>idle</code>, <code>run</code>, <code>jump</code>, <code>hit</code>.
              Anjing dicari anchor punggung otomatis (mis. <code>saddle</code> / <code>spine2</code>).
            </p>
            <div class="asset-actions">
              <button class="btn-secondary" data-action="retry-assets">Cek Ulang Aset</button>
              <button class="btn-ghost" data-action="preview">Lihat Gang</button>
            </div>
          </div>
        `
        : '';

      this.root.innerHTML = `
        <div class="top-right-tools">
          <button class="icon-btn" data-action="mute" aria-label="Suara">
            ${snap.muted ? '🔇' : '🔊'}
          </button>
        </div>
        <div class="menu-shell">
          <div class="sign-title-wrap">
            <h1 class="sign-title">KEBUT GANG</h1>
            <p class="sign-tagline">Nunggang anjing kampung raksasa sebelum maghrib</p>
          </div>

          <div class="menu-cta-row">
            <button class="btn-gas" data-action="start" ${isReady ? '' : 'disabled'}>
              ${isReady ? 'GAS!' : 'MENUNGGU .GLB'}
            </button>
          </div>

          <div class="menu-meta">
            <span class="meta-chip">Rekor Terbaik: <strong>${snap.highScore.toLocaleString('id-ID')}</strong></span>
          </div>

          ${missingHtml}

          <div class="controls-strip" aria-label="Kontrol permainan">
            <span><kbd>A</kbd><kbd>D</kbd> / Geser: Pindah Jalur</span>
            <span><kbd>W</kbd><kbd>Space</kbd> / Atas: Lompat</span>
            <span><kbd>S</kbd> / Bawah: Nunduk</span>
          </div>
        </div>
      `;
      this.muteBtnEl = this.root.querySelector('[data-action="mute"]');
      return;
    }

    if (snap.phase === 'playing' || snap.phase === 'crashing' || snap.phase === 'paused') {
      const pauseOverlay =
        snap.phase === 'paused'
          ? `
            <div class="modal-backdrop">
              <div class="modal-card">
                <h2 class="modal-title">Istirahat Dulu</h2>
                <p class="modal-copy">Lagi minum es teh dulu di pos ronda.</p>
                <div class="modal-buttons">
                  <button class="btn-gas" data-action="pause">Lanjut Gas</button>
                  <button class="btn-secondary" data-action="menu">Ke Menu</button>
                </div>
              </div>
            </div>
          `
          : '';

      this.root.innerHTML = `
        <div class="hud">
          <div class="hud-left">
            <div class="hud-stat">
              <span class="hud-label">Skor</span>
              <span class="hud-value" data-hud="score">0</span>
            </div>
            <div class="hud-stat compact">
              <span class="hud-label">Jarak</span>
              <span class="hud-value sm" data-hud="dist">0 m</span>
            </div>
          </div>

          <div class="hud-center">
            <div class="combo-box hidden" data-hud="combo-wrap">
              <span class="combo-text" data-hud="combo-text">x2</span>
              <div class="meter-track thin">
                <div class="meter-fill combo" data-hud="combo-bar"></div>
              </div>
            </div>

            <div class="boost-box hidden" data-hud="boost-wrap">
              <span class="boost-label" data-hud="boost-text">Cabe Rawit 4.0s</span>
              <div class="meter-track">
                <div class="meter-fill boost" data-hud="boost-bar"></div>
              </div>
            </div>

            <div class="callout-pill" data-hud="callout"></div>
          </div>

          <div class="hud-right">
            <button class="icon-btn" data-action="mute" aria-label="Suara">
              ${snap.muted ? '🔇' : '🔊'}
            </button>
            <button class="icon-btn" data-action="pause" aria-label="Jeda">
              ${snap.phase === 'paused' ? '▶' : '⏸'}
            </button>
          </div>
        </div>
        ${pauseOverlay}
      `;

      this.scoreEl = this.root.querySelector('[data-hud="score"]');
      this.distEl = this.root.querySelector('[data-hud="dist"]');
      this.comboWrapEl = this.root.querySelector('[data-hud="combo-wrap"]');
      this.comboTextEl = this.root.querySelector('[data-hud="combo-text"]');
      this.comboBarEl = this.root.querySelector('[data-hud="combo-bar"]');
      this.boostWrapEl = this.root.querySelector('[data-hud="boost-wrap"]');
      this.boostBarEl = this.root.querySelector('[data-hud="boost-bar"]');
      this.boostTextEl = this.root.querySelector('[data-hud="boost-text"]');
      this.calloutEl = this.root.querySelector('[data-hud="callout"]');
      this.muteBtnEl = this.root.querySelector('[data-action="mute"]');
      return;
    }

    if (snap.phase === 'gameover') {
      this.root.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-card gameover-card">
            ${snap.isNewBest ? '<div class="best-badge">Rekor Baru!</div>' : ''}
            <h2 class="modal-title">${escapeHtml(snap.gameOverHeadline || 'Tumbang di Gang!')}</h2>
            <p class="modal-copy">${escapeHtml(snap.gameOverMessage)}</p>

            <div class="stat-grid">
              <div class="stat-cell">
                <span class="stat-cell-label">Skor</span>
                <strong class="stat-cell-val">${snap.score.toLocaleString('id-ID')}</strong>
              </div>
              <div class="stat-cell">
                <span class="stat-cell-label">Jarak</span>
                <strong class="stat-cell-val">${snap.distance} m</strong>
              </div>
              <div class="stat-cell">
                <span class="stat-cell-label">Kombo Max</span>
                <strong class="stat-cell-val">x${Math.max(1, snap.maxCombo)}</strong>
              </div>
            </div>

            <div class="highscore-line">
              Rekor terbaik: <strong>${snap.highScore.toLocaleString('id-ID')}</strong>
            </div>

            <div class="modal-buttons">
              <button class="btn-gas" data-action="start">GAS LAGI</button>
              <button class="btn-secondary" data-action="menu">Menu</button>
            </div>
          </div>
        </div>
      `;
    }
  }

  private updateLiveHud(snap: GameSnapshot): void {
    if (this.muteBtnEl) {
      this.muteBtnEl.textContent = snap.muted ? '🔇' : '🔊';
    }
    if (this.scoreEl) {
      this.scoreEl.textContent = snap.score.toLocaleString('id-ID');
    }
    if (this.distEl) {
      this.distEl.textContent = `${snap.distance} m`;
    }
    if (this.comboWrapEl && this.comboTextEl && this.comboBarEl) {
      const showCombo = snap.combo >= 2;
      this.comboWrapEl.classList.toggle('hidden', !showCombo);
      if (showCombo) {
        this.comboTextEl.textContent = `Kombo x${snap.combo}`;
        this.comboBarEl.style.width = `${Math.round(snap.comboTimerRatio * 100)}%`;
      }
    }
    if (this.boostWrapEl && this.boostBarEl && this.boostTextEl) {
      const showBoost = snap.boostRemaining > 0;
      this.boostWrapEl.classList.toggle('hidden', !showBoost);
      if (showBoost) {
        this.boostTextEl.textContent = `Cabe Rawit ${snap.boostRemaining.toFixed(1)}s`;
        this.boostBarEl.style.width = `${Math.round(snap.boostRatio * 100)}%`;
      }
    }
    if (this.calloutEl) {
      if (snap.calloutText) {
        if (snap.calloutId !== this.lastCalloutId) {
          this.lastCalloutId = snap.calloutId;
          this.calloutEl.textContent = snap.calloutText;
          this.calloutEl.classList.remove('pop');
          void this.calloutEl.offsetWidth;
          this.calloutEl.classList.add('pop');
        }
      } else {
        this.calloutEl.classList.remove('pop');
      }
    }
  }

  dispose(): void {
    this.root.removeEventListener('click', this.handleClick);
  }
}
