// ==========================================
// FMS WORKSPACE — IN-APP LAB PHOTO VIEWER (lab-photo-viewer.js)
// Displays Google Drive & local attachments inside an in-app modal
// ==========================================

(() => {
  'use strict';

  let modalEl = null;
  let state = {
    photos: [],
    index: 0,
    title: 'Attachment',
    subtitle: '',
    zoomed: false,
    renderToken: 0
  };
  let touchStartX = null;

  /**
   * Extract a Google Drive file ID from common Drive sharing/view URLs.
   */
  function extractDriveFileId(url) {
    const raw = String(url || '').trim();
    if (!raw || raw.startsWith('data:')) return '';

    const byPath = raw.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    if (byPath && byPath[1]) return byPath[1];

    const byLh3 = raw.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);
    if (byLh3 && byLh3[1]) return byLh3[1];

    const byQuery = raw.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if (byQuery && byQuery[1]) return byQuery[1];

    return '';
  }

  /**
   * Build ordered candidate image URLs and optional Drive preview iframe URL.
   */
  function resolvePhotoSources(rawUrl) {
    const clean = String(rawUrl || '').trim();
    if (!clean) return { imgUrls: [], iframeUrl: '' };

    if (clean.startsWith('data:') || clean.startsWith('blob:')) {
      return { imgUrls: [clean], iframeUrl: '' };
    }

    const driveId = extractDriveFileId(clean);
    if (driveId) {
      return {
        imgUrls: [
          `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w1600`,
          `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1600`
        ],
        iframeUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`
      };
    }

    return { imgUrls: [clean], iframeUrl: '' };
  }

  function ensureModal() {
    if (modalEl) return modalEl;

    modalEl = document.createElement('div');
    modalEl.id = 'labPhotoViewerOverlay';
    modalEl.className = 'lpv-overlay';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', 'Photo Viewer');
    modalEl.hidden = true;

    modalEl.innerHTML = `
      <div class="lpv-dialog">
        <header class="lpv-header">
          <div class="lpv-title-wrap">
            <div class="lpv-title" id="lpvTitle">Photo 1</div>
            <div class="lpv-subtitle" id="lpvSubtitle"></div>
          </div>
          <div class="lpv-header-actions">
            <button type="button" class="lpv-icon-btn" id="lpvDownloadBtn" title="Download Photo" aria-label="Download Photo">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9 16H6.5a4 4 0 0 1-.82-7.92 5.5 5.5 0 0 1 10.64 0A4 4 0 0 1 17.5 16H15"></path>
                <line x1="12" y1="10.5" x2="12" y2="21"></line>
                <polyline points="8.75 17.75 12 21 15.25 17.75"></polyline>
              </svg>
            </button>
            <button type="button" class="lpv-icon-btn" id="lpvZoomBtn" title="Toggle Zoom" aria-label="Toggle Zoom">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                <line x1="11" y1="8" x2="11" y2="14"></line>
                <line x1="8" y1="11" x2="14" y2="11"></line>
              </svg>
            </button>
            <button type="button" class="lpv-icon-btn lpv-close-btn" id="lpvCloseBtn" title="Close" aria-label="Close">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                <path d="M18 6L6 18M6 6l12 12"></path>
              </svg>
            </button>
          </div>
        </header>

        <div class="lpv-stage" id="lpvStage">
          <div class="lpv-loader" id="lpvLoader">
            <span class="lpv-spinner"></span>
            <span>Loading photo...</span>
          </div>

          <div class="lpv-error" id="lpvError" hidden>
            <p id="lpvErrorText">Could not load photo preview.</p>
            <button type="button" class="lpv-retry-btn" id="lpvRetryBtn">Retry</button>
          </div>

          <div class="lpv-img-scroll" id="lpvImgScroll">
            <img class="lpv-img" id="lpvImg" alt="Lab test attachment" referrerpolicy="no-referrer">
          </div>

          <iframe class="lpv-iframe" id="lpvIframe" title="Attachment preview" allow="autoplay" hidden></iframe>

          <button type="button" class="lpv-nav-btn prev" id="lpvPrevBtn" aria-label="Previous photo" hidden>&#8249;</button>
          <button type="button" class="lpv-nav-btn next" id="lpvNextBtn" aria-label="Next photo" hidden>&#8250;</button>
        </div>

        <footer class="lpv-footer" id="lpvFooter" hidden>
          <div class="lpv-pills" id="lpvPills"></div>
        </footer>
      </div>
    `;

    document.body.appendChild(modalEl);

    modalEl.querySelector('#lpvCloseBtn').addEventListener('click', close);
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) close();
    });

    const stage = modalEl.querySelector('#lpvStage');
    stage.addEventListener('click', (e) => {
      if (e.target === stage || e.target === modalEl.querySelector('#lpvImgScroll')) {
        close();
      }
    });

    modalEl.querySelector('#lpvDownloadBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      downloadCurrent();
    });
    modalEl.querySelector('#lpvZoomBtn').addEventListener('click', toggleZoom);
    modalEl.querySelector('#lpvImg').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleZoom();
    });

    modalEl.querySelector('#lpvPrevBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      step(-1);
    });
    modalEl.querySelector('#lpvNextBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      step(1);
    });
    modalEl.querySelector('#lpvRetryBtn').addEventListener('click', () => renderCurrent());

    stage.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1 && !state.zoomed) {
        touchStartX = e.touches[0].clientX;
      } else {
        touchStartX = null;
      }
    }, { passive: true });

    stage.addEventListener('touchend', (e) => {
      if (touchStartX === null || !e.changedTouches || e.changedTouches.length === 0) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 48 && state.photos.length > 1) {
        step(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

    document.addEventListener('keydown', (e) => {
      if (!modalEl || modalEl.hidden) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    });

    return modalEl;
  }

  function buildDownloadFilename(rawUrl, idx) {
    const extMatch = String(rawUrl || '').match(/^data:image\/([a-z0-9+.-]+)/i);
    let ext = 'jpg';
    if (extMatch && extMatch[1]) {
      ext = extMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : extMatch[1].toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    } else {
      const urlExt = String(rawUrl || '').split('?')[0].match(/\.(jpe?g|png|webp|gif)$/i);
      if (urlExt && urlExt[1]) ext = urlExt[1].toLowerCase() === 'jpeg' ? 'jpg' : urlExt[1].toLowerCase();
    }
    const baseParts = [state.subtitle, state.title].filter(Boolean).join('_');
    const safeBase = baseParts
      .replace(/[•|\\/:"*?<>]+/g, '_')
      .replace(/\s+/g, '-')
      .replace(/_+/g, '_')
      .replace(/^[-_]+|[-_]+$/g, '')
      .slice(0, 60) || 'lab-photo';
    return `${safeBase}_photo-${idx + 1}.${ext}`;
  }

  function triggerAnchorDownload(href, filename, openNewTab) {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    if (openNewTab) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 250);
  }

  async function downloadCurrent() {
    if (!modalEl || state.photos.length === 0) return;
    const rawUrl = String(state.photos[state.index] || '').trim();
    if (!rawUrl) return;

    const dlBtn = modalEl.querySelector('#lpvDownloadBtn');
    const filename = buildDownloadFilename(rawUrl, state.index);

    if (dlBtn) {
      if (dlBtn.dataset.busy === '1') return;
      dlBtn.dataset.busy = '1';
      dlBtn.style.opacity = '0.55';
    }

    try {
      // 1. Local data/blob URI — instant direct download
      if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
        triggerAnchorDownload(rawUrl, filename, false);
        return;
      }

      // 2. Try CORS blob fetch so browser saves directly with clean filename
      const driveId = extractDriveFileId(rawUrl);
      const { imgUrls } = resolvePhotoSources(rawUrl);
      const fetchCandidates = [];
      if (imgUrls && imgUrls.length > 0) fetchCandidates.push(...imgUrls);
      if (!driveId) fetchCandidates.push(rawUrl);

      for (const candidate of fetchCandidates) {
        try {
          const res = await fetch(candidate, { mode: 'cors', cache: 'no-store' });
          if (!res.ok) continue;
          const blob = await res.blob();
          if (!blob || blob.size === 0) continue;
          const objUrl = URL.createObjectURL(blob);
          triggerAnchorDownload(objUrl, filename, false);
          setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
          return;
        } catch (e) {
          // Try next candidate or Drive direct download link
        }
      }

      // 3. Fallback: direct Google Drive export=download URL (or raw URL)
      const fallbackHref = driveId
        ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`
        : rawUrl;
      triggerAnchorDownload(fallbackHref, filename, true);
    } finally {
      if (dlBtn) {
        dlBtn.dataset.busy = '0';
        dlBtn.style.opacity = '';
      }
    }
  }

  function toggleZoom() {
    if (!modalEl) return;
    const imgEl = modalEl.querySelector('#lpvImg');
    if (imgEl.hidden) return;
    state.zoomed = !state.zoomed;
    modalEl.querySelector('#lpvImgScroll').classList.toggle('is-zoomed', state.zoomed);
    modalEl.querySelector('#lpvZoomBtn').classList.toggle('active', state.zoomed);
  }

  function step(delta) {
    if (state.photos.length <= 1) return;
    state.index = (state.index + delta + state.photos.length) % state.photos.length;
    state.zoomed = false;
    renderCurrent();
  }

  function renderPills() {
    const footer = modalEl.querySelector('#lpvFooter');
    const pillsEl = modalEl.querySelector('#lpvPills');
    const prevBtn = modalEl.querySelector('#lpvPrevBtn');
    const nextBtn = modalEl.querySelector('#lpvNextBtn');

    const multi = state.photos.length > 1;
    prevBtn.hidden = !multi;
    nextBtn.hidden = !multi;
    footer.hidden = !multi;

    if (!multi) {
      pillsEl.innerHTML = '';
      return;
    }

    pillsEl.innerHTML = '';
    state.photos.forEach((_, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lpv-pill' + (idx === state.index ? ' active' : '');
      btn.textContent = `Photo ${idx + 1}`;
      btn.addEventListener('click', () => {
        state.index = idx;
        state.zoomed = false;
        renderCurrent();
      });
      pillsEl.appendChild(btn);
    });
  }

  function renderCurrent() {
    const el = ensureModal();
    const token = ++state.renderToken;
    const total = state.photos.length;
    const idx = Math.max(0, Math.min(state.index, total - 1));
    state.index = idx;

    const titleEl = el.querySelector('#lpvTitle');
    const subEl = el.querySelector('#lpvSubtitle');
    const loader = el.querySelector('#lpvLoader');
    const errBox = el.querySelector('#lpvError');
    const imgScroll = el.querySelector('#lpvImgScroll');
    const imgEl = el.querySelector('#lpvImg');
    const iframeEl = el.querySelector('#lpvIframe');
    const zoomBtn = el.querySelector('#lpvZoomBtn');

    titleEl.textContent = total > 1
      ? `${state.title} (${idx + 1} / ${total})`
      : state.title;
    subEl.textContent = state.subtitle || '';
    subEl.hidden = !state.subtitle;

    imgScroll.classList.remove('is-zoomed');
    zoomBtn.classList.remove('active');

    loader.hidden = false;
    errBox.hidden = true;
    imgEl.hidden = true;
    imgEl.removeAttribute('src');
    iframeEl.hidden = true;
    iframeEl.removeAttribute('src');
    zoomBtn.hidden = false;

    renderPills();

    const { imgUrls, iframeUrl } = resolvePhotoSources(state.photos[idx]);
    if (imgUrls.length === 0 && !iframeUrl) {
      loader.hidden = true;
      errBox.hidden = false;
      return;
    }

    let candidateIdx = 0;

    function showIframeFallback() {
      if (token !== state.renderToken) return;
      if (!iframeUrl) {
        loader.hidden = true;
        errBox.hidden = false;
        zoomBtn.hidden = true;
        return;
      }
      imgEl.hidden = true;
      zoomBtn.hidden = true;
      iframeEl.onload = () => {
        if (token !== state.renderToken) return;
        loader.hidden = true;
      };
      iframeEl.onerror = () => {
        if (token !== state.renderToken) return;
        loader.hidden = true;
        errBox.hidden = false;
      };
      iframeEl.src = iframeUrl;
      iframeEl.hidden = false;
    }

    function tryNextImage() {
      if (token !== state.renderToken) return;
      if (candidateIdx >= imgUrls.length) {
        showIframeFallback();
        return;
      }
      const nextUrl = imgUrls[candidateIdx++];
      imgEl.onload = () => {
        if (token !== state.renderToken) return;
        loader.hidden = true;
        errBox.hidden = true;
        imgEl.hidden = false;
      };
      imgEl.onerror = () => {
        if (token !== state.renderToken) return;
        tryNextImage();
      };
      imgEl.src = nextUrl;
    }

    tryNextImage();
  }

  /**
   * Open the in-app photo viewer modal.
   * @param {Object} opts
   * @param {string[]} opts.photos Array of image URLs, Drive links, or data URIs
   * @param {number} [opts.index=0] Initial photo index
   * @param {string} [opts.title='Lab Test Photo'] Modal heading
   * @param {string} [opts.subtitle=''] Secondary metadata line
   */
  function open(opts) {
    const cfg = opts || {};
    const photos = Array.isArray(cfg.photos) ? cfg.photos.filter(Boolean) : [];
    if (photos.length === 0) return;

    const el = ensureModal();
    state.photos = photos;
    state.index = Number.isFinite(cfg.index) ? cfg.index : 0;
    state.title = cfg.title || 'Lab Test Photo';
    state.subtitle = cfg.subtitle || '';
    state.zoomed = false;

    el.hidden = false;
    document.body.style.overflow = 'hidden';
    renderCurrent();
  }

  function close() {
    if (!modalEl || modalEl.hidden) return;
    state.renderToken++;
    modalEl.hidden = true;
    modalEl.querySelector('#lpvImg').removeAttribute('src');
    modalEl.querySelector('#lpvIframe').removeAttribute('src');
    document.body.style.overflow = '';
  }

  window.LabPhotoViewer = {
    open,
    close,
    extractDriveFileId,
    resolvePhotoSources
  };
})();
