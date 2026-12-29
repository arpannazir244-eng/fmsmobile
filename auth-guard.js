// ==========================================
// FMS WORKSPACE — AUTH, BACK-LOCK & ACCESS GUARD (auth-guard.js)
// Protects all app pages synchronously in <head>, across bfcache (pageshow),
// cross-tab sign-out (storage), Back navigation after Sign Out,
// and enforces User-Wise Access Control synced live with Google Sheet "USERS".
// ==========================================
(() => {
  'use strict';

  // Register Service Worker globally (required for PWABuilder & Web Push)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }, { once: true });
  }

  const AUTH_KEY = 'nimbus_logged_in';
  const USER_KEY = 'nimbus_username';
  const USER_ACCESS_KEY = 'nimbus_user_access';
  const USER_ACCESS_FOR_KEY = 'nimbus_user_access_for';
  const USERS_CACHE_KEY = 'nimbus_users_cache_v1';
  const JUST_LOCKED_KEY = 'nimbus_just_locked';

  const USERS_SPREADSHEET_ID = '1uXjAFkcrWTF_sDDSXOoisl-q97n3vbHqa0JeSZ0fn2Q';
  const USERS_SHEET_NAME = 'USERS';

  // Fallback snapshot aligned with USERS sheet for instant offline resolution
  const SEED_USERS_ACCESS = [
    { username: 'Arpan Nazir', access: ['Warehouse', 'End Of Line', 'Reports', 'Edge Paint', 'Pre-AQL', 'Post AQL', 'Production', 'Lab Test', 'Maintenance-Daily Task'] },
    { username: 'Aloke Saha', access: [] },
    { username: 'Amit Some', access: [] },
    { username: 'Jyoti Chhetri', access: [] },
    { username: 'Susanta Kar', access: [] },
    { username: 'Prasanta Mondal', access: [] },
    { username: 'Anjan Bose', access: [] },
    { username: 'Sandip Chatterjee', access: [] },
    { username: 'Arup Kumar Kirtania', access: [] },
    { username: 'Arun Bairagi', access: ['End Of Line'] },
    { username: 'Tanmay Aguan', access: [] },
    { username: 'Rajib Bhattacharjee', access: [] },
    { username: 'Ubaidullah Mollah', access: [] },
    { username: 'Biswajit Halder', access: [] },
    { username: 'Shyama Bhattacharjee', access: ['Reports', 'End Of Line', 'Edge Paint', 'Pre-AQL', 'Post AQL', 'Production', 'Warehouse'] },
    { username: 'Iyamat Sk', access: ['End Of Line'] },
    { username: 'Khokan Debnath', access: ['End Of Line'] },
    { username: 'Sanjoy Mondal', access: ['End Of Line'] },
    { username: 'Abhijeet Dey', access: [] },
    { username: 'Sibtosh Dutta', access: [] },
    { username: 'Mrinal Paul', access: [] }
  ];

  const PAGE_POLICIES = {
    'index.html': null,
    'end-of-line.html': { keys: ['ENDOFLINE'], label: 'End Of Line' },
    'edge-paint.html': { keys: ['EDGEPAINT'], label: 'Edge Paint' },
    'pre-aql.html': { keys: ['PREAQL'], label: 'Pre-AQL' },
    'post-aql.html': { keys: ['POSTAQL'], label: 'Post AQL' },
    'lab-test.html': { keys: ['LABTEST'], label: 'Lab Test' },
    'my-lab-report.html': { keys: ['LABTEST'], label: 'Lab Test Report' },
    'maintenance-daily-task.html': { keys: ['MAINTENANCEDAILYTASK', 'MAINTENANCE'], label: 'Maintenance-Daily Task' },
    'my-maintenance-report.html': { keys: ['MAINTENANCEDAILYTASK', 'MAINTENANCE'], label: 'Maintenance Report' },
    'my-report.html': { keys: ['ENDOFLINE', 'REPORTS'], label: 'My QC Report' },
    'report.html': { keys: ['REPORTS'], label: 'Reports' },
    'report-eol.html': { keys: ['REPORTS'], label: 'End Of Line Reports' },
    'report-edge-paint.html': { keys: ['REPORTS'], label: 'Edge Paint Reports' },
    'report-pre-aql.html': { keys: ['REPORTS'], label: 'Pre-AQL Reports' },
    'report-post-aql.html': { keys: ['REPORTS'], label: 'Post AQL Reports' },
    'fms-ai.html': { keys: ['*ANY*'], label: 'FMS AI' }
  };

  const LABEL_POLICIES = {
    'END OF LINE': PAGE_POLICIES['end-of-line.html'],
    'EDGE PAINT': PAGE_POLICIES['edge-paint.html'],
    'PRE AQL': PAGE_POLICIES['pre-aql.html'],
    'PRE-AQL': PAGE_POLICIES['pre-aql.html'],
    'POST AQL': PAGE_POLICIES['post-aql.html'],
    'POST-AQL': PAGE_POLICIES['post-aql.html'],
    'LAB TEST': PAGE_POLICIES['lab-test.html'],
    'MAINTENANCE-DAILY TASK': PAGE_POLICIES['maintenance-daily-task.html'],
    'MAINTENANCE DAILY TASK': PAGE_POLICIES['maintenance-daily-task.html'],
    'MAINTENANCE': PAGE_POLICIES['maintenance-daily-task.html'],
    'STORE & W/H': { keys: ['WAREHOUSE'], label: 'Store & W/H (Warehouse)' },
    'WAREHOUSE': { keys: ['WAREHOUSE'], label: 'Store & W/H (Warehouse)' },
    'REPORTS': PAGE_POLICIES['report.html']
  };

  const WAREHOUSE_POLICY = { keys: ['WAREHOUSE'], label: 'Store & W/H (Warehouse)' };

  function normToken(val) {
    const clean = String(val || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean === 'STOREWH' || clean === 'STORE' || clean === 'WH' || clean === 'STOREWAREHOUSE') {
      return 'WAREHOUSE';
    }
    if (clean === 'REPORT') return 'REPORTS';
    if (clean === 'FULLACCESS' || clean === 'ADMIN' || clean === 'ALLACCESS') return 'ALL';
    return clean;
  }

  function cleanUserStr(val) {
    return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function getCurrentPageFile() {
    const path = (window.location.pathname || '').toLowerCase().replace(/\\/g, '/');
    const file = path.split('/').pop() || '';
    return file || 'index.html';
  }

  function getLoginUrl(withLockedFlag) {
    return withLockedFlag ? 'login.html?locked=1' : 'login.html';
  }

  function isLoginPage() {
    return getCurrentPageFile() === 'login.html';
  }

  function isLoggedIn() {
    try {
      return localStorage.getItem(AUTH_KEY) === 'true';
    } catch (e) {
      return false;
    }
  }

  function getUsername() {
    try {
      return (localStorage.getItem(USER_KEY) || '').trim();
    } catch (e) {
      return '';
    }
  }

  function hideDocument() {
    try {
      document.documentElement.style.display = 'none';
    } catch (e) {}
  }

  function showDocument() {
    try {
      document.documentElement.style.display = '';
    } catch (e) {}
  }

  function redirectToLogin(withLockedFlag) {
    hideDocument();
    const target = getLoginUrl(!!withLockedFlag);
    try {
      window.location.replace(target);
    } catch (e) {
      window.location.href = target;
    }
  }

  function redirectToHome() {
    hideDocument();
    try {
      window.location.replace('index.html');
    } catch (e) {
      window.location.href = 'index.html';
    }
  }

  function findUserInList(list, inputUsername) {
    if (!Array.isArray(list) || list.length === 0 || !inputUsername) return null;
    const clean = cleanUserStr(inputUsername);
    if (!clean) return null;

    let match = list.find(u => cleanUserStr(u && (u.username_clean || u.username)) === clean);
    if (match) return match;

    const noSpaces = clean.replace(/\s+/g, '');
    match = list.find(u => cleanUserStr(u && u.username).replace(/\s+/g, '') === noSpaces);
    if (match) return match;

    const firstName = clean.split(' ')[0];
    if (firstName && firstName.length >= 3) {
      const firstMatches = list.filter(u => {
        const uFirst = cleanUserStr(u && u.username).split(' ')[0];
        return uFirst === firstName;
      });
      if (firstMatches.length === 1) return firstMatches[0];
    }

    const partials = list.filter(u => cleanUserStr(u && u.username).includes(clean));
    if (partials.length === 1) return partials[0];

    return null;
  }

  function parseAccessList(rawAccess) {
    if (Array.isArray(rawAccess)) {
      return rawAccess.map(s => String(s || '').trim()).filter(Boolean);
    }
    if (typeof rawAccess === 'string') {
      return rawAccess.split(',').map(s => s.trim()).filter(Boolean);
    }
    return [];
  }

  function readSyncAccessState(username) {
    const cleanName = cleanUserStr(username);
    if (!cleanName) return { known: false, access: [] };

    try {
      const storedFor = cleanUserStr(localStorage.getItem(USER_ACCESS_FOR_KEY));
      const storedRaw = localStorage.getItem(USER_ACCESS_KEY);
      if (storedFor && storedFor === cleanName && storedRaw !== null) {
        const parsed = JSON.parse(storedRaw);
        if (Array.isArray(parsed)) {
          return { known: true, access: parseAccessList(parsed) };
        }
      }
    } catch (e) {}

    try {
      const cacheRaw = localStorage.getItem(USERS_CACHE_KEY);
      if (cacheRaw) {
        const list = JSON.parse(cacheRaw);
        const found = findUserInList(list, username);
        if (found) {
          return { known: true, access: parseAccessList(found.access) };
        }
      }
    } catch (e) {}

    const seedFound = findUserInList(SEED_USERS_ACCESS, username);
    if (seedFound) {
      return { known: true, access: parseAccessList(seedFound.access) };
    }

    return { known: false, access: [] };
  }

  function hasAccessForPolicy(accessList, policy) {
    if (!policy || !Array.isArray(policy.keys) || policy.keys.length === 0) {
      return true;
    }

    const normalized = new Set(parseAccessList(accessList).map(normToken).filter(Boolean));
    if (normalized.has('ALL')) return true;

    if (policy.keys.includes('*ANY*')) {
      return normalized.size > 0;
    }

    return policy.keys.some(k => normalized.has(normToken(k)));
  }

  function persistUserAccess(username, accessList) {
    const clean = cleanUserStr(username);
    const list = parseAccessList(accessList);
    try {
      localStorage.setItem(USER_ACCESS_KEY, JSON.stringify(list));
      localStorage.setItem(USER_ACCESS_FOR_KEY, clean);
    } catch (e) {}
    return list;
  }

  function syncFromUsersList(usersList) {
    if (!Array.isArray(usersList) || usersList.length === 0) return null;
    try {
      const slim = usersList
        .filter(u => u && u.username)
        .map(u => ({ username: String(u.username).trim(), access: parseAccessList(u.access) }));
      localStorage.setItem(USERS_CACHE_KEY, JSON.stringify(slim));
    } catch (e) {}

    const activeUser = getUsername();
    if (!activeUser) return null;

    const matched = findUserInList(usersList, activeUser);
    const access = matched ? parseAccessList(matched.access) : [];
    persistUserAccess(activeUser, access);
    return access;
  }

  // ---------- Scoped UI Styles (Self-Contained Across All Pages) ----------
  function ensureAccessStyles() {
    if (document.getElementById('fmsAccessControlStyles')) return;
    const style = document.createElement('style');
    style.id = 'fmsAccessControlStyles';
    style.textContent = `
      .fms-access-locked {
        position: relative;
        opacity: 0.78;
      }
      .nav-tab.fms-access-locked {
        opacity: 1;
      }
      .nav-tab.fms-access-locked .nav-icon {
        position: relative;
      }
      .nav-tab.fms-access-locked .nav-icon > svg:first-child {
        opacity: 0.55;
        filter: grayscale(0.8);
      }
      .nav-tab.fms-access-locked .nav-label {
        color: #b91c1c !important;
      }
      #navCenterAiBtn.fms-access-locked {
        opacity: 1;
      }
      #navCenterAiBtn.fms-access-locked .action-circle > svg:first-child {
        opacity: 0.6;
      }
      .fms-lock-dot-badge {
        position: absolute;
        top: -2px;
        right: 4px;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
        border: 1.5px solid #ffffff;
        box-shadow: 0 2px 6px rgba(185, 28, 28, 0.45);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #ffffff;
        pointer-events: none;
        z-index: 6;
      }
      .fms-lock-dot-badge--ai {
        top: 0;
        right: -1px;
        width: 18px;
        height: 18px;
        border-width: 2px;
      }
      .fms-lock-dot-badge--sm {
        top: -3px;
        right: -3px;
        width: 14px;
        height: 14px;
        border-width: 1.5px;
      }
      .fms-access-lock-chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 9px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.25px;
        color: #b91c1c;
        background: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 999px;
        padding: 2px 7px;
        margin-top: 5px;
        flex-shrink: 0;
      }
      .fms-access-modal-overlay {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: rgba(11, 27, 20, 0.68);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        box-sizing: border-box;
      }
      .fms-access-modal-overlay[hidden] {
        display: none !important;
      }
      @keyframes fmsCardPop {
        0% { opacity: 0; transform: translateY(14px) scale(0.94); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes fmsIconFloat {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-3px); }
      }
      .fms-access-card {
        position: relative;
        width: 100%;
        max-width: 342px;
        background: linear-gradient(180deg, #fff6f6 0%, #ffffff 34%, #ffffff 100%);
        border: 1px solid rgba(185, 28, 28, 0.14);
        border-radius: 26px;
        padding: 28px 22px 22px;
        text-align: center;
        overflow: hidden;
        box-shadow: 0 26px 60px rgba(11, 27, 20, 0.34), 0 4px 14px rgba(185, 28, 28, 0.08);
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        color: #153829;
        box-sizing: border-box;
        animation: fmsCardPop 0.32s cubic-bezier(0.34, 1.4, 0.64, 1);
      }
      .fms-access-card::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 4px;
        background: linear-gradient(90deg, #ef4444 0%, #f97316 55%, #facc15 100%);
      }
      .fms-access-icon-wrap {
        position: relative;
        width: 92px;
        height: 92px;
        margin: 0 auto 14px;
        border-radius: 50%;
        background: radial-gradient(circle at 50% 45%, rgba(254, 226, 226, 0.85) 0%, rgba(254, 243, 199, 0.5) 58%, rgba(255, 255, 255, 0) 76%);
        display: flex;
        align-items: center;
        justify-content: center;
        animation: fmsIconFloat 3.2s ease-in-out infinite;
      }
      .fms-access-icon-img {
        width: 78px;
        height: 78px;
        display: block;
        object-fit: contain;
        filter: drop-shadow(0 6px 12px rgba(185, 28, 28, 0.16));
      }
      .fms-access-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.9px;
        text-transform: uppercase;
        color: #b91c1c;
        background: #fff1f2;
        border: 1px solid #fecdd3;
        padding: 4px 12px;
        border-radius: 999px;
        margin-bottom: 12px;
        box-shadow: 0 2px 6px rgba(185, 28, 28, 0.08);
      }
      .fms-access-badge::before {
        content: '';
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #ef4444;
        box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.2);
      }
      .fms-access-title {
        margin: 0 0 8px;
        font-size: 19px;
        font-weight: 800;
        letter-spacing: -0.3px;
        color: #0f2f21;
        line-height: 1.22;
      }
      .fms-access-desc {
        margin: 0 0 14px;
        font-size: 12.5px;
        line-height: 1.55;
        color: #4b5c54;
        font-weight: 500;
      }
      .fms-access-desc strong {
        color: #0d5c3a;
        font-weight: 750;
      }
      .fms-access-user-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 10.5px;
        font-weight: 700;
        color: #0d5c3a;
        background: #f0fdf4;
        border: 1px solid #a7f3d0;
        border-radius: 999px;
        padding: 5px 13px;
        margin: 0 auto 18px;
        box-shadow: 0 1px 4px rgba(13, 92, 58, 0.07);
      }
      .fms-access-user-pill::before {
        content: '';
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #10b981;
      }
      .fms-access-actions {
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .fms-access-btn-primary {
        width: 100%;
        height: 44px;
        border-radius: 999px;
        border: none;
        background: linear-gradient(135deg, #0e6b43 0%, #08492d 100%);
        color: #ffffff;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 800;
        letter-spacing: 0.1px;
        cursor: pointer;
        box-shadow: 0 8px 18px rgba(13, 92, 58, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.18);
        transition: transform 0.16s ease, box-shadow 0.16s ease;
      }
      .fms-access-btn-primary:hover {
        transform: translateY(-1px);
        box-shadow: 0 10px 22px rgba(13, 92, 58, 0.34);
      }
      .fms-access-btn-primary:active {
        transform: scale(0.97);
      }
      .fms-access-btn-secondary {
        width: 100%;
        height: 40px;
        border-radius: 999px;
        border: 1.5px solid rgba(13, 92, 58, 0.2);
        background: #fbf8f1;
        color: #0d5c3a;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 750;
        cursor: pointer;
        transition: background 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
      }
      .fms-access-btn-secondary:hover {
        background: #f0fdf4;
        border-color: rgba(13, 92, 58, 0.38);
      }
      .fms-access-btn-secondary:active {
        transform: scale(0.97);
      }
      .fms-access-btn-danger {
        width: 100%;
        height: 36px;
        border-radius: 999px;
        border: 1px solid #fecdd3;
        background: #fff1f2;
        color: #be123c;
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
      }
      .fms-access-page-gate {
        position: fixed;
        inset: 0;
        z-index: 99998;
        background: #fbf6eb;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        box-sizing: border-box;
      }
      .fms-access-page-gate[hidden] {
        display: none !important;
      }
      .ps-info-grid {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important;
      }
      .ps-info-item {
        min-width: 0 !important;
      }
      .ps-info-item.ps-info-item--wide {
        grid-column: 1 / -1 !important;
      }
      .ps-info-item.ps-info-item--inline {
        grid-column: 1 / -1 !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 8px !important;
      }
      .ps-info-item--wide .ps-info-val {
        white-space: normal !important;
        overflow: visible !important;
        text-overflow: clip !important;
        font-size: 11px !important;
        line-height: 1.45 !important;
        overflow-wrap: anywhere !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function shieldLockIconSvg() {
    return `<img src="no-access-icon.png" alt="Access Restricted" class="fms-access-icon-img" width="78" height="78">`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- Modal Warning (Shown When Clicking Restricted Tabs/Cards) ----------
  function showAccessDeniedModal(tabLabel) {
    ensureAccessStyles();
    const label = tabLabel || 'this module';
    const username = getUsername() || 'User';

    let overlay = document.getElementById('fmsAccessModalOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'fmsAccessModalOverlay';
      overlay.className = 'fms-access-modal-overlay';
      overlay.setAttribute('role', 'alertdialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.hidden = true;
      overlay.innerHTML = `
        <div class="fms-access-card">
          <div class="fms-access-icon-wrap">${shieldLockIconSvg()}</div>
          <span class="fms-access-badge">Access Restricted</span>
          <h3 class="fms-access-title" id="fmsAccessModalTitle">No Access</h3>
          <p class="fms-access-desc" id="fmsAccessModalDesc"></p>
          <div class="fms-access-user-pill" id="fmsAccessModalUser"></div>
          <div class="fms-access-actions">
            <button type="button" class="fms-access-btn-primary" id="fmsAccessModalOkBtn">OK, Got It</button>
            <button type="button" class="fms-access-btn-secondary" id="fmsAccessModalRefreshBtn">Refresh Permissions</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.hidden = true;
      });
      overlay.querySelector('#fmsAccessModalOkBtn').addEventListener('click', () => {
        overlay.hidden = true;
      });
      overlay.querySelector('#fmsAccessModalRefreshBtn').addEventListener('click', async () => {
        const btn = overlay.querySelector('#fmsAccessModalRefreshBtn');
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Checking Access...';
        try {
          await syncLiveUsersFromSheet(true);
          decorateAccessState();
          const targetPolicy = overlay._pendingPolicy;
          const current = getEffectiveAccess();
          if (targetPolicy && hasAccessForPolicy(current, targetPolicy)) {
            overlay.hidden = true;
            if (typeof window.showToast === 'function') {
              window.showToast(`Access granted for ${label}!`);
            }
          } else {
            btn.textContent = 'Still No Access — Contact Admin';
            setTimeout(() => { btn.textContent = orig; }, 1800);
          }
        } catch (err) {
          btn.textContent = 'Offline — Retry Later';
          setTimeout(() => { btn.textContent = orig; }, 1800);
        } finally {
          btn.disabled = false;
        }
      });
    }

    overlay._pendingPolicy = { keys: [normToken(label)], label };
    if (LABEL_POLICIES[String(label).toUpperCase()]) {
      overlay._pendingPolicy = LABEL_POLICIES[String(label).toUpperCase()];
    }

    overlay.querySelector('#fmsAccessModalTitle').textContent = `No Access to ${label}`;
    overlay.querySelector('#fmsAccessModalDesc').innerHTML =
      `You do not have permission to access <strong>${escapeHtml(label)}</strong>.<br>Please contact the <strong>Admin</strong> to grant access.`;
    overlay.querySelector('#fmsAccessModalUser').textContent = `User: ${username}`;
    overlay.hidden = false;
  }

  // ---------- Full-Screen Page Gate (Shown When Opening Restricted URL Directly) ----------
  function showPageAccessGate(policy) {
    const mount = () => {
      ensureAccessStyles();
      showDocument();
      const label = (policy && policy.label) || 'this page';
      const username = getUsername() || 'User';

      let gate = document.getElementById('fmsAccessPageGate');
      if (!gate) {
        gate = document.createElement('div');
        gate.id = 'fmsAccessPageGate';
        gate.className = 'fms-access-page-gate';
        gate.setAttribute('role', 'alertdialog');
        gate.setAttribute('aria-modal', 'true');
        gate.innerHTML = `
          <div class="fms-access-card">
            <div class="fms-access-icon-wrap">${shieldLockIconSvg()}</div>
            <span class="fms-access-badge">Access Restricted</span>
            <h2 class="fms-access-title" id="fmsGateTitle">You Don't Have Access</h2>
            <p class="fms-access-desc" id="fmsGateDesc"></p>
            <div class="fms-access-user-pill" id="fmsGateUser"></div>
            <div class="fms-access-actions">
              <button type="button" class="fms-access-btn-primary" id="fmsGateHomeBtn">Back to Home</button>
              <button type="button" class="fms-access-btn-secondary" id="fmsGateRefreshBtn">Refresh Permissions</button>
              <button type="button" class="fms-access-btn-danger" id="fmsGateSignOutBtn" title="Sign Out" aria-label="Sign Out" style="width: 46px; height: 46px; border-radius: 50%; border: none; background: #ff2147; color: #ffffff; box-shadow: 0 5px 14px rgba(255, 33, 71, 0.34); padding: 0; margin: 4px auto 0; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">
                <svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="#ffffff" stroke-width="3.9" stroke-linecap="round" aria-hidden="true">
                  <path d="M16 6.2V13.8"/>
                  <path d="M9.7 9.7A9.1 9.1 0 1 0 22.3 9.7"/>
                </svg>
              </button>
            </div>
          </div>
        `;
        document.body.appendChild(gate);

        gate.querySelector('#fmsGateHomeBtn').addEventListener('click', () => {
          window.location.replace('index.html');
        });
        gate.querySelector('#fmsGateSignOutBtn').addEventListener('click', () => {
          fmsSignOut({ skipConfirm: true });
        });
        gate.querySelector('#fmsGateRefreshBtn').addEventListener('click', async () => {
          const btn = gate.querySelector('#fmsGateRefreshBtn');
          const orig = btn.textContent;
          btn.disabled = true;
          btn.textContent = 'Checking Access...';
          try {
            await syncLiveUsersFromSheet(true);
            const current = getEffectiveAccess();
            if (hasAccessForPolicy(current, policy)) {
              gate.hidden = true;
              window.location.reload();
              return;
            }
            btn.textContent = 'Still No Access — Contact Admin';
            setTimeout(() => { btn.textContent = orig; }, 1800);
          } catch (err) {
            btn.textContent = 'Offline — Retry Later';
            setTimeout(() => { btn.textContent = orig; }, 1800);
          } finally {
            btn.disabled = false;
          }
        });
      }

      gate.querySelector('#fmsGateTitle').textContent = `No Access to ${label}`;
      gate.querySelector('#fmsGateDesc').innerHTML =
        `You do not have access to <strong>${escapeHtml(label)}</strong>.<br>Please contact the <strong>Admin</strong>.`;
      gate.querySelector('#fmsGateUser').textContent = `User: ${username}`;
      gate.hidden = false;
    };

    if (document.body) {
      mount();
    } else {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    }
  }

  function hidePageAccessGate() {
    const gate = document.getElementById('fmsAccessPageGate');
    if (gate) gate.hidden = true;
    showDocument();
  }

  function getEffectiveAccess() {
    const username = getUsername();
    const state = readSyncAccessState(username);
    return state.access;
  }

  // ---------- Live Fetch From Google Sheet "USERS" + IndexedDB Read ----------
  function readUsersFromExistingIdb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve([]);
      try {
        const req = indexedDB.open('FMS_Workspace_DB');
        req.onsuccess = (ev) => {
          const db = ev.target.result;
          try {
            if (!db.objectStoreNames.contains('users')) {
              db.close();
              return resolve([]);
            }
            const tx = db.transaction(['users'], 'readonly');
            const storeReq = tx.objectStore('users').getAll();
            storeReq.onsuccess = () => {
              const rows = Array.isArray(storeReq.result) ? storeReq.result : [];
              db.close();
              resolve(rows);
            };
            storeReq.onerror = () => {
              db.close();
              resolve([]);
            };
          } catch (e) {
            try { db.close(); } catch (_) {}
            resolve([]);
          }
        };
        req.onerror = () => resolve([]);
      } catch (e) {
        resolve([]);
      }
    });
  }

  let liveSyncPromise = null;
  async function syncLiveUsersFromSheet(force = false) {
    if (liveSyncPromise && !force) return liveSyncPromise;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

    liveSyncPromise = (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 7000) : null;
      try {
        const url = `https://docs.google.com/spreadsheets/d/${USERS_SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(USERS_SHEET_NAME)}&_t=${Date.now()}`;
        const res = await fetch(url, {
          cache: 'no-store',
          signal: controller ? controller.signal : undefined
        });
        if (!res.ok) return null;
        const txt = await res.text();
        const start = txt.indexOf('{');
        const end = txt.lastIndexOf('}') + 1;
        if (start < 0 || end <= start) return null;

        const data = JSON.parse(txt.substring(start, end));
        const rows = (data.table && data.table.rows) || [];
        const users = [];
        rows.forEach(r => {
          const c = r.c || [];
          const uname = c[0] && c[0].v ? String(c[0].v).trim() : '';
          const acc = c[2] && c[2].v ? String(c[2].v).trim() : '';
          if (uname && uname.toUpperCase() !== 'USERNAME') {
            users.push({
              username: uname,
              access: acc ? acc.split(',').map(s => s.trim()).filter(Boolean) : []
            });
          }
        });

        if (users.length > 0) {
          syncFromUsersList(users);
          return users;
        }
        return null;
      } catch (e) {
        return null;
      } finally {
        if (timer) clearTimeout(timer);
        liveSyncPromise = null;
      }
    })();

    return liveSyncPromise;
  }

  // ---------- Target Resolution & Visual Lock Decoration ----------
  function resolveTargetPolicy(targetEl) {
    if (!targetEl || !targetEl.closest) return null;

    const myEolRepBtn = targetEl.closest('#eolMyReportBtn');
    if (myEolRepBtn) return PAGE_POLICIES['my-report.html'];

    const myLabRepBtn = targetEl.closest('#labMyReportBtn');
    if (myLabRepBtn) return PAGE_POLICIES['my-lab-report.html'];

    const myMdtRepBtn = targetEl.closest('#mdtMyReportBtn');
    if (myMdtRepBtn) return PAGE_POLICIES['my-maintenance-report.html'];

    const whBtn = targetEl.closest('#segKpiBtn, #qlStoreReportBtn');
    if (whBtn) return WAREHOUSE_POLICY;

    const aiBtn = targetEl.closest('#navCenterAiBtn');
    if (aiBtn) return PAGE_POLICIES['fms-ai.html'];

    const reportTab = targetEl.closest('.nav-tab[data-view="reports"], .nav-tab[href="report.html"]');
    if (reportTab) return PAGE_POLICIES['report.html'];

    const link = targetEl.closest('a[href]');
    if (link) {
      const rawHref = (link.getAttribute('href') || '').trim();
      if (rawHref && !rawHref.startsWith('#') && !rawHref.startsWith('javascript:')) {
        const file = rawHref.split('?')[0].split('#')[0].split('/').pop().toLowerCase();
        if (Object.prototype.hasOwnProperty.call(PAGE_POLICIES, file)) {
          return PAGE_POLICIES[file];
        }
      }
    }

    const stageOrSide = targetEl.closest('.stage-card[data-label], .side-item[data-label]');
    if (stageOrSide) {
      const lbl = String(stageOrSide.dataset.label || '').trim().toUpperCase();
      if (LABEL_POLICIES[lbl]) return LABEL_POLICIES[lbl];
    }

    return null;
  }

  function miniLockSvg(size) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="stroke: #ffffff !important; stroke-width: 2.6px !important; fill: none !important; display: block; width: ${size}px; height: ${size}px; animation: none !important; filter: none !important;" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" ry="2"></rect>
      <path d="M8 11V7a4 4 0 0 1 8 0v4"></path>
    </svg>`;
  }

  function applyLockChip(el, locked) {
    if (!el) return;
    el.classList.toggle('fms-access-locked', locked);
    const existingChip = el.querySelector('.fms-access-lock-chip');
    const existingDot = el.querySelector('.fms-lock-dot-badge');
    if (locked) {
      const isCardOrSide = el.classList.contains('stage-card') || el.classList.contains('side-item');
      if (isCardOrSide) {
        if (!existingChip) {
          const chip = document.createElement('span');
          chip.className = 'fms-access-lock-chip';
          chip.textContent = 'No Access';
          const target = el.querySelector('.stage-card-info, .side-item-content');
          if (target) target.appendChild(chip);
        }
      } else if (el.classList.contains('nav-tab')) {
        if (!existingDot) {
          const dot = document.createElement('span');
          dot.className = 'fms-lock-dot-badge';
          dot.title = 'No Access';
          dot.setAttribute('aria-hidden', 'true');
          dot.innerHTML = miniLockSvg(9);
          const iconWrap = el.querySelector('.nav-icon') || el;
          iconWrap.appendChild(dot);
        }
      } else if (el.id === 'navCenterAiBtn') {
        if (!existingDot) {
          const dot = document.createElement('span');
          dot.className = 'fms-lock-dot-badge fms-lock-dot-badge--ai';
          dot.title = 'No Access';
          dot.setAttribute('aria-hidden', 'true');
          dot.innerHTML = miniLockSvg(10);
          const circle = el.querySelector('.action-circle') || el;
          circle.appendChild(dot);
        }
      } else if (el.id === 'segKpiBtn' || el.id === 'eolMyReportBtn' || el.id === 'labMyReportBtn' || el.id === 'mdtMyReportBtn') {
        if (!existingDot) {
          const dot = document.createElement('span');
          dot.className = 'fms-lock-dot-badge fms-lock-dot-badge--sm';
          dot.title = 'No Access';
          dot.setAttribute('aria-hidden', 'true');
          dot.innerHTML = miniLockSvg(8);
          el.appendChild(dot);
        }
      }
      el.setAttribute('data-access-locked', '1');
    } else {
      if (existingChip) existingChip.remove();
      if (existingDot) existingDot.remove();
      el.removeAttribute('data-access-locked');
    }
  }

  function decorateAccessState() {
    if (isLoginPage() || !isLoggedIn()) return;
    ensureAccessStyles();

    const access = getEffectiveAccess();

    // Sync native FCM topic subscription for Maintenance Daily Pending Action notifications
    try {
      if (window.FMS_NATIVE && typeof window.FMS_NATIVE.setMaintenanceTopic === 'function') {
        const hasMaint = hasAccessForPolicy(access, PAGE_POLICIES['maintenance-daily-task.html']);
        window.FMS_NATIVE.setMaintenanceTopic(Boolean(hasMaint));
        if (typeof window.FMS_NATIVE.setUserTopic === 'function') {
          window.FMS_NATIVE.setUserTopic(getUsername(), Boolean(hasMaint));
        }
      }
    } catch (e) {}

    // Decorate stage cards, side drawer links, report links, Warehouse switcher & nav items
    const candidates = document.querySelectorAll(
      '.stage-card, .side-item, #eolMyReportBtn, #labMyReportBtn, #mdtMyReportBtn, #segKpiBtn, #qlStoreReportBtn, #navCenterAiBtn, .nav-tab[data-view="reports"], .nav-tab[href="report.html"], .report-stage-card'
    );
    candidates.forEach(el => {
      const policy = resolveTargetPolicy(el);
      const locked = Boolean(policy && !hasAccessForPolicy(access, policy));
      applyLockChip(el, locked);
    });

    // Update dynamic "Access Level" text in Profile Sheet across all pages
    document.querySelectorAll('.ps-info-grid').forEach(grid => {
      const items = Array.from(grid.querySelectorAll('.ps-info-item'));
      let accessItem = null;
      let appItem = null;
      items.forEach(item => {
        const lbl = item.querySelector('.ps-info-label');
        const val = item.querySelector('.ps-info-val');
        if (!lbl || !val) return;
        const txt = lbl.textContent.trim().toLowerCase();
        if (txt === 'access level') {
          accessItem = item;
          val.textContent = access.length > 0 ? access.join(', ') : 'No Access (Contact Admin)';
        } else if (txt === 'current app') {
          appItem = item;
        }
      });
      if (accessItem) {
        accessItem.classList.add('ps-info-item--wide');
        if (appItem && items.length % 2 === 0) {
          appItem.classList.add('ps-info-item--inline');
        }
      }
    });
  }

  function installClickAccessGuard() {
    document.addEventListener('click', (e) => {
      if (isLoginPage() || !isLoggedIn()) return;
      const policy = resolveTargetPolicy(e.target);
      if (!policy) return;

      const access = getEffectiveAccess();

    // Sync native FCM topic subscription for Maintenance Daily Pending Action notifications
    try {
      if (window.FMS_NATIVE && typeof window.FMS_NATIVE.setMaintenanceTopic === 'function') {
        const hasMaint = hasAccessForPolicy(access, PAGE_POLICIES['maintenance-daily-task.html']);
        window.FMS_NATIVE.setMaintenanceTopic(Boolean(hasMaint));
        if (typeof window.FMS_NATIVE.setUserTopic === 'function') {
          window.FMS_NATIVE.setUserTopic(getUsername(), Boolean(hasMaint));
        }
      }
    } catch (e) {}
      if (hasAccessForPolicy(access, policy)) return;

      // Block navigation or inline handlers BEFORE they run
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }

      // Close side drawer if open so modal sits cleanly in front
      document.getElementById('sidePanel')?.classList.remove('open');
      document.getElementById('sideOverlay')?.classList.remove('open');

      showAccessDeniedModal(policy.label);
    }, true);
  }

  // ---------- Unified Sign Out ----------
  function fmsSignOut(options) {
    const opts = options || {};
    if (!opts.skipConfirm) {
      if (!window.confirm('Are you sure you want to sign out?')) return false;
    }
    try {
      if (window.FMS_NATIVE && typeof window.FMS_NATIVE.setUserTopic === 'function') {
        window.FMS_NATIVE.setUserTopic('', false);
      }
      if (window.FMS_NATIVE && typeof window.FMS_NATIVE.setMaintenanceTopic === 'function') {
        window.FMS_NATIVE.setMaintenanceTopic(false);
      }
    } catch (e) {}
    try {
      localStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(USER_ACCESS_KEY);
      localStorage.removeItem(USER_ACCESS_FOR_KEY);
      sessionStorage.setItem(JUST_LOCKED_KEY, '1');
    } catch (e) {}
    redirectToLogin(true);
    return true;
  }

  window.fmsSignOut = fmsSignOut;
  window.fmsIsLoggedIn = isLoggedIn;
  window.FMS_ACCESS = {
    normToken,
    hasAccess: (policyOrKey) => {
      const access = getEffectiveAccess();

    // Sync native FCM topic subscription for Maintenance Daily Pending Action notifications
    try {
      if (window.FMS_NATIVE && typeof window.FMS_NATIVE.setMaintenanceTopic === 'function') {
        const hasMaint = hasAccessForPolicy(access, PAGE_POLICIES['maintenance-daily-task.html']);
        window.FMS_NATIVE.setMaintenanceTopic(Boolean(hasMaint));
        if (typeof window.FMS_NATIVE.setUserTopic === 'function') {
          window.FMS_NATIVE.setUserTopic(getUsername(), Boolean(hasMaint));
        }
      }
    } catch (e) {}
      if (typeof policyOrKey === 'string') {
        return hasAccessForPolicy(access, { keys: [policyOrKey], label: policyOrKey });
      }
      return hasAccessForPolicy(access, policyOrKey);
    },
    getCurrentAccess: getEffectiveAccess,
    syncLiveUsers: syncLiveUsersFromSheet,
    syncFromUsersList: (usersList) => {
      const res = syncFromUsersList(usersList);
      if (document.body) {
        decorateAccessState();
        const pagePolicy = PAGE_POLICIES[getCurrentPageFile()];
        if (pagePolicy) {
          if (hasAccessForPolicy(getEffectiveAccess(), pagePolicy)) {
            hidePageAccessGate();
          } else {
            showPageAccessGate(pagePolicy);
          }
        }
      }
      return res;
    },
    refreshDecorations: decorateAccessState,
    showDeniedModal: showAccessDeniedModal
  };

  // ---------- Login / Lock Screen Mode ----------
  if (isLoginPage()) {
    if (isLoggedIn()) {
      redirectToHome();
      return;
    }

    let lockNoticeShown = false;
    const cleanUrl = window.location.pathname + (window.location.hash || '');

    const armBackLock = () => {
      if (isLoggedIn()) return;
      try {
        history.replaceState({ nimbusLock: 'base' }, '', cleanUrl);
        history.pushState({ nimbusLock: 'guard' }, '', cleanUrl);
      } catch (e) {}
    };

    const maybeShowLockedToast = () => {
      let locked = false;
      try {
        if (window.location.search.indexOf('locked=1') !== -1 || sessionStorage.getItem(JUST_LOCKED_KEY) === '1') {
          locked = true;
          sessionStorage.removeItem(JUST_LOCKED_KEY);
        }
      } catch (e) {}

      if (locked && !lockNoticeShown) {
        lockNoticeShown = true;
        const displayMsg = () => {
          if (typeof window.showToast === 'function') {
            window.showToast('Signed out — session locked');
          } else {
            const toastEl = document.getElementById('toast');
            if (toastEl) {
              toastEl.textContent = 'Signed out — session locked';
              toastEl.classList.add('show');
              setTimeout(() => toastEl.classList.remove('show'), 2200);
            }
          }
        };
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', () => setTimeout(displayMsg, 80), { once: true });
        } else {
          setTimeout(displayMsg, 80);
        }
      }
    };

    maybeShowLockedToast();
    armBackLock();

    window.addEventListener('popstate', () => {
      if (isLoggedIn()) {
        redirectToHome();
        return;
      }
      try {
        history.pushState({ nimbusLock: 'guard' }, '', cleanUrl);
      } catch (e) {}
    });

    const rearmOnGesture = () => {
      if (isLoggedIn()) return;
      try {
        if (!history.state || history.state.nimbusLock !== 'guard') {
          history.pushState({ nimbusLock: 'guard' }, '', cleanUrl);
        }
      } catch (e) {}
    };
    window.addEventListener('pointerdown', rearmOnGesture, { passive: true });
    window.addEventListener('keydown', rearmOnGesture, { passive: true });

    window.addEventListener('pageshow', () => {
      if (isLoggedIn()) {
        redirectToHome();
      } else {
        showDocument();
        armBackLock();
      }
    });
    return;
  }

  // ---------- Protected App Page Mode ----------
  if (!isLoggedIn()) {
    redirectToLogin(false);
    return;
  }

  const currentFile = getCurrentPageFile();
  const pagePolicy = Object.prototype.hasOwnProperty.call(PAGE_POLICIES, currentFile)
    ? PAGE_POLICIES[currentFile]
    : null;
  const username = getUsername();
  const syncState = readSyncAccessState(username);

  if (pagePolicy) {
    if (syncState.known && !hasAccessForPolicy(syncState.access, pagePolicy)) {
      hideDocument();
      showPageAccessGate(pagePolicy);
    } else if (!syncState.known) {
      hideDocument();
    }
  }

  installClickAccessGuard();

  async function verifyAndRefreshAccess() {
    if (!isLoggedIn()) return;

    if (!syncState.known) {
      const idbUsers = await readUsersFromExistingIdb();
      if (idbUsers.length > 0) {
        syncFromUsersList(idbUsers);
      }
    }

    const postLocalAccess = getEffectiveAccess();
    const localKnownNow = readSyncAccessState(getUsername()).known;
    if (pagePolicy) {
      if (localKnownNow && hasAccessForPolicy(postLocalAccess, pagePolicy)) {
        hidePageAccessGate();
      } else if (localKnownNow) {
        showPageAccessGate(pagePolicy);
      }
    }

    decorateAccessState();

    // Always verify live against Google Sheet "USERS" in background (reflects sheet edits immediately)
    const liveUsers = await syncLiveUsersFromSheet(false);
    if (Array.isArray(liveUsers) && liveUsers.length > 0) {
      syncFromUsersList(liveUsers);
    }

    const finalAccess = getEffectiveAccess();
    if (pagePolicy) {
      if (hasAccessForPolicy(finalAccess, pagePolicy)) {
        hidePageAccessGate();
      } else {
        showPageAccessGate(pagePolicy);
      }
    }
    decorateAccessState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      decorateAccessState();
      verifyAndRefreshAccess();
    }, { once: true });
  } else {
    decorateAccessState();
    verifyAndRefreshAccess();
  }

  // Hide frozen DOM before entering bfcache so pressing Back after sign-out never flashes old content
  window.addEventListener('pagehide', () => {
    hideDocument();
  });

  window.addEventListener('pageshow', () => {
    if (!isLoggedIn()) {
      redirectToLogin(false);
    } else {
      const access = getEffectiveAccess();

    // Sync native FCM topic subscription for Maintenance Daily Pending Action notifications
    try {
      if (window.FMS_NATIVE && typeof window.FMS_NATIVE.setMaintenanceTopic === 'function') {
        const hasMaint = hasAccessForPolicy(access, PAGE_POLICIES['maintenance-daily-task.html']);
        window.FMS_NATIVE.setMaintenanceTopic(Boolean(hasMaint));
        if (typeof window.FMS_NATIVE.setUserTopic === 'function') {
          window.FMS_NATIVE.setUserTopic(getUsername(), Boolean(hasMaint));
        }
      }
    } catch (e) {}
      const state = readSyncAccessState(getUsername());
      if (pagePolicy) {
        if (state.known && !hasAccessForPolicy(access, pagePolicy)) {
          showPageAccessGate(pagePolicy);
        } else if (state.known) {
          hidePageAccessGate();
        }
      } else {
        showDocument();
      }
      decorateAccessState();
    }
  });

  window.addEventListener('popstate', () => {
    if (!isLoggedIn()) redirectToLogin(false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (!isLoggedIn()) {
        redirectToLogin(false);
      } else {
        verifyAndRefreshAccess();
      }
    }
  });

  window.addEventListener('focus', () => {
    if (!isLoggedIn()) redirectToLogin(false);
  });

  window.addEventListener('storage', (e) => {
    if ((!e.key || e.key === AUTH_KEY) && !isLoggedIn()) {
      redirectToLogin(false);
      return;
    }
    if (e.key === USER_ACCESS_KEY || e.key === USERS_CACHE_KEY) {
      decorateAccessState();
      if (pagePolicy) {
        if (hasAccessForPolicy(getEffectiveAccess(), pagePolicy)) {
          hidePageAccessGate();
        } else {
          showPageAccessGate(pagePolicy);
        }
      }
    }
  });
})();
