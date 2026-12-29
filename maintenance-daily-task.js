// ==========================================
// FMS WORKSPACE — MAINTENANCE-DAILY TASK CONTROLLER
// (maintenance-daily-task.js)
// Local-First Live Stopwatch + Immediate Database Sign In Sync
// ==========================================

(() => {
  'use strict';

  const MDT_DB_ID = '1_u7xBrG3f1fQOVHSzdvO6YYeK6i5yZ-mAMY5L66wUOw';
  const MDT_DROPDOWN_TAB = 'DROPDOWN';
  const MDT_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbwx4A-od2RmIMbHjGS4RRv0WlEPiAiUDVOois2i3mpamW78cp56O6K_IZvHvv_P7ZZS1w/exec';

  const CACHE_LOCATIONS_KEY = 'fms_mdt_locations_cache_v1';
  const CACHE_EMAILS_KEY = 'fms_mdt_emails_cache_v1';
  const ACTIVE_SESSION_KEY = 'fms_mdt_active_session_v1';
  const PENDING_QUEUE_KEY = 'fms_mdt_pending_queue_v1';
  const MDT_IDB_NAME = 'FMS_Maintenance_DB';
  const MDT_IDB_STORE = 'queue';
  const MAX_FILES = 5;
  const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
  const MAX_PHOTOS = 5;

  // Offline seed fallback matching Database DROPDOWN Column B
  const SEED_LOCATIONS = [
    'P-35',
    'P-32',
    'S-32',
    'S-18',
    'S-37',
    'S-47 & 48',
    'S-29',
    'S-10',
    'BANTALA',
    'P-17 & 18',
    'S-28',
    'P-38',
    'P-5&6',
    'P-37'
  ];

  // Offline seed fallback matching Database DROPDOWN Column P
  const SEED_EMAILS = [
    'arpan.nazir@triotrendexports.com',
    'subrata.sen@triotrendexports.com',
    'amalesh.ghosh@triotrendexports.com',
    'surajit.dutta@yamaifashions.com',
    'aloke.saha@triotrendexports.com',
    'r.vaidi@yamaifashions.com',
    'sujit.das@yamaifashions.com',
    'priyankur.kulkarni@triotrendexports.com',
    'arjun.kulkarni@yamaifashions.com',
    'jyoti.chhetri@triotrendexports.com',
    'panchanan.chattaraj@triotrendexports.com',
    'sanjay.rawat@yamaifashions.com'
  ];

  // State
  let locationsList = [];
  let emailsList = [];
  let selectedToEmails = [];
  let selectedCcEmails = [];
  let selectedVisitedAt = '';
  let selectedPriority = '';
  let activeSession = null; // { sessionId, taskId, visitedAt, signInEpochMs, signInIso, signInDisplay, synced, user }
  let stopwatchTimer = null;
  let attachedFiles = [];
  let chosenPhotos = [];
  let isFlushingQueue = false;
  let isSubmitting = false;

  // ---------- Helpers ----------
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window._mdtToastTimer);
    window._mdtToastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
  window.showToast = showToast;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normText(val) {
    return String(val || '').trim().toUpperCase().replace(/\s+/g, ' ');
  }

  function getUsername() {
    return (localStorage.getItem('nimbus_username') || 'Inspector').trim();
  }

  function pad2(n) {
    return String(Math.floor(Math.max(0, Number(n) || 0))).padStart(2, '0');
  }

  function formatDateDDMMYYYY(dateObj) {
    return `${pad2(dateObj.getDate())}/${pad2(dateObj.getMonth() + 1)}/${dateObj.getFullYear()}`;
  }

  function formatDateTimeDisplay(dateObj) {
    return `${formatDateDDMMYYYY(dateObj)} ${pad2(dateObj.getHours())}:${pad2(dateObj.getMinutes())}:${pad2(dateObj.getSeconds())}`;
  }

  function formatIsoToDDMMYYYY(isoStr) {
    if (!isoStr) return '';
    const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function formatElapsedHHMMSS(startMs, nowMs) {
    const totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
  }

  function generateSessionId() {
    const now = new Date();
    const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `MSN-${stamp}-${rand}`;
  }

  function formatBytesLabel(bytes) {
    if (!bytes || bytes < 1024) return `${Math.max(1, bytes || 0)} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${Math.round(kb)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  }

  // ---------- Storage & Queue ----------
  function readActiveSessionLocal() {
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.sessionId || !parsed.signInEpochMs) return null;
      // Only resume session belonging to current logged-in user
      if (parsed.user && normText(parsed.user) !== normText(getUsername())) {
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveActiveSessionLocal(sessionObj) {
    activeSession = sessionObj;
    try {
      if (sessionObj) {
        localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(sessionObj));
      } else {
        localStorage.removeItem(ACTIVE_SESSION_KEY);
      }
    } catch (e) {}
  }

  // Track submitted session IDs locally so background sync never resurrects a just-submitted session
  const submittedSessionIds = new Set();

  function openMdtIdb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      try {
        const req = indexedDB.open(MDT_IDB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(MDT_IDB_STORE)) {
            db.createObjectStore(MDT_IDB_STORE, { keyPath: 'queueKey' });
          }
        };
        req.onsuccess = (ev) => resolve(ev.target.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  function makeQueueKey(action, sessionId) {
    return `${action || 'submitTask'}::${sessionId || ''}`;
  }

  function readQueue() {
    try {
      const raw = localStorage.getItem(PENDING_QUEUE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveQueue(arr) {
    try {
      localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(arr));
    } catch (e) {
      // Large photo/file payloads are stored safely in IndexedDB
    }
  }

  async function enqueuePayload(payload) {
    const queueKey = makeQueueKey(payload.action, payload.sessionId);
    const entry = Object.assign({}, payload, { queueKey, queuedAt: Date.now() });

    const db = await openMdtIdb();
    if (db) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction([MDT_IDB_STORE], 'readwrite');
          tx.objectStore(MDT_IDB_STORE).put(entry);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    }

    // Mirror slim payloads into localStorage as an extra fallback
    try {
      const q = readQueue().filter(item => makeQueueKey(item.action, item.sessionId) !== queueKey);
      q.push(entry);
      localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(q));
    } catch (e) {
      // Quota exceeded with big attachments — IndexedDB holds it safely
    }
  }

  async function getAllQueuedPayloads() {
    const db = await openMdtIdb();
    const fromIdb = db ? await new Promise((resolve) => {
      try {
        const tx = db.transaction([MDT_IDB_STORE], 'readonly');
        const req = tx.objectStore(MDT_IDB_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch (e) {
        resolve([]);
      }
    }) : [];

    const fromLs = readQueue();
    const seen = new Set(fromIdb.map(i => i && (i.queueKey || makeQueueKey(i.action, i.sessionId))).filter(Boolean));
    const merged = fromIdb.slice();
    fromLs.forEach(item => {
      if (!item) return;
      const k = item.queueKey || makeQueueKey(item.action, item.sessionId);
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(Object.assign({}, item, { queueKey: k }));
      }
    });
    return merged.sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0));
  }

  async function removeFromQueue(action, sessionId) {
    const queueKey = makeQueueKey(action, sessionId);
    const db = await openMdtIdb();
    if (db) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction([MDT_IDB_STORE], 'readwrite');
          tx.objectStore(MDT_IDB_STORE).delete(queueKey);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    }
    const next = readQueue().filter(item => makeQueueKey(item.action, item.sessionId) !== queueKey);
    saveQueue(next);
  }

  function readCachedLocations() {
    try {
      const raw = localStorage.getItem(CACHE_LOCATIONS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr) && arr.length > 0) return arr;
    } catch (e) {}
    return SEED_LOCATIONS.slice();
  }

  function saveCachedLocations(arr) {
    try {
      if (Array.isArray(arr) && arr.length > 0) {
        localStorage.setItem(CACHE_LOCATIONS_KEY, JSON.stringify(arr));
      }
    } catch (e) {}
  }

  function readCachedEmails() {
    try {
      const raw = localStorage.getItem(CACHE_EMAILS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr) && arr.length > 0) return arr;
    } catch (e) {}
    return SEED_EMAILS.slice();
  }

  function saveCachedEmails(arr) {
    try {
      if (Array.isArray(arr) && arr.length > 0) {
        localStorage.setItem(CACHE_EMAILS_KEY, JSON.stringify(arr));
      }
    } catch (e) {}
  }

  // ---------- DOM Refs ----------
  const formEl = document.getElementById('mdtForm');
  const quickSyncBtn = document.getElementById('mdtQuickSyncBtn');
  const visitedDropdown = document.getElementById('mdtVisitedDropdown');
  const visitedTrigger = document.getElementById('mdtVisitedTrigger');
  const visitedText = document.getElementById('mdtVisitedText');
  const visitedSearch = document.getElementById('mdtVisitedSearch');
  const visitedList = document.getElementById('mdtVisitedList');
  const visitedInput = document.getElementById('mdt_visited_at');

  const checkInSection = document.getElementById('mdtCheckInSection');
  const activeBar = document.getElementById('mdtActiveBar');
  const activeLocPill = document.getElementById('mdtActiveLocPill');
  const activeTimeMeta = document.getElementById('mdtActiveTimeMeta');
  const taskFormSection = document.getElementById('mdtTaskFormSection');
  const stickyActions = document.getElementById('mdtStickyActions');

  const signInCard = document.getElementById('mdtSignInCard');
  const signInBtn = document.getElementById('mdtSignInBtn');
  const signInLabel = document.getElementById('mdtSignInLabel');
  const timerStatusEl = document.getElementById('mdtTimerStatus');
  const syncBadgeEl = document.getElementById('mdtSignInSyncBadge');
  const stopwatchEl = document.getElementById('mdtStopwatch');
  const clockHourEl = document.getElementById('mdtClockHour');
  const clockMinuteEl = document.getElementById('mdtClockMinute');
  const clockSecondEl = document.getElementById('mdtClockSecond');
  const miniClockHourEl = document.getElementById('mdtMiniClockHour');
  const miniClockMinuteEl = document.getElementById('mdtMiniClockMinute');
  const miniClockSecondEl = document.getElementById('mdtMiniClockSecond');
  let wallClockTimer = null;

  const obsInput = document.getElementById('mdt_observation');
  const priorityBtns = Array.from(document.querySelectorAll('#mdtPriorityGroup .mdt-priority-btn'));
  const priorityInput = document.getElementById('mdt_priority');
  const deadlineInput = document.getElementById('mdt_deadline');
  const deadlineDisplay = document.getElementById('mdt_deadline_display');

  const respNameInput = document.getElementById('mdt_resp_name');
  const respContactInput = document.getElementById('mdt_resp_contact');
  const respEmailInput = document.getElementById('mdt_resp_email');

  const attachFileBtn = document.getElementById('mdtAttachFileBtn');
  const fileInput = document.getElementById('mdtFileInput');
  const filesListEl = document.getElementById('mdtFilesList');
  const fileCountLabel = document.getElementById('mdtFileCountLabel');

  const cameraBtn = document.getElementById('mdtCameraBtn');
  const galleryBtn = document.getElementById('mdtGalleryBtn');
  const cameraInput = document.getElementById('mdtCameraInput');
  const galleryInput = document.getElementById('mdtGalleryInput');
  const photosGridEl = document.getElementById('mdtPhotosGrid');
  const photoCountLabel = document.getElementById('mdtPhotoCountLabel');

  const submitBtn = document.getElementById('mdtSubmitBtn');
  const openMailBtn = document.getElementById('mdtOpenMailBtn');
  const resetBtn = document.getElementById('mdtResetBtn');

  // Mail Composer DOM refs
  const mailOverlay = document.getElementById('mdtMailOverlay');
  const mailSheet = document.getElementById('mdtMailSheet');
  const mailCloseBtn = document.getElementById('mdtMailCloseBtn');
  const mailSubjectInput = document.getElementById('mdtMailSubject');
  const mailBodyInput = document.getElementById('mdtMailBody');
  const liveMailPreview = document.getElementById('mdtLiveMailPreview');
  const mailAttSummary = document.getElementById('mdtMailAttSummary');
  const sendOnlyBtn = document.getElementById('mdtSendOnlyBtn');
  const sendAndSubmitBtn = document.getElementById('mdtSendAndSubmitBtn');

  const toGroupEl = document.getElementById('mdtToGroup');
  const toErrorMsg = document.getElementById('mdtToErrorMsg');
  const toChipsEl = document.getElementById('mdtToChips');
  const toDropdown = document.getElementById('mdtToDropdown');
  const toTrigger = document.getElementById('mdtToTrigger');
  const toText = document.getElementById('mdtToText');
  const toSearch = document.getElementById('mdtToSearch');
  const toList = document.getElementById('mdtToList');
  const toCountEl = document.getElementById('mdtToCount');
  const toClearBtn = document.getElementById('mdtToClearBtn');
  const toDoneBtn = document.getElementById('mdtToDoneBtn');

  const ccChipsEl = document.getElementById('mdtCcChips');
  const ccDropdown = document.getElementById('mdtCcDropdown');
  const ccTrigger = document.getElementById('mdtCcTrigger');
  const ccText = document.getElementById('mdtCcText');
  const ccSearch = document.getElementById('mdtCcSearch');
  const ccList = document.getElementById('mdtCcList');
  const ccCountEl = document.getElementById('mdtCcCount');
  const ccClearBtn = document.getElementById('mdtCcClearBtn');
  const ccDoneBtn = document.getElementById('mdtCcDoneBtn');

  const lightboxEl = document.getElementById('mdtLightbox');
  const lightboxImg = document.getElementById('mdtLightboxImg');
  const lightboxCaption = document.getElementById('mdtLightboxCaption');
  const lightboxClose = document.getElementById('mdtLightboxClose');

  // ---------- Shell UI ----------
  function initShellUI() {
    const username = getUsername();
    const parts = username.split(/\s+/).filter(Boolean);
    const initials = parts.length > 1
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : username.slice(0, 2).toUpperCase();

    const userAvatarText = document.getElementById('userAvatarText');
    const profileUserName = document.getElementById('profileUserName');
    const profileAvatarText = document.getElementById('profileAvatarText');
    const profileAppVer = document.getElementById('profileAppVer');
    const todayLabel = document.getElementById('mdtTodayLabel');

    if (userAvatarText) userAvatarText.textContent = initials;
    if (profileUserName) profileUserName.textContent = username;
    if (profileAvatarText) profileAvatarText.textContent = initials;
    if (profileAppVer) {
      profileAppVer.textContent = 'v' + (localStorage.getItem('fms_installed_version') || '1.4.4');
    }
    if (todayLabel) {
      todayLabel.textContent = formatDateDDMMYYYY(new Date());
    }

    const topbar = document.querySelector('.topbar');
    if (topbar) {
      window.addEventListener('scroll', () => {
        topbar.classList.toggle('scrolled', window.scrollY > 8);
      }, { passive: true });
    }

    const bellBtn = document.getElementById('bellBtn');
    const notifSheet = document.getElementById('notifSheet');
    const notifOverlay = document.getElementById('notifOverlay');
    const notifCloseBtn = document.getElementById('notifCloseBtn');

    const avatarBtn = document.getElementById('avatarBtn');
    const profileSheet = document.getElementById('profileSheet');
    const profileOverlay = document.getElementById('profileOverlay');
    const profileCloseBtn = document.getElementById('profileCloseBtn');
    const profileSyncBtn = document.getElementById('mdtProfileSyncBtn');
    const profileLogoutBtn = document.getElementById('profileLogoutBtn');

    function closeNotif() {
      if (notifSheet) notifSheet.classList.remove('open');
      if (notifOverlay) notifOverlay.classList.remove('open');
    }

    function closeProfile() {
      if (profileSheet) profileSheet.classList.remove('open');
      if (profileOverlay) profileOverlay.classList.remove('open');
    }

    if (bellBtn) {
      bellBtn.addEventListener('click', () => {
        closeProfile();
        if (notifSheet) notifSheet.classList.add('open');
        if (notifOverlay) notifOverlay.classList.add('open');
      });
    }
    if (notifCloseBtn) notifCloseBtn.addEventListener('click', closeNotif);
    if (notifOverlay) notifOverlay.addEventListener('click', closeNotif);

    if (avatarBtn) {
      avatarBtn.addEventListener('click', () => {
        closeNotif();
        if (profileSheet) profileSheet.classList.add('open');
        if (profileOverlay) profileOverlay.classList.add('open');
      });
    }
    if (profileCloseBtn) profileCloseBtn.addEventListener('click', closeProfile);
    if (profileOverlay) profileOverlay.addEventListener('click', closeProfile);

    if (profileSyncBtn) {
      profileSyncBtn.addEventListener('click', async () => {
        closeProfile();
        await performFullSync(true);
      });
    }

    if (profileLogoutBtn) {
      profileLogoutBtn.addEventListener('click', () => {
        if (typeof window.fmsSignOut === 'function') {
          window.fmsSignOut();
          return;
        }
        localStorage.removeItem('nimbus_logged_in');
        localStorage.removeItem('nimbus_username');
        window.location.replace('login.html?locked=1');
      });
    }
  }

  // ---------- Database Fetch Helpers ----------
  async function fetchLocationsFromDirectQuery() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const url = `https://docs.google.com/spreadsheets/d/${MDT_DB_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(MDT_DROPDOWN_TAB)}&_t=${Date.now()}`;
      const res = await fetch(url, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) return [];
      const txt = await res.text();
      const start = txt.indexOf('{');
      const end = txt.lastIndexOf('}') + 1;
      if (start < 0 || end <= start) return [];

      const data = JSON.parse(txt.substring(start, end));
      const rows = (data.table && data.table.rows) || [];
      const seen = new Set();
      const out = [];

      rows.forEach(r => {
        const c = r && r.c ? r.c : [];
        const val = c[1] && (c[1].f !== undefined ? c[1].f : c[1].v);
        const clean = val !== undefined && val !== null ? String(val).trim() : '';
        if (!clean) return;
        const k = normText(clean);
        if (k === 'LOCATION') return;
        if (!seen.has(k)) {
          seen.add(k);
          out.push(clean);
        }
      });
      return out;
    } catch (e) {
      return [];
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchEmailsFromDirectQuery() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const url = `https://docs.google.com/spreadsheets/d/${MDT_DB_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(MDT_DROPDOWN_TAB)}&range=P1:P200&_t=${Date.now()}`;
      const res = await fetch(url, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) return [];
      const txt = await res.text();
      const start = txt.indexOf('{');
      const end = txt.lastIndexOf('}') + 1;
      if (start < 0 || end <= start) return [];

      const data = JSON.parse(txt.substring(start, end));
      const rows = (data.table && data.table.rows) || [];
      const seen = new Set();
      const out = [];

      rows.forEach(r => {
        const c = r && r.c ? r.c : [];
        const val = c[0] && (c[0].f !== undefined ? c[0].f : c[0].v);
        const clean = val !== undefined && val !== null ? String(val).trim() : '';
        if (!clean || clean.indexOf('@') < 1) return;
        const k = clean.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          out.push(clean);
        }
      });
      return out;
    } catch (e) {
      return [];
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchStateFromBackend() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      const sep = MDT_WEB_APP_URL.includes('?') ? '&' : '?';
      const url = `${MDT_WEB_APP_URL}${sep}user=${encodeURIComponent(getUsername())}&_t=${Date.now()}`;
      const res = await fetch(url, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json && json.success ? json : null;
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function postToBackend(payload) {
    // Use no-cors text/plain for reliable cross-origin delivery
    await fetch(MDT_WEB_APP_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
  }

  let flushAgainRequested = false;

  async function flushPendingQueue(showFeedback = false) {
    if (!navigator.onLine) return 0;
    if (isFlushingQueue) {
      flushAgainRequested = true;
      return 0;
    }
    isFlushingQueue = true;
    let syncedCount = 0;

    try {
      do {
        flushAgainRequested = false;
        const queue = await getAllQueuedPayloads();
        if (queue.length === 0) break;

        for (const item of queue) {
          if (!item) continue;
          const sendBody = Object.assign({}, item);
          delete sendBody.queueKey;
          delete sendBody.queuedAt;
          try {
            await postToBackend(sendBody);
            await removeFromQueue(item.action, item.sessionId);
            syncedCount++;

            if (item.action === 'signin' && activeSession && activeSession.sessionId === item.sessionId) {
              activeSession.synced = true;
              saveActiveSessionLocal(activeSession);
              updateSyncBadge('saved');
            }
          } catch (err) {
            // Keep safely in IndexedDB queue for automatic retry
          }
        }
      } while (flushAgainRequested && navigator.onLine);

      if (showFeedback && syncedCount > 0) {
        showToast(`${syncedCount} record(s) synced to Database!`);
      }
      return syncedCount;
    } finally {
      isFlushingQueue = false;
    }
  }

  // ---------- Visited At Dropdown ----------
  function renderVisitedList(filterQuery = '') {
    if (!visitedList) return;
    const q = normText(filterQuery);
    const filtered = q
      ? locationsList.filter(loc => normText(loc).includes(q))
      : locationsList;

    if (filtered.length === 0) {
      visitedList.innerHTML = '<li class="dropdown-item disabled">No locations found</li>';
      return;
    }

    visitedList.innerHTML = filtered.map(loc => {
      const isSelected = normText(loc) === normText(selectedVisitedAt);
      return `<li class="dropdown-item${isSelected ? ' selected' : ''}" data-value="${escapeHtml(loc)}">${escapeHtml(loc)}</li>`;
    }).join('');
  }

  function setVisitedAtValue(val, lockDropdown) {
    selectedVisitedAt = String(val || '').trim();
    if (visitedInput) visitedInput.value = selectedVisitedAt;
    if (visitedText) {
      visitedText.textContent = selectedVisitedAt || 'Select location...';
    }
    if (visitedTrigger) {
      visitedTrigger.classList.remove('is-missing-field');
      visitedTrigger.classList.toggle('is-disabled', Boolean(lockDropdown));
    }
    if (visitedDropdown && lockDropdown) {
      visitedDropdown.classList.remove('open');
    }
    renderVisitedList(visitedSearch ? visitedSearch.value : '');
  }

  function initDropdown() {
    if (!visitedTrigger || !visitedDropdown) return;

    visitedTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeSession) {
        showToast('Visit already signed in for ' + activeSession.visitedAt);
        return;
      }
      const isOpen = visitedDropdown.classList.toggle('open');
      if (isOpen && visitedSearch) {
        visitedSearch.value = '';
        renderVisitedList('');
        setTimeout(() => visitedSearch.focus(), 60);
      }
    });

    if (visitedSearch) {
      visitedSearch.addEventListener('input', () => {
        renderVisitedList(visitedSearch.value);
      });
      visitedSearch.addEventListener('click', (e) => e.stopPropagation());
    }

    if (visitedList) {
      visitedList.addEventListener('click', (e) => {
        const li = e.target.closest('.dropdown-item');
        if (!li || li.classList.contains('disabled')) return;
        const val = li.getAttribute('data-value') || '';
        setVisitedAtValue(val, false);
        visitedDropdown.classList.remove('open');
      });
    }

    document.addEventListener('click', (e) => {
      if (visitedDropdown && !visitedDropdown.contains(e.target)) {
        visitedDropdown.classList.remove('open');
      }
    });
  }

  // ---------- Live Stopwatch & Sign In ----------
  function updateSyncBadge(mode) {
    if (!syncBadgeEl) return;
    syncBadgeEl.classList.remove('is-pending', 'is-syncing');
    if (mode === 'syncing') {
      syncBadgeEl.hidden = false;
      syncBadgeEl.textContent = 'Syncing...';
      syncBadgeEl.classList.add('is-syncing');
    } else if (mode === 'pending') {
      syncBadgeEl.hidden = false;
      syncBadgeEl.textContent = 'Pending Sync';
      syncBadgeEl.classList.add('is-pending');
    } else {
      syncBadgeEl.textContent = '';
      syncBadgeEl.hidden = true;
    }
  }

  function updateWallClocks() {
    const now = new Date();
    const sec = now.getSeconds();
    const min = now.getMinutes() + sec / 60;
    const hr = (now.getHours() % 12) + min / 60;

    const secDeg = sec * 6;
    const minDeg = min * 6;
    const hrDeg = hr * 30;

    if (clockHourEl) clockHourEl.setAttribute('transform', `rotate(${hrDeg} 24 24)`);
    if (clockMinuteEl) clockMinuteEl.setAttribute('transform', `rotate(${minDeg} 24 24)`);
    if (clockSecondEl) clockSecondEl.setAttribute('transform', `rotate(${secDeg} 24 24)`);

    if (miniClockHourEl) miniClockHourEl.setAttribute('transform', `rotate(${hrDeg} 16 16)`);
    if (miniClockMinuteEl) miniClockMinuteEl.setAttribute('transform', `rotate(${minDeg} 16 16)`);
    if (miniClockSecondEl) miniClockSecondEl.setAttribute('transform', `rotate(${secDeg} 16 16)`);
  }

  function startWallClock() {
    updateWallClocks();
    if (wallClockTimer) clearInterval(wallClockTimer);
    wallClockTimer = setInterval(updateWallClocks, 1000);
  }

  function stopStopwatchInterval() {
    if (stopwatchTimer) {
      clearInterval(stopwatchTimer);
      stopwatchTimer = null;
    }
  }

  function tickStopwatch() {
    if (!activeSession || !stopwatchEl) return;
    stopwatchEl.textContent = formatElapsedHHMMSS(activeSession.signInEpochMs, Date.now());
  }

  function applyActiveSessionUI() {
    if (activeSession) {
      setVisitedAtValue(activeSession.visitedAt, true);

      // Step 2: Hide initial Sign In card, show Task Form + sticky corner Stopwatch bar
      if (checkInSection) checkInSection.hidden = true;
      if (activeBar) activeBar.hidden = false;
      if (taskFormSection) taskFormSection.hidden = false;
      if (stickyActions) stickyActions.hidden = false;

      if (activeLocPill) {
        activeLocPill.textContent = activeSession.visitedAt || '—';
      }
      if (activeTimeMeta) {
        const timeStr = activeSession.signInDisplay || formatDateTimeDisplay(new Date(activeSession.signInEpochMs));
        activeTimeMeta.textContent = `Signed in ${timeStr}`;
      }
      // Show badge ONLY when offline / pending sync — never linger on "Syncing..."
      updateSyncBadge(navigator.onLine || activeSession.synced ? 'saved' : 'pending');

      stopStopwatchInterval();
      tickStopwatch();
      stopwatchTimer = setInterval(tickStopwatch, 1000);
    } else {
      stopStopwatchInterval();

      // Step 1: Show ONLY Visit Check-In (Visited At + Sign In), hide Task Form & corner Stopwatch
      if (checkInSection) checkInSection.hidden = false;
      if (activeBar) activeBar.hidden = true;
      if (taskFormSection) taskFormSection.hidden = true;
      if (stickyActions) stickyActions.hidden = true;

      if (signInCard) signInCard.classList.remove('is-active');
      if (signInBtn) signInBtn.classList.remove('is-active');
      if (signInLabel) signInLabel.textContent = 'Sign In';
      if (timerStatusEl) timerStatusEl.textContent = '';
      if (stopwatchEl) stopwatchEl.textContent = '00:00:00';
      if (syncBadgeEl) syncBadgeEl.hidden = true;
      if (visitedTrigger) visitedTrigger.classList.remove('is-disabled');
    }
  }

  async function handleSignInClick() {
    if (activeSession) {
      showToast('Timer is already running');
      return;
    }

    if (!selectedVisitedAt) {
      if (visitedTrigger) {
        visitedTrigger.classList.add('is-missing-field');
        visitedTrigger.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      showToast('Please select Visited At first');
      return;
    }

    const now = new Date();
    const session = {
      sessionId: generateSessionId(),
      taskId: '',
      visitedAt: selectedVisitedAt,
      signInEpochMs: now.getTime(),
      signInIso: now.toISOString(),
      signInDisplay: formatDateTimeDisplay(now),
      user: getUsername(),
      synced: false
    };

    // Start stopwatch & open Step 2 form IMMEDIATELY (0ms)
    saveActiveSessionLocal(session);
    applyActiveSessionUI();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (navigator.vibrate) navigator.vibrate(25);

    const payload = {
      action: 'signin',
      sessionId: session.sessionId,
      visitedAt: session.visitedAt,
      signInIso: session.signInIso,
      signInTime: session.signInDisplay,
      submittedBy: session.user
    };

    if (navigator.onLine) {
      // Send directly immediately (<1s), no waiting behind queued photos/files;
      // only queue locally if the direct network call fails
      updateSyncBadge('saved');
      postToBackend(payload).then(() => {
        if (activeSession && activeSession.sessionId === session.sessionId) {
          activeSession.synced = true;
          saveActiveSessionLocal(activeSession);
        }
      }).catch(() => {
        enqueuePayload(payload).catch(() => {});
        if (activeSession && activeSession.sessionId === session.sessionId) {
          updateSyncBadge('pending');
        }
      });
    } else {
      enqueuePayload(payload).catch(() => {});
      updateSyncBadge('pending');
      showToast('Signed in offline! Will sync when online');
    }
  }

  // ---------- Priority Selector ----------
  function setPriorityValue(val) {
    selectedPriority = String(val || '').trim();
    if (priorityInput) priorityInput.value = selectedPriority;
    priorityBtns.forEach(btn => {
      const match = normText(btn.dataset.priority) === normText(selectedPriority);
      btn.classList.toggle('active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
    const grp = document.getElementById('mdtPriorityGroup');
    if (grp) grp.classList.remove('is-missing-field');
  }

  function initPrioritySelector() {
    priorityBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        setPriorityValue(btn.dataset.priority || '');
      });
    });
  }

  // ---------- Deadline Date Sync ----------
  function syncDeadlineDisplay() {
    if (!deadlineInput || !deadlineDisplay) return;
    const formatted = formatIsoToDDMMYYYY(deadlineInput.value);
    if (formatted) {
      deadlineDisplay.textContent = formatted;
      deadlineDisplay.classList.add('has-value');
    } else {
      deadlineDisplay.textContent = 'DD/MM/YYYY';
      deadlineDisplay.classList.remove('has-value');
    }
  }

  function initDeadline() {
    if (!deadlineInput) return;
    syncDeadlineDisplay();
    deadlineInput.addEventListener('input', syncDeadlineDisplay);
    deadlineInput.addEventListener('change', syncDeadlineDisplay);
  }

  // ---------- Attach Files ----------
  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = (ev) => {
        resolve({
          id: 'file_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          name: file.name || 'attachment',
          mimeType: file.type || 'application/octet-stream',
          base64: ev.target.result,
          sizeBytes: file.size || 0
        });
      };
      reader.readAsDataURL(file);
    });
  }

  function renderFilesList() {
    if (fileCountLabel) fileCountLabel.textContent = `(${attachedFiles.length} / ${MAX_FILES})`;
    if (!filesListEl) return;

    if (attachedFiles.length === 0) {
      filesListEl.hidden = true;
      filesListEl.innerHTML = '';
      return;
    }

    filesListEl.hidden = false;
    filesListEl.innerHTML = attachedFiles.map((f, idx) => `
      <div class="mdt-file-chip">
        <div class="mdt-file-info">
          <span class="mdt-file-name">${escapeHtml(f.name)}</span>
          <span class="mdt-file-size">${escapeHtml(formatBytesLabel(f.sizeBytes))}</span>
        </div>
        <button type="button" class="mdt-chip-remove" data-remove-file="${idx}" aria-label="Remove file">&times;</button>
      </div>
    `).join('');

    filesListEl.querySelectorAll('[data-remove-file]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-remove-file'));
        if (!isNaN(idx)) {
          attachedFiles.splice(idx, 1);
          renderFilesList();
        }
      });
    });
  }

  async function handleFileSelection(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    for (const file of files) {
      if (attachedFiles.length >= MAX_FILES) {
        showToast(`Maximum ${MAX_FILES} files allowed`);
        break;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        showToast(`${file.name} exceeds 4 MB limit`);
        continue;
      }
      try {
        const encoded = await readFileAsDataUrl(file);
        attachedFiles.push(encoded);
      } catch (e) {
        showToast(`Could not attach ${file.name}`);
      }
    }
    renderFilesList();
  }

  // ---------- Choose Photos (Compressed JPEG + Lightbox) ----------
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read photo'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const maxDim = 960;
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;

          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.62);
          const approxBytes = Math.round((dataUrl.length * 3) / 4);
          resolve({
            id: 'photo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            name: (file.name || 'maintenance_photo.jpg').replace(/\.[^.]+$/, '') + '.jpg',
            mimeType: 'image/jpeg',
            base64: dataUrl,
            sizeKb: Math.max(1, Math.round(approxBytes / 1024))
          });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function openLightbox(src, caption) {
    if (!lightboxEl || !lightboxImg) return;
    lightboxImg.src = src;
    if (lightboxCaption) lightboxCaption.textContent = caption || '';
    lightboxEl.hidden = false;
  }

  function closeLightbox() {
    if (!lightboxEl) return;
    lightboxEl.hidden = true;
    if (lightboxImg) lightboxImg.src = '';
  }

  function renderPhotosGrid() {
    if (photoCountLabel) photoCountLabel.textContent = `(${chosenPhotos.length} / ${MAX_PHOTOS})`;
    if (!photosGridEl) return;

    if (chosenPhotos.length === 0) {
      photosGridEl.hidden = true;
      photosGridEl.innerHTML = '';
      return;
    }

    photosGridEl.hidden = false;
    photosGridEl.innerHTML = chosenPhotos.map((p, idx) => `
      <div class="mdt-photo-tile">
        <img src="${p.base64}" alt="${escapeHtml(p.name)}" data-preview-photo="${idx}">
        <button type="button" class="mdt-photo-remove" data-remove-photo="${idx}" aria-label="Remove photo">&times;</button>
        <div class="mdt-photo-meta">${escapeHtml(p.sizeKb + ' KB')}</div>
      </div>
    `).join('');

    photosGridEl.querySelectorAll('[data-preview-photo]').forEach(img => {
      img.addEventListener('click', () => {
        const idx = Number(img.getAttribute('data-preview-photo'));
        const item = chosenPhotos[idx];
        if (item) openLightbox(item.base64, `${item.name} (${item.sizeKb} KB)`);
      });
    });

    photosGridEl.querySelectorAll('[data-remove-photo]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.getAttribute('data-remove-photo'));
        if (!isNaN(idx)) {
          chosenPhotos.splice(idx, 1);
          renderPhotosGrid();
        }
      });
    });
  }

  async function handlePhotoSelection(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    for (const file of files) {
      if (chosenPhotos.length >= MAX_PHOTOS) {
        showToast(`Maximum ${MAX_PHOTOS} photos allowed`);
        break;
      }
      try {
        const compressed = await compressImageFile(file);
        chosenPhotos.push(compressed);
      } catch (e) {
        showToast(`Could not process ${file.name || 'photo'}`);
      }
    }
    renderPhotosGrid();
  }

  function initMediaInputs() {
    if (attachFileBtn && fileInput) {
      attachFileBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        await handleFileSelection(fileInput.files);
        fileInput.value = '';
      });
    }

    if (cameraBtn && cameraInput) {
      cameraBtn.addEventListener('click', () => cameraInput.click());
      cameraInput.addEventListener('change', async () => {
        await handlePhotoSelection(cameraInput.files);
        cameraInput.value = '';
      });
    }

    if (galleryBtn && galleryInput) {
      galleryBtn.addEventListener('click', () => galleryInput.click());
      galleryInput.addEventListener('change', async () => {
        await handlePhotoSelection(galleryInput.files);
        galleryInput.value = '';
      });
    }

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightboxEl) {
      lightboxEl.addEventListener('click', (e) => {
        if (e.target === lightboxEl) closeLightbox();
      });
    }
  }

  // ---------- Form Reset & Submit ----------
  function clearTaskInputs(resetSession) {
    if (obsInput) {
      obsInput.value = '';
      obsInput.classList.remove('is-missing-field');
    }
    setPriorityValue('');
    if (deadlineInput) {
      deadlineInput.value = '';
      syncDeadlineDisplay();
    }
    if (respNameInput) respNameInput.value = '';
    if (respContactInput) respContactInput.value = '';
    if (respEmailInput) respEmailInput.value = '';
    attachedFiles = [];
    chosenPhotos = [];
    renderFilesList();
    renderPhotosGrid();

    if (resetSession) {
      saveActiveSessionLocal(null);
      setVisitedAtValue('', false);
      applyActiveSessionUI();
    }

    selectedToEmails.length = 0;
    selectedCcEmails.length = 0;
    if (mailSubjectInput) mailSubjectInput.value = '';
    if (mailBodyInput) mailBodyInput.value = '';
    renderAllMailRecipientUIs();
  }

  // ---------- Compose Mail Modal & To/CC Multi-Select ----------
  function getAvailableEmailOptions() {
    const seen = new Set();
    const out = [];
    const add = (raw) => {
      const clean = String(raw || '').trim();
      if (!clean || clean.indexOf('@') < 1) return;
      const k = clean.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(clean);
      }
    };
    emailsList.forEach(add);
    if (respEmailInput && respEmailInput.value) add(respEmailInput.value);
    selectedToEmails.forEach(add);
    selectedCcEmails.forEach(add);
    return out;
  }

  function renderEmailMultiUI(kind) {
    const isTo = kind === 'to';
    const selected = isTo ? selectedToEmails : selectedCcEmails;
    const chipsEl = isTo ? toChipsEl : ccChipsEl;
    const triggerText = isTo ? toText : ccText;
    const countEl = isTo ? toCountEl : ccCountEl;
    const searchEl = isTo ? toSearch : ccSearch;
    const listEl = isTo ? toList : ccList;

    if (countEl) countEl.textContent = `${selected.length} selected`;
    if (triggerText) {
      triggerText.textContent = selected.length > 0
        ? `${selected.length} recipient${selected.length > 1 ? 's' : ''} selected`
        : (isTo ? 'Select To recipients...' : 'Select CC recipients...');
    }

    if (chipsEl) {
      if (selected.length === 0) {
        chipsEl.hidden = true;
        chipsEl.innerHTML = '';
      } else {
        chipsEl.hidden = false;
        chipsEl.innerHTML = selected.map((email, idx) => `
          <span class="mdt-email-chip">
            <span>${escapeHtml(email)}</span>
            <button type="button" data-remove-email="${kind}:${idx}" aria-label="Remove email">&times;</button>
          </span>
        `).join('');
        chipsEl.querySelectorAll('[data-remove-email]').forEach(btn => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-remove-email').split(':')[1]);
            if (!isNaN(idx)) {
              selected.splice(idx, 1);
              renderEmailMultiUI(kind);
            }
          });
        });
      }
    }

    if (listEl) {
      const q = normText(searchEl ? searchEl.value : '');
      const opts = getAvailableEmailOptions().filter(e => !q || normText(e).includes(q));
      if (opts.length === 0) {
        listEl.innerHTML = '<li class="dropdown-item disabled">No emails found</li>';
        return;
      }
      const selectedLower = new Set(selected.map(s => s.toLowerCase()));
      listEl.innerHTML = opts.map(email => {
        const isSel = selectedLower.has(email.toLowerCase());
        return `
          <li class="dropdown-item multi-item${isSel ? ' selected' : ''}" data-email="${escapeHtml(email)}">
            <span class="item-name">${escapeHtml(email)}</span>
            <span class="item-checkbox"></span>
          </li>
        `;
      }).join('');
    }
  }

  function renderAllMailRecipientUIs() {
    renderEmailMultiUI('to');
    renderEmailMultiUI('cc');
  }

  function showToValidationError() {
    if (toGroupEl) toGroupEl.classList.add('has-error');
    if (toTrigger) {
      toTrigger.classList.remove('is-error');
      void toTrigger.offsetWidth; // restart shake animation on repeat clicks
      toTrigger.classList.add('is-error');
      toTrigger.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (toErrorMsg) toErrorMsg.hidden = false;
    showToast('Please select at least one recipient in To!');
  }

  function clearToValidationError() {
    if (toGroupEl) toGroupEl.classList.remove('has-error');
    if (toTrigger) {
      toTrigger.classList.remove('is-error');
      toTrigger.classList.remove('is-missing-field');
    }
    if (toErrorMsg) toErrorMsg.hidden = true;
  }

  function toggleEmailSelection(kind, email) {
    const clean = String(email || '').trim();
    if (!clean) return;
    const arr = kind === 'to' ? selectedToEmails : selectedCcEmails;
    const idx = arr.findIndex(e => e.toLowerCase() === clean.toLowerCase());
    if (idx >= 0) {
      arr.splice(idx, 1);
    } else {
      arr.push(clean);
    }
    if (kind === 'to' && selectedToEmails.length > 0) {
      clearToValidationError();
    }
    renderEmailMultiUI(kind);
  }

  function initEmailMultiDropdown(kind) {
    const isTo = kind === 'to';
    const dropdown = isTo ? toDropdown : ccDropdown;
    const otherDropdown = isTo ? ccDropdown : toDropdown;
    const trigger = isTo ? toTrigger : ccTrigger;
    const searchEl = isTo ? toSearch : ccSearch;
    const listEl = isTo ? toList : ccList;
    const clearBtn = isTo ? toClearBtn : ccClearBtn;
    const doneBtn = isTo ? toDoneBtn : ccDoneBtn;

    if (!dropdown || !trigger) return;

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (otherDropdown) otherDropdown.classList.remove('open');
      const isOpen = dropdown.classList.toggle('open');
      if (isOpen) {
        if (searchEl) searchEl.value = '';
        renderEmailMultiUI(kind);
        if (searchEl) setTimeout(() => searchEl.focus(), 60);
      }
    });

    if (searchEl) {
      searchEl.addEventListener('input', () => renderEmailMultiUI(kind));
      searchEl.addEventListener('click', (e) => e.stopPropagation());
    }

    if (listEl) {
      listEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const li = e.target.closest('.dropdown-item[data-email]');
        if (!li || li.classList.contains('disabled')) return;
        toggleEmailSelection(kind, li.getAttribute('data-email'));
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isTo) selectedToEmails.length = 0;
        else selectedCcEmails.length = 0;
        renderEmailMultiUI(kind);
      });
    }

    if (doneBtn) {
      doneBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.remove('open');
      });
    }
  }

  function buildMailDraftText() {
    const now = new Date();
    const dateTimeTag = `${formatDateDDMMYYYY(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    const visitedVal = activeSession ? activeSession.visitedAt : selectedVisitedAt;
    const priorityTag = selectedPriority ? ` [${selectedPriority}]` : '';
    const greeting = 'Dear All,';

    const subject = `Maintenance Daily Task — ${visitedVal || 'Site Visit'}${priorityTag} | ${dateTimeTag}`;
    const body = [
      greeting,
      '',
      `Please find the Maintenance-Daily Task report for ${visitedVal || 'this location'} below for your review and timely action.`
    ].join('\n');

    return { subject, body };
  }

  function getPriorityColors(priorityRaw) {
    const p = normText(priorityRaw);
    if (p === 'CRITICAL') return { bg: '#fef2f2', color: '#991b1b', border: '#fecaca' };
    if (p === 'HIGH') return { bg: '#fff7ed', color: '#9a3412', border: '#fed7aa' };
    if (p === 'MEDIUM') return { bg: '#fefce8', color: '#854d0e', border: '#fde047' };
    if (p === 'LOW') return { bg: '#f0fdf4', color: '#166534', border: '#bbf7d0' };
    return { bg: '#eafaf1', color: '#0d5c3a', border: '#9fdcb9' };
  }

  function renderLiveMailPreview() {
    if (!liveMailPreview) return;
    const now = new Date();
    const visitedVal = (activeSession ? activeSession.visitedAt : selectedVisitedAt) || '—';
    const signInStr = activeSession ? activeSession.signInDisplay : formatDateTimeDisplay(now);
    const durStr = activeSession ? formatElapsedHHMMSS(activeSession.signInEpochMs, now.getTime()) : '00:00:00';
    const deadlineStr = deadlineInput && deadlineInput.value ? formatIsoToDDMMYYYY(deadlineInput.value) : '—';
    const obsVal = (obsInput && String(obsInput.value || '').trim()) || 'No observation provided.';
    const priorityVal = selectedPriority || '—';
    const pColors = getPriorityColors(priorityVal);
    const rName = respNameInput ? String(respNameInput.value || '').trim() : '';
    const rPhone = respContactInput ? String(respContactInput.value || '').trim() : '';
    const rEmail = respEmailInput ? String(respEmailInput.value || '').trim() : '';
    const hasResp = Boolean(rName || rPhone || rEmail);
    const rawMsg = mailBodyInput ? String(mailBodyInput.value || '').trim() : '';
    const username = getUsername();

    // Separate intro note from any user-typed sign-off
    let topMsg = rawMsg;
    let sigText = '';
    if (topMsg) {
      const m = topMsg.match(/(?:^|\n)\s*((?:best\s+|warm\s+|kind\s+)?regards,?|thanks\s*(?:&|and)\s*regards,?|sincerely,?)[\s\S]*$/i);
      if (m) {
        sigText = m[0].trim();
        topMsg = topMsg.slice(0, m.index).trim();
      }
    }
    if (!sigText) {
      sigText = `Best regards,\n${username}\nMaintenance Team — Trio Group`;
    }

    const msgHtml = topMsg
      ? `<div class="mdt-ep-msg">${topMsg.split(/\r?\n/).map((line, i) => {
          const t = line.trim();
          if (!t) return '<div class="mdt-ep-spacer"></div>';
          if (i === 0 && /^dear\b/i.test(t)) return `<div class="mdt-ep-dear">${escapeHtml(t)}</div>`;
          return `<div>${escapeHtml(line)}</div>`;
        }).join('')}</div>`
      : '';

    const respHtml = hasResp
      ? `<div>
          <div class="mdt-ep-sec-lbl">Responsible Person</div>
          <div class="mdt-ep-resp">
            ${rName ? `<div><strong>Name:</strong> ${escapeHtml(rName)}</div>` : ''}
            ${rPhone ? `<div><strong>Contact No.:</strong> ${escapeHtml(rPhone)}</div>` : ''}
            ${rEmail ? `<div><strong>Email:</strong> ${escapeHtml(rEmail)}</div>` : ''}
          </div>
        </div>`
      : '';

    const sigLines = sigText.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const sigHtml = `<div class="mdt-ep-sig">${sigLines.map((l, i) => {
      if (i === 1) return `<div class="mdt-ep-sig-name">${escapeHtml(l)}</div>`;
      if (i >= 2) return `<div class="mdt-ep-sig-team">${escapeHtml(l)}</div>`;
      return `<div>${escapeHtml(l)}</div>`;
    }).join('')}</div>`;

    liveMailPreview.innerHTML = `
      <div class="mdt-ep-card">
        <div class="mdt-ep-accent"></div>
        <div class="mdt-ep-head">
          <div>
            <div class="mdt-ep-title">Maintenance-Daily Task</div>
            <div class="mdt-ep-sub">Daily Visit &amp; Action Report</div>
          </div>
          <span class="mdt-ep-priority" style="background:${pColors.bg};color:${pColors.color};border-color:${pColors.border};">${escapeHtml(priorityVal)}</span>
        </div>
        <div class="mdt-ep-body">
          ${msgHtml}
          <div class="mdt-ep-strip">
            <div class="mdt-ep-tile">
              <div class="mdt-ep-tile-lbl">Visited At</div>
              <div class="mdt-ep-tile-val">${escapeHtml(visitedVal)}</div>
            </div>
            <div class="mdt-ep-tile">
              <div class="mdt-ep-tile-lbl">Duration</div>
              <div class="mdt-ep-tile-val">${escapeHtml(durStr)}</div>
            </div>
            <div class="mdt-ep-tile mdt-ep-tile--warm">
              <div class="mdt-ep-tile-lbl">Deadline</div>
              <div class="mdt-ep-tile-val">${escapeHtml(deadlineStr)}</div>
            </div>
          </div>
          <div>
            <div class="mdt-ep-sec-lbl">Observation</div>
            <div class="mdt-ep-obs">${escapeHtml(obsVal)}</div>
          </div>
          <div>
            <div class="mdt-ep-sec-lbl">Visit Details</div>
            <div class="mdt-ep-table">
              <div class="mdt-ep-row"><span>Sign In Time</span><span>${escapeHtml(signInStr)}</span></div>
              <div class="mdt-ep-row"><span>Submitted By</span><span>${escapeHtml(username)}</span></div>
            </div>
          </div>
          ${respHtml}
          ${sigHtml}
        </div>
        <div class="mdt-ep-foot">
          <div class="mdt-ep-copy"><span class="mdt-ep-copy-sym">&copy;</span>2026 FMS Workspace - Automation</div>
        </div>
      </div>
    `;
  }

  function openMailComposer() {
    if (!mailOverlay || !mailSheet) return;
    const draft = buildMailDraftText();
    if (mailSubjectInput) mailSubjectInput.value = draft.subject;
    if (mailBodyInput) mailBodyInput.value = draft.body;
    renderLiveMailPreview();

    if (mailAttSummary) {
      if (attachedFiles.length > 0 || chosenPhotos.length > 0) {
        mailAttSummary.hidden = false;
        mailAttSummary.textContent = `Attachments included: ${attachedFiles.length} file(s) • ${chosenPhotos.length} photo(s)`;
      } else {
        mailAttSummary.hidden = true;
      }
    }

    // If Responsible Email was filled and To is empty, pre-select it conveniently
    const respEmailVal = respEmailInput ? String(respEmailInput.value || '').trim() : '';
    if (respEmailVal && respEmailVal.indexOf('@') > 0 && selectedToEmails.length === 0) {
      selectedToEmails.push(respEmailVal);
    }

    clearToValidationError();
    renderAllMailRecipientUIs();
    mailOverlay.hidden = false;
    mailSheet.hidden = false;
  }

  function closeMailComposer() {
    clearToValidationError();
    if (toDropdown) toDropdown.classList.remove('open');
    if (ccDropdown) ccDropdown.classList.remove('open');
    if (mailOverlay) mailOverlay.hidden = true;
    if (mailSheet) mailSheet.hidden = true;
  }

  function buildTaskPayload(actionName) {
    const now = new Date();
    const visitedVal = activeSession ? activeSession.visitedAt : selectedVisitedAt;
    const sessionId = activeSession ? activeSession.sessionId : generateSessionId();
    const signInEpoch = activeSession ? activeSession.signInEpochMs : now.getTime();
    const signInIso = activeSession ? activeSession.signInIso : now.toISOString();
    const signInDisplay = activeSession ? activeSession.signInDisplay : formatDateTimeDisplay(now);
    const duration = activeSession ? formatElapsedHHMMSS(signInEpoch, now.getTime()) : '00:00:00';

    return {
      action: actionName,
      sessionId,
      visitedAt: visitedVal,
      signInIso,
      signInTime: signInDisplay,
      submittedIso: now.toISOString(),
      submittedTime: formatDateTimeDisplay(now),
      duration,
      observation: obsInput ? String(obsInput.value || '').trim() : '',
      priority: selectedPriority,
      responsibleName: respNameInput ? String(respNameInput.value || '').trim() : '',
      responsibleContact: respContactInput ? String(respContactInput.value || '').trim() : '',
      responsibleEmail: respEmailInput ? String(respEmailInput.value || '').trim() : '',
      deadline: deadlineInput ? String(deadlineInput.value || '').trim() : '',
      attachedFiles: attachedFiles.map(f => ({ name: f.name, mimeType: f.mimeType, base64: f.base64 })),
      photos: chosenPhotos.map(p => ({ name: p.name, mimeType: p.mimeType, base64: p.base64 })),
      submittedBy: getUsername(),
      mailTo: selectedToEmails.slice(),
      mailCc: selectedCcEmails.slice(),
      mailSubject: mailSubjectInput ? String(mailSubjectInput.value || '').trim() : '',
      mailBody: mailBodyInput ? String(mailBodyInput.value || '') : ''
    };
  }

  function validateTaskFields() {
    const visitedVal = activeSession ? activeSession.visitedAt : selectedVisitedAt;
    const obsVal = obsInput ? String(obsInput.value || '').trim() : '';
    const emailVal = respEmailInput ? String(respEmailInput.value || '').trim() : '';

    if (!visitedVal) {
      if (visitedTrigger) {
        visitedTrigger.classList.add('is-missing-field');
        visitedTrigger.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      showToast('Please select Visited At');
      return false;
    }

    if (!obsVal) {
      closeMailComposer();
      if (obsInput) {
        obsInput.classList.add('is-missing-field');
        obsInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => obsInput.focus(), 120);
      }
      showToast('Please enter Observation');
      return false;
    }

    if (!selectedPriority) {
      closeMailComposer();
      const grp = document.getElementById('mdtPriorityGroup');
      if (grp) {
        grp.classList.add('is-missing-field');
        grp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      showToast('Please select Priority');
      return false;
    }

    if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      closeMailComposer();
      if (respEmailInput) {
        respEmailInput.classList.add('is-missing-field');
        respEmailInput.focus();
      }
      showToast('Please enter a valid email address');
      return false;
    }

    return true;
  }

  async function handleSendOnlyMail() {
    if (isSubmitting) return;
    if (selectedToEmails.length === 0) {
      showToValidationError();
      return;
    }

    isSubmitting = true;
    const payload = buildTaskPayload('sendMail');

    // Instant optimistic UX (<200ms) + background durable delivery
    try {
      await enqueuePayload(payload);
      closeMailComposer();
      showToast(navigator.onLine ? 'Email sending...' : 'Offline — email queued');
      if (navigator.onLine) {
        flushPendingQueue(false).then(count => {
          if (count > 0) showToast('Email sent successfully!');
        }).catch(() => {});
      }
    } finally {
      isSubmitting = false;
    }
  }

  async function handleSendAndSubmit() {
    if (isSubmitting) return;
    if (selectedToEmails.length === 0) {
      showToValidationError();
      return;
    }
    if (!validateTaskFields()) return;

    isSubmitting = true;
    const payload = buildTaskPayload('submitAndMail');
    submittedSessionIds.add(payload.sessionId);

    // Instant optimistic UX (<200ms) — queue durably, reset UI, upload in background
    try {
      await removeFromQueue('signin', payload.sessionId);
      await enqueuePayload(payload);
      closeMailComposer();
      clearTaskInputs(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
      showToast(navigator.onLine ? 'Submitted! Sending email & saving...' : 'Saved offline — will send & sync');
      if (navigator.onLine) {
        flushPendingQueue(false).then(count => {
          if (count > 0) showToast('Email sent & saved to Database!');
        }).catch(() => {});
      }
    } finally {
      isSubmitting = false;
    }
  }

  function initMailComposer() {
    if (openMailBtn) openMailBtn.addEventListener('click', openMailComposer);
    if (mailCloseBtn) mailCloseBtn.addEventListener('click', closeMailComposer);
    if (mailOverlay) mailOverlay.addEventListener('click', closeMailComposer);
    if (sendOnlyBtn) sendOnlyBtn.addEventListener('click', handleSendOnlyMail);
    if (sendAndSubmitBtn) sendAndSubmitBtn.addEventListener('click', handleSendAndSubmit);
    if (mailBodyInput) mailBodyInput.addEventListener('input', renderLiveMailPreview);

    initEmailMultiDropdown('to');
    initEmailMultiDropdown('cc');

    document.addEventListener('click', (e) => {
      if (toDropdown && !toDropdown.contains(e.target)) toDropdown.classList.remove('open');
      if (ccDropdown && !ccDropdown.contains(e.target)) ccDropdown.classList.remove('open');
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!validateTaskFields()) return;

    isSubmitting = true;
    const payload = buildTaskPayload('submitTask');
    submittedSessionIds.add(payload.sessionId);

    // Instant optimistic submit (<200ms) + durable IndexedDB queue + background sync
    try {
      await removeFromQueue('signin', payload.sessionId);
      await enqueuePayload(payload);
      clearTaskInputs(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
      showToast(navigator.onLine ? 'Submitted! Saving to Database...' : 'Saved offline — will sync when online');
      if (navigator.onLine) {
        flushPendingQueue(false).then(count => {
          if (count > 0) showToast('Daily Task synced to Database!');
        }).catch(() => {});
      }
    } finally {
      isSubmitting = false;
    }
  }

  // ---------- Full Sync (Locations + Active Session Recovery + Queue Flush) ----------
  async function performFullSync(showFeedback = false) {
    if (showFeedback && quickSyncBtn) {
      quickSyncBtn.classList.add('spinning');
      showToast('Syncing with Database...');
    }

    // Hard safety cap so the refresh icon can NEVER spin for long
    const stopSpinner = () => {
      if (quickSyncBtn) quickSyncBtn.classList.remove('spinning');
    };
    const spinnerCap = showFeedback ? setTimeout(stopSpinner, 3000) : null;

    // Kick off any pending queue flush silently in background (never block spinner!)
    flushPendingQueue(false).catch(() => {});

    try {
      // Fast parallel direct reads for dropdown locations & email recipients (~0.4–0.8s)
      const [directLocs, directEmails] = await Promise.all([
        fetchLocationsFromDirectQuery(),
        fetchEmailsFromDirectQuery()
      ]);

      if (directLocs && directLocs.length > 0) {
        locationsList = directLocs;
        saveCachedLocations(directLocs);
        renderVisitedList(visitedSearch ? visitedSearch.value : '');
      }

      if (directEmails && directEmails.length > 0) {
        emailsList = directEmails;
        saveCachedEmails(directEmails);
        renderAllMailRecipientUIs();
      }

      // Stop spinner right after fast reads finish
      if (spinnerCap) clearTimeout(spinnerCap);
      if (showFeedback) {
        setTimeout(stopSpinner, 250);
        showToast('Database synced successfully!');
      }

      // Silently check Web App in background for active Sign In recovery / fallback lists
      fetchStateFromBackend().then(async (backendState) => {
        if (!backendState) return;

        if ((!directLocs || directLocs.length === 0) && Array.isArray(backendState.locations) && backendState.locations.length > 0) {
          locationsList = backendState.locations;
          saveCachedLocations(backendState.locations);
          renderVisitedList(visitedSearch ? visitedSearch.value : '');
        }
        if ((!directEmails || directEmails.length === 0) && Array.isArray(backendState.emails) && backendState.emails.length > 0) {
          emailsList = backendState.emails;
          saveCachedEmails(backendState.emails);
          renderAllMailRecipientUIs();
        }

        // Recover active Sign In session from Database (skip if just submitted locally or queued for submit!)
        if (backendState.activeSession && backendState.activeSession.sessionId) {
          const remote = backendState.activeSession;
          const queuedNow = await getAllQueuedPayloads();
          const isPendingSubmit = submittedSessionIds.has(remote.sessionId) ||
            queuedNow.some(q => q && q.sessionId === remote.sessionId && (q.action === 'submitTask' || q.action === 'submitAndMail'));

          if (!isPendingSubmit) {
            const local = readActiveSessionLocal();
            const remoteEpoch = Number(remote.signInEpochMs) || Date.parse(remote.signInIso || '') || 0;

            if (!local || local.sessionId === remote.sessionId || (!local.synced && remoteEpoch > 0)) {
              if (remoteEpoch > 0) {
                const recovered = {
                  sessionId: remote.sessionId,
                  taskId: remote.taskId || '',
                  visitedAt: remote.visitedAt || '',
                  signInEpochMs: remoteEpoch,
                  signInIso: remote.signInIso || new Date(remoteEpoch).toISOString(),
                  signInDisplay: remote.signInTimeDisplay || formatDateTimeDisplay(new Date(remoteEpoch)),
                  user: remote.submittedBy || getUsername(),
                  synced: true
                };
                saveActiveSessionLocal(recovered);
                applyActiveSessionUI();
                if (!local && showFeedback) {
                  showToast(`Active visit restored (${recovered.visitedAt})`);
                }
              }
            }
          }
        }
      }).catch(() => {});
    } catch (err) {
      if (spinnerCap) clearTimeout(spinnerCap);
      stopSpinner();
      if (showFeedback) {
        showToast('Offline — using saved data');
      }
    }
  }

  // ---------- Init ----------
  function init() {
    initShellUI();

    // 1. Instant 0ms load from local cache / seed
    locationsList = readCachedLocations();
    emailsList = readCachedEmails();
    initDropdown();
    renderVisitedList('');
    initMailComposer();
    renderAllMailRecipientUIs();

    // 2. Start live analog wall clock & restore local active stopwatch immediately if present
    startWallClock();
    activeSession = readActiveSessionLocal();
    applyActiveSessionUI();

    // 3. Init form controls
    initPrioritySelector();
    initDeadline();
    initMediaInputs();
    renderFilesList();
    renderPhotosGrid();

    if (obsInput) {
      obsInput.addEventListener('input', () => obsInput.classList.remove('is-missing-field'));
    }
    if (respEmailInput) {
      respEmailInput.addEventListener('input', () => respEmailInput.classList.remove('is-missing-field'));
    }
    if (signInBtn) {
      signInBtn.addEventListener('click', handleSignInClick);
    }
    if (formEl) {
      formEl.addEventListener('submit', handleSubmit);
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (activeSession) {
          const ok = window.confirm('Clear form fields? Your active Sign In timer will remain saved in Database.');
          if (!ok) return;
          clearTaskInputs(false);
          showToast('Form fields cleared');
          return;
        }
        clearTaskInputs(true);
        showToast('Form reset');
      });
    }
    if (quickSyncBtn) {
      quickSyncBtn.addEventListener('click', () => performFullSync(true));
    }

    // Re-sync when coming back online or resuming app
    window.addEventListener('online', () => {
      flushPendingQueue(true);
      performFullSync(false);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        tickStopwatch();
        if (navigator.onLine) {
          flushPendingQueue(false);
        }
      }
    });

    // 4. Background live sync from Database (loads latest DROPDOWN Col B + recovers open Sign In)
    if (navigator.onLine) {
      performFullSync(false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
