// ==========================================
// FMS WORKSPACE — MY MAINTENANCE REPORT
// (my-maintenance-report.js)
// Simple per-user Maintenance-Daily Task history
// ==========================================

(() => {
  'use strict';

  const MDT_DB_ID = '1_u7xBrG3f1fQOVHSzdvO6YYeK6i5yZ-mAMY5L66wUOw';
  const MDT_TASKS_TAB = 'Daily Task';
  const MDT_DROPDOWN_TAB = 'DROPDOWN';
  const MDT_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbwx4A-od2RmIMbHjGS4RRv0WlEPiAiUDVOois2i3mpamW78cp56O6K_IZvHvv_P7ZZS1w/exec';

  const CACHE_TASKS_KEY = 'fms_mdt_tasks_cache_v1';
  const CACHE_EMAILS_KEY = 'fms_mdt_emails_cache_v1';
  const PENDING_QUEUE_KEY = 'fms_mdt_pending_queue_v1';
  const ACTION_QUEUE_KEY = 'fms_mdt_action_queue_v1';
  const MDT_IDB_NAME = 'FMS_Maintenance_DB';
  const MDT_IDB_STORE = 'queue';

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

  let allTasks = [];
  let visibleTasks = [];
  let emailsList = [];
  let activeShareTask = null;
  let activeActionTask = null;
  let actionClockTimer = null;
  let actionCloseTimer = null;
  let actionSubmitTimer = null;
  let isActionClosing = false;
  let isFlushingActionQueue = false;
  let selectedToEmails = [];
  let selectedCcEmails = [];
  let activeUnitFilter = 'ALL';
  let activeFilter = 'ALL';
  let activeActionFilter = 'ALL';
  let dateFromFilter = '';
  let dateToFilter = '';
  let searchQuery = '';

  const searchInput = document.getElementById('mmrSearchInput');
  const unitDropdown = document.getElementById('mmrUnitDropdown');
  const unitTrigger = document.getElementById('mmrUnitTrigger');
  const unitDotEl = document.getElementById('mmrUnitDot');
  const unitTextEl = document.getElementById('mmrUnitText');
  const unitMenuEl = document.getElementById('mmrUnitMenu');
  const priorityDropdown = document.getElementById('mmrPriorityDropdown');
  const priorityTrigger = document.getElementById('mmrPriorityTrigger');
  const priorityDotEl = document.getElementById('mmrPriorityDot');
  const priorityTextEl = document.getElementById('mmrPriorityText');
  const priorityMenuEl = document.getElementById('mmrPriorityMenu');
  const actionDropdown = document.getElementById('mmrActionDropdown');
  const actionTrigger = document.getElementById('mmrActionTrigger');
  const actionDotEl = document.getElementById('mmrActionDot');
  const actionTextEl = document.getElementById('mmrActionText');
  const actionMenuEl = document.getElementById('mmrActionMenu');
  const dateFromInput = document.getElementById('mmrDateFrom');
  const dateToInput = document.getElementById('mmrDateTo');
  const filterCountEl = document.getElementById('mmrFilterCount');
  const filterResetBtn = document.getElementById('mmrFilterResetBtn');
  const listEl = document.getElementById('mmrList');
  const syncBtn = document.getElementById('mdtRepSyncBtn');

  // Mail modal refs
  const mailOverlay = document.getElementById('mmrMailOverlay');
  const mailSheet = document.getElementById('mmrMailSheet');
  const mailCloseBtn = document.getElementById('mmrMailCloseBtn');
  const mailSubjectInput = document.getElementById('mmrMailSubject');
  const mailBodyInput = document.getElementById('mmrMailBody');
  const liveMailPreview = document.getElementById('mmrLiveMailPreview');
  const sendMailBtn = document.getElementById('mmrSendMailBtn');

  const toGroupEl = document.getElementById('mmrToGroup');
  const toErrorMsg = document.getElementById('mmrToErrorMsg');
  const toChipsEl = document.getElementById('mmrToChips');
  const toDropdown = document.getElementById('mmrToDropdown');
  const toTrigger = document.getElementById('mmrToTrigger');
  const toText = document.getElementById('mmrToText');
  const toSearch = document.getElementById('mmrToSearch');
  const toList = document.getElementById('mmrToList');
  const toCountEl = document.getElementById('mmrToCount');
  const toClearBtn = document.getElementById('mmrToClearBtn');
  const toDoneBtn = document.getElementById('mmrToDoneBtn');

  const ccChipsEl = document.getElementById('mmrCcChips');
  const ccDropdown = document.getElementById('mmrCcDropdown');
  const ccTrigger = document.getElementById('mmrCcTrigger');
  const ccText = document.getElementById('mmrCcText');
  const ccSearch = document.getElementById('mmrCcSearch');
  const ccList = document.getElementById('mmrCcList');
  const ccCountEl = document.getElementById('mmrCcCount');
  const ccClearBtn = document.getElementById('mmrCcClearBtn');
  const ccDoneBtn = document.getElementById('mmrCcDoneBtn');

  // WhatsApp modal refs
  const waOverlay = document.getElementById('mmrWaOverlay');
  const waSheet = document.getElementById('mmrWaSheet');
  const waCloseBtn = document.getElementById('mmrWaCloseBtn');
  const waPhoneInput = document.getElementById('mmrWaPhone');
  const waMessageInput = document.getElementById('mmrWaMessage');
  const waCopyBtn = document.getElementById('mmrWaCopyBtn');
  const waSendBtn = document.getElementById('mmrWaSendBtn');

  // Action modal refs
  const actionOverlay = document.getElementById('mmrActionOverlay');
  const actionSheet = document.getElementById('mmrActionSheet');
  const actionCloseBtn = document.getElementById('mmrActionCloseBtn');
  const actionForm = document.getElementById('mmrActionForm');
  const actionTitleEl = document.getElementById('mmrActionTitle');
  const actionSubEl = document.getElementById('mmrActionSub');
  const actionLocEl = document.getElementById('mmrActionLoc');
  const actionTaskIdEl = document.getElementById('mmrActionTaskId');
  const actionPriorityEl = document.getElementById('mmrActionPriority');
  const actionStatusBadgeEl = document.getElementById('mmrActionStatusBadge');
  const actionObservationEl = document.getElementById('mmrActionObservation');
  const actionRespDetailsEl = document.getElementById('mmrActionRespDetails');
  const actionTakenInput = document.getElementById('mmrActionTakenInput');
  const actionTakenErr = document.getElementById('mmrActionTakenErr');
  const actionByInput = document.getElementById('mmrActionByInput');
  const actionByErr = document.getElementById('mmrActionByErr');
  const actionQuickChipsEl = document.getElementById('mmrActionQuickChips');
  const actionTsLblEl = document.getElementById('mmrActionTsLbl');
  const actionTsValEl = document.getElementById('mmrActionTsVal');
  const actionSubmitBtn = document.getElementById('mmrActionSubmitBtn');

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window._mmrToastTimer);
    window._mmrToastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function norm(val) {
    return String(val || '').trim().toUpperCase().replace(/\s+/g, ' ');
  }

  function getUsername() {
    return (localStorage.getItem('nimbus_username') || 'Inspector').trim();
  }

  function getLocalTodayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function extractIsoDate(rawStr) {
    if (!rawStr) return '';
    const s = String(rawStr).trim();
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const gviz = s.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})/);
    if (gviz) return `${gviz[1]}-${String(Number(gviz[2]) + 1).padStart(2, '0')}-${String(Number(gviz[3])).padStart(2, '0')}`;
    return '';
  }

  function initShellUI() {
    const username = getUsername();
    const parts = username.split(/\s+/).filter(Boolean);
    const initials = parts.length > 1
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : username.slice(0, 2).toUpperCase();

    ['userAvatarText', 'profileAvatarText', 'heroAvatar'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = initials;
    });
    ['profileUserName', 'heroUserName'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = username;
    });

    const avatarBtn = document.getElementById('avatarBtn');
    const profileSheet = document.getElementById('profileSheet');
    const profileOverlay = document.getElementById('profileOverlay');
    const profileCloseBtn = document.getElementById('profileCloseBtn');
    const profileLogoutBtn = document.getElementById('profileLogoutBtn');

    function closeProfile() {
      if (profileSheet) profileSheet.classList.remove('open');
      if (profileOverlay) profileOverlay.classList.remove('open');
    }

    if (avatarBtn) {
      avatarBtn.addEventListener('click', () => {
        if (profileSheet) profileSheet.classList.add('open');
        if (profileOverlay) profileOverlay.classList.add('open');
      });
    }
    if (profileCloseBtn) profileCloseBtn.addEventListener('click', closeProfile);
    if (profileOverlay) profileOverlay.addEventListener('click', closeProfile);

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

  function readCachedTasks() {
    try {
      const raw = localStorage.getItem(CACHE_TASKS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveCachedTasks(arr) {
    try {
      localStorage.setItem(CACHE_TASKS_KEY, JSON.stringify(arr));
    } catch (e) {}
  }

  function openMdtIdb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      try {
        const req = indexedDB.open(MDT_IDB_NAME, 1);
        req.onsuccess = (ev) => resolve(ev.target.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function readQueuedTasks() {
    const db = await openMdtIdb();
    const fromIdb = db ? await new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(MDT_IDB_STORE)) {
          db.close();
          return resolve([]);
        }
        const tx = db.transaction([MDT_IDB_STORE], 'readonly');
        const req = tx.objectStore(MDT_IDB_STORE).getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          db.close();
          resolve(rows);
        };
        req.onerror = () => { db.close(); resolve([]); };
      } catch (e) {
        try { db.close(); } catch (_) {}
        resolve([]);
      }
    }) : [];

    let fromLs = [];
    try {
      const raw = localStorage.getItem(PENDING_QUEUE_KEY);
      fromLs = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(fromLs)) fromLs = [];
    } catch (e) {}

    const combined = fromIdb.concat(fromLs).filter(item => item && item.action !== 'sendMail');
    return combined.map(item => ({
      taskId: item.taskId || 'Syncing',
      sessionId: String(item.sessionId || '').trim(),
      visitedAt: String(item.visitedAt || '').trim(),
      signInTime: String(item.signInTime || '').trim(),
      submittedTime: String(item.submittedTime || '').trim(),
      duration: String(item.duration || '').trim(),
      observation: String(item.observation || '').trim(),
      priority: String(item.priority || '').trim(),
      responsibleName: String(item.responsibleName || '').trim(),
      responsibleContact: String(item.responsibleContact || '').trim(),
      responsibleEmail: String(item.responsibleEmail || '').trim(),
      deadline: String(item.deadline || '').trim(),
      attachedFiles: '',
      photos: '',
      submittedBy: String(item.submittedBy || '').trim(),
      status: item.action === 'signin' ? 'Signed In' : 'Completed',
      actionTaken: String(item.actionTaken || '').trim(),
      actionBy: String(item.actionBy || '').trim(),
      actionTimestamp: String(item.actionTimestamp || '').trim(),
      isPending: true
    }));
  }

  function formatDateTimeNow(dateObj = new Date()) {
    const d = dateObj;
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  }

  function getTaskMatchKey(task) {
    if (!task) return '';
    const sid = norm(task.sessionId);
    if (sid) return `SID:${sid}`;
    const tid = norm(task.taskId);
    if (tid && tid !== '—' && tid !== 'SYNCING') return `TID:${tid}`;
    return norm(`${task.visitedAt}|${task.signInTime}`);
  }

  function readActionQueue() {
    try {
      const raw = localStorage.getItem(ACTION_QUEUE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveActionQueue(arr) {
    try {
      localStorage.setItem(ACTION_QUEUE_KEY, JSON.stringify(arr || []));
    } catch (e) {}
  }

  function upsertActionQueueEntry(entry) {
    const queue = readActionQueue();
    const key = getTaskMatchKey(entry);
    const filtered = queue.filter(item => getTaskMatchKey(item) !== key);
    filtered.push(entry);
    saveActionQueue(filtered);
  }

  function reconcileActionQueueWithRemote(remoteRows) {
    const queue = readActionQueue();
    if (queue.length === 0 || !Array.isArray(remoteRows) || remoteRows.length === 0) return queue;

    const remoteMap = new Map();
    remoteRows.forEach(r => {
      if (!r) return;
      if (norm(r.sessionId)) remoteMap.set(`SID:${norm(r.sessionId)}`, r);
      if (norm(r.taskId) && norm(r.taskId) !== '—') remoteMap.set(`TID:${norm(r.taskId)}`, r);
    });

    const remaining = queue.filter(entry => {
      const remote = (norm(entry.sessionId) && remoteMap.get(`SID:${norm(entry.sessionId)}`))
        || (norm(entry.taskId) && remoteMap.get(`TID:${norm(entry.taskId)}`));
      if (!remote) return true;
      const matched = norm(remote.actionTaken) === norm(entry.actionTaken)
        && norm(remote.actionBy) === norm(entry.actionBy);
      return !matched;
    });

    if (remaining.length !== queue.length) {
      saveActionQueue(remaining);
    }
    return remaining;
  }

  function cellVal(cell) {
    if (!cell) return '';
    if (cell.f !== undefined && cell.f !== null) return String(cell.f).trim();
    if (cell.v !== undefined && cell.v !== null) return String(cell.v).trim();
    return '';
  }

  async function fetchTasksFromDirectQuery() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 9000) : null;
    try {
      const url = `https://docs.google.com/spreadsheets/d/${MDT_DB_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(MDT_TASKS_TAB)}&_t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined });
      if (!res.ok) return null;
      const txt = await res.text();
      const start = txt.indexOf('{');
      const end = txt.lastIndexOf('}') + 1;
      if (start < 0 || end <= start) return null;
      const json = JSON.parse(txt.substring(start, end));
      const rows = (json.table && json.table.rows) || [];
      const out = [];

      rows.forEach(r => {
        const c = (r && r.c) || [];
        const taskId = cellVal(c[0]);
        const sessionId = cellVal(c[1]);
        const visitedAt = cellVal(c[2]);
        if (!taskId && !sessionId && !visitedAt) return;
        if (norm(taskId) === 'TASK ID') return;

        out.push({
          taskId: taskId || '—',
          sessionId,
          visitedAt,
          signInTime: cellVal(c[3]),
          submittedTime: cellVal(c[4]),
          duration: cellVal(c[5]),
          observation: cellVal(c[6]),
          priority: cellVal(c[7]),
          responsibleName: cellVal(c[8]),
          responsibleContact: cellVal(c[9]),
          responsibleEmail: cellVal(c[10]),
          deadline: cellVal(c[11]),
          attachedFiles: cellVal(c[12]),
          photos: cellVal(c[13]),
          submittedBy: cellVal(c[14]),
          status: cellVal(c[15]) || 'Completed',
          actionTaken: cellVal(c[16]),
          actionBy: cellVal(c[17]),
          actionTimestamp: cellVal(c[18]),
          isPending: false
        });
      });
      return out;
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchTasksFromWebApp() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      const sep = MDT_WEB_APP_URL.includes('?') ? '&' : '?';
      const url = `${MDT_WEB_APP_URL}${sep}action=tasks&user=${encodeURIComponent(getUsername())}&_t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined });
      if (!res.ok) return null;
      const json = await res.json();
      return (json && json.success && Array.isArray(json.tasks)) ? json.tasks : null;
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function mergeAndFilterUserTasks(remoteRows, queuedRows, actionQueueOverride) {
    const currentUser = norm(getUsername());
    const map = new Map();

    // Remote rows first (newest overwrite older by sessionId)
    (remoteRows || []).forEach(r => {
      if (!r) return;
      const key = norm(r.sessionId || r.taskId || `${r.visitedAt}|${r.signInTime}`);
      if (!key) return;
      map.set(key, Object.assign({}, r, {
        actionTaken: String(r.actionTaken || '').trim(),
        actionBy: String(r.actionBy || '').trim(),
        actionTimestamp: String(r.actionTimestamp || '').trim(),
        actionPending: false
      }));
    });

    // Pending queued rows override local status if not yet synced
    (queuedRows || []).forEach(q => {
      if (!q) return;
      const key = norm(q.sessionId || `${q.visitedAt}|${q.signInTime}`);
      if (!key) return;
      const existing = map.get(key);
      if (!existing || (norm(existing.status) === 'SIGNED IN' && norm(q.status) === 'COMPLETED')) {
        map.set(key, Object.assign({}, q, {
          actionTaken: String((existing && existing.actionTaken) || q.actionTaken || '').trim(),
          actionBy: String((existing && existing.actionBy) || q.actionBy || '').trim(),
          actionTimestamp: String((existing && existing.actionTimestamp) || q.actionTimestamp || '').trim(),
          actionPending: false
        }));
      }
    });

    // Overlay locally submitted actions until confirmed in Database
    const pendingActions = Array.isArray(actionQueueOverride) ? actionQueueOverride : readActionQueue();
    pendingActions.forEach(act => {
      if (!act) return;
      const aSid = norm(act.sessionId);
      const aTid = norm(act.taskId);
      for (const [k, row] of map.entries()) {
        const matchSid = aSid && norm(row.sessionId) === aSid;
        const matchTid = aTid && aTid !== '—' && aTid !== 'SYNCING' && norm(row.taskId) === aTid;
        if (matchSid || matchTid) {
          map.set(k, Object.assign({}, row, {
            actionTaken: String(act.actionTaken || '').trim(),
            actionBy: String(act.actionBy || '').trim(),
            actionTimestamp: String(act.actionTimestamp || '').trim(),
            actionPending: !act.postedOk
          }));
          break;
        }
      }
    });

    const userRows = Array.from(map.values()).filter(r => {
      return norm(r.submittedBy) === currentUser;
    });

    // Newest first (by Sign In Time / Submitted Time descending)
    return userRows.reverse();
  }

  function formatDeadline(raw) {
    if (!raw) return '—';
    const dmy = String(raw).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dmy) return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
    const iso = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    return raw;
  }

  function extractUrls(raw) {
    if (!raw) return [];
    return String(raw).split(/[\n,\s]+/).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s));
  }

  function extractDriveFileId(url) {
    if (!url) return '';
    const s = String(url).trim();
    const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    if (m1) return m1[1];
    const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if (m2) return m2[1];
    const m3 = s.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
    if (m3) return m3[1];
    return '';
  }

  function getPhotoCandidates(url) {
    const clean = String(url || '').trim();
    const id = extractDriveFileId(clean);
    if (id) {
      return [
        `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w400`,
        `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w400`,
        `https://drive.google.com/uc?export=view&id=${encodeURIComponent(id)}`
      ];
    }
    return [clean];
  }

  function getPhotoFullCandidates(url) {
    const clean = String(url || '').trim();
    const id = extractDriveFileId(clean);
    if (id) {
      return [
        `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w1600`,
        `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1600`,
        clean
      ];
    }
    return [clean];
  }

  function priorityClass(p) {
    const k = norm(p);
    if (k === 'CRITICAL') return 'mmr-pill--critical';
    if (k === 'HIGH') return 'mmr-pill--high';
    if (k === 'MEDIUM') return 'mmr-pill--medium';
    if (k === 'LOW') return 'mmr-pill--low';
    return '';
  }

  function statusClass(s, isPending) {
    if (isPending) return 'mmr-pill--pending';
    return norm(s) === 'SIGNED IN' ? 'mmr-pill--signedin' : 'mmr-pill--completed';
  }

  function updateKpis(rows) {
    const todayIso = getLocalTodayIso();
    let todayCount = 0;

    rows.forEach(r => {
      const iso = extractIsoDate(r.submittedTime) || extractIsoDate(r.signInTime);
      if (iso === todayIso) todayCount++;
    });

    // Sync local counts back for instant home card display
    try {
      localStorage.setItem('fms_mdt_user_counts_v1', JSON.stringify({
        user: norm(getUsername()),
        total: rows.length,
        today: todayCount,
        todayDate: todayIso
      }));
    } catch (e) {}
  }

  function populateUnitDropdownOptions(rows) {
    if (!unitMenuEl) return;
    const seen = new Set();
    const units = [];
    (rows || []).forEach(r => {
      const u = String((r && r.visitedAt) || '').trim();
      if (!u || u === '—') return;
      const k = norm(u);
      if (!seen.has(k)) {
        seen.add(k);
        units.push(u);
      }
    });
    units.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    if (activeUnitFilter !== 'ALL' && !seen.has(norm(activeUnitFilter))) {
      activeUnitFilter = 'ALL';
    }

    const checkSvg = '<svg class="mmr-dd-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    const optionsHtml = [
      `<li class="mmr-dd-item${activeUnitFilter === 'ALL' ? ' selected' : ''}" role="option" aria-selected="${activeUnitFilter === 'ALL' ? 'true' : 'false'}" data-value="ALL" data-dot="mmr-dd-dot--all" data-label="All Units">
        <span class="mmr-dd-item-left"><span class="mmr-dd-dot mmr-dd-dot--all"></span><span>All Units</span></span>
        ${checkSvg}
      </li>`
    ].concat(units.map(u => {
      const isSel = activeUnitFilter !== 'ALL' && norm(activeUnitFilter) === norm(u);
      return `<li class="mmr-dd-item${isSel ? ' selected' : ''}" role="option" aria-selected="${isSel ? 'true' : 'false'}" data-value="${escapeHtml(u)}" data-dot="mmr-dd-dot--unit" data-label="${escapeHtml(u)}">
        <span class="mmr-dd-item-left"><span class="mmr-dd-dot mmr-dd-dot--unit"></span><span>${escapeHtml(u)}</span></span>
        ${checkSvg}
      </li>`;
    }));

    unitMenuEl.innerHTML = optionsHtml.join('');
    setCustomFilterDropdownValue(unitMenuEl, unitTextEl, unitDotEl, activeUnitFilter);
  }

  function hasAnyActiveFilter() {
    return Boolean(
      norm(searchQuery) ||
      activeUnitFilter !== 'ALL' ||
      activeFilter !== 'ALL' ||
      activeActionFilter !== 'ALL' ||
      dateFromFilter ||
      dateToFilter
    );
  }

  function updateFilterControlsUI(shownCount, totalCount) {
    if (unitTrigger) {
      unitTrigger.classList.toggle('is-filtered', activeUnitFilter !== 'ALL');
    }
    if (priorityTrigger) {
      priorityTrigger.classList.toggle('is-filtered', activeFilter !== 'ALL');
    }
    if (actionTrigger) {
      actionTrigger.classList.toggle('is-filtered', activeActionFilter !== 'ALL');
    }
    const isFiltering = hasAnyActiveFilter();
    if (filterResetBtn) {
      filterResetBtn.hidden = !isFiltering;
    }
    if (filterCountEl) {
      if (isFiltering) {
        filterCountEl.hidden = false;
        filterCountEl.textContent = `${shownCount} / ${totalCount}`;
      } else {
        filterCountEl.hidden = true;
      }
    }
  }

  function renderList() {
    updateKpis(allTasks);
    populateUnitDropdownOptions(allTasks);
    if (!listEl) return;

    const q = norm(searchQuery);
    let minDate = dateFromFilter || '';
    let maxDate = dateToFilter || '';
    if (minDate && maxDate && minDate > maxDate) {
      const tmp = minDate;
      minDate = maxDate;
      maxDate = tmp;
    }

    const filtered = allTasks.filter(r => {
      if (activeUnitFilter !== 'ALL' && norm(r.visitedAt) !== norm(activeUnitFilter)) return false;
      if (activeFilter !== 'ALL' && norm(r.priority) !== norm(activeFilter)) return false;

      const done = taskHasAction(r);
      if (activeActionFilter === 'DONE' && !done) return false;
      if (activeActionFilter === 'PENDING' && done) return false;

      if (minDate || maxDate) {
        const recIso = extractIsoDate(r.submittedTime) || extractIsoDate(r.signInTime);
        if (!recIso) return false;
        if (minDate && recIso < minDate) return false;
        if (maxDate && recIso > maxDate) return false;
      }

      if (!q) return true;
      const hay = norm(`${r.taskId} ${r.visitedAt} ${r.observation} ${r.priority} ${r.responsibleName} ${r.status} ${r.actionTaken || ''} ${r.actionBy || ''}`);
      return hay.includes(q);
    });

    updateFilterControlsUI(filtered.length, allTasks.length);

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="mmr-empty">
          <strong>No records found</strong>
          <p>${allTasks.length === 0 ? 'Your Maintenance-Daily Task entries will appear here.' : 'Try changing date range, dropdown filters, or search.'}</p>
        </div>
      `;
      return;
    }

    visibleTasks = filtered;

    listEl.innerHTML = filtered.map((r, visIdx) => {
      const fileUrls = extractUrls(r.attachedFiles);
      const photoUrls = extractUrls(r.photos);
      const hasResp = Boolean(r.responsibleName || r.responsibleContact || r.responsibleEmail);

      const respHtml = hasResp
        ? `<div class="mmr-resp">
            <strong>Responsible:</strong> ${escapeHtml([r.responsibleName, r.responsibleContact, r.responsibleEmail].filter(Boolean).join(' • '))}
          </div>`
        : '';

      const fileLinksHtml = fileUrls.length > 0
        ? `<div class="mmr-links">
            ${fileUrls.map((u, i) => `<a class="mmr-link-pill" href="${escapeHtml(u)}" target="_blank" rel="noopener">File ${i + 1}</a>`).join('')}
          </div>`
        : '';

      const photosHtml = photoUrls.length > 0
        ? `<div class="mmr-photos-grid" data-photo-urls="${escapeHtml(JSON.stringify(photoUrls))}" data-photo-title="${escapeHtml((r.visitedAt || 'Maintenance') + ' — ' + (r.taskId || 'Photo'))}">
            ${photoUrls.map((u, i) => {
              const cands = getPhotoCandidates(u);
              return `<button type="button" class="mmr-photo-thumb" data-photo-idx="${i}" aria-label="View Photo ${i + 1}">
                <img src="${escapeHtml(cands[0])}" data-fallbacks="${escapeHtml(JSON.stringify(cands.slice(1)))}" data-orig="${escapeHtml(u)}" alt="Photo ${i + 1}" loading="lazy" referrerpolicy="no-referrer">
              </button>`;
            }).join('')}
          </div>`
        : '';

      const hasAction = Boolean(r.actionTaken || r.actionBy);
      const actionSummaryHtml = hasAction
        ? `<div class="mmr-action-summary">
            <div class="mmr-action-summary-head">
              <span class="mmr-action-summary-title">${r.actionPending ? 'Action (Syncing)' : 'Action Taken'}</span>
              ${r.actionTimestamp ? `<span class="mmr-action-summary-ts">${escapeHtml(r.actionTimestamp)}</span>` : ''}
            </div>
            ${r.actionTaken ? `<div class="mmr-action-summary-text">${escapeHtml(r.actionTaken)}</div>` : ''}
            ${r.actionBy ? `<div class="mmr-action-summary-by">By: <strong>${escapeHtml(r.actionBy)}</strong></div>` : ''}
          </div>`
        : '';

      const actionsHtml = `
        <div class="mmr-card-actions">
          <button type="button" class="mmr-share-icon-btn mmr-share-icon-btn--wa" data-wa-idx="${visIdx}" title="Share on WhatsApp" aria-label="Share on WhatsApp">
            <img src="whatsapp-icon.png?v=1" alt="WhatsApp" width="28" height="28">
          </button>
          <button type="button" class="mmr-share-icon-btn mmr-share-icon-btn--mail" data-mail-idx="${visIdx}" title="Send via Mail" aria-label="Send via Mail">
            <img src="gmail-icon.png?v=1" alt="Mail" width="25" height="25">
          </button>
          <button type="button" class="mmr-share-icon-btn mmr-share-icon-btn--action${hasAction ? ' is-done' : ''}" data-action-idx="${visIdx}" title="${hasAction ? 'View / Update Action' : 'Take Action'}" aria-label="${hasAction ? 'View or Update Action' : 'Take Action'}">
            <img src="action-icon.png?v=1" alt="Action" width="27" height="27">
          </button>
        </div>
      `;

      return `
        <article class="mmr-card${hasAction ? ' is-action-done' : ''}">
          <div class="mmr-card-top">
            <div class="mmr-card-left">
              <span class="mmr-loc-badge">${escapeHtml(r.visitedAt || '—')}</span>
              <span class="mmr-id-tag">${escapeHtml(r.taskId || '—')}</span>
            </div>
            <div class="mmr-badges">
              ${r.priority ? `<span class="mmr-pill ${priorityClass(r.priority)}">${escapeHtml(r.priority)}</span>` : ''}
              ${(r.isPending || norm(r.status) === 'SIGNED IN') ? `<span class="mmr-pill ${statusClass(r.status, r.isPending)}">${escapeHtml(r.isPending ? 'Syncing' : r.status)}</span>` : ''}
              ${hasAction ? `<span class="mmr-pill ${r.actionPending ? 'mmr-pill--action-sync' : 'mmr-pill--action-done'}">${r.actionPending ? 'Action Syncing' : 'Action Done'}</span>` : ''}
            </div>
          </div>

          ${r.observation ? `<div class="mmr-obs">${escapeHtml(r.observation)}</div>` : ''}

          <div class="mmr-meta-grid">
            <div class="mmr-meta-item">
              <span class="mmr-meta-lbl">Sign In</span>
              <span class="mmr-meta-val">${escapeHtml(r.signInTime || '—')}</span>
            </div>
            <div class="mmr-meta-item">
              <span class="mmr-meta-lbl">Duration</span>
              <span class="mmr-meta-val">${escapeHtml(r.duration || '—')}</span>
            </div>
            <div class="mmr-meta-item">
              <span class="mmr-meta-lbl">Submitted</span>
              <span class="mmr-meta-val">${escapeHtml(r.submittedTime || '—')}</span>
            </div>
            <div class="mmr-meta-item">
              <span class="mmr-meta-lbl">Deadline</span>
              <span class="mmr-meta-val">${escapeHtml(formatDeadline(r.deadline))}</span>
            </div>
          </div>

          ${respHtml}
          ${photosHtml}
          ${fileLinksHtml}
          ${actionSummaryHtml}
          ${actionsHtml}
        </article>
      `;
    }).join('');

    // Wire Mail, WhatsApp & Action card buttons
    listEl.querySelectorAll('[data-mail-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const task = visibleTasks[Number(btn.getAttribute('data-mail-idx'))];
        if (task) openMailModal(task);
      });
    });

    listEl.querySelectorAll('[data-wa-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const task = visibleTasks[Number(btn.getAttribute('data-wa-idx'))];
        if (task) openWhatsAppModal(task);
      });
    });

    listEl.querySelectorAll('[data-action-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const task = visibleTasks[Number(btn.getAttribute('data-action-idx'))];
        if (task) openActionModal(task);
      });
    });

    // Wire image fallbacks cleanly (tries lh3 -> thumbnail -> uc?export=view -> Open Photo)
    listEl.querySelectorAll('.mmr-photo-thumb img').forEach(img => {
      img.addEventListener('error', () => {
        let rest = [];
        try { rest = JSON.parse(img.getAttribute('data-fallbacks') || '[]'); } catch (e) {}
        if (Array.isArray(rest) && rest.length > 0) {
          const nextSrc = rest.shift();
          img.setAttribute('data-fallbacks', JSON.stringify(rest));
          img.src = nextSrc;
        } else {
          const orig = img.getAttribute('data-orig') || '#';
          const parent = img.parentElement;
          if (parent) {
            parent.innerHTML = `<a class="mmr-photo-fallback" href="${escapeHtml(orig)}" target="_blank" rel="noopener">Open Photo</a>`;
          }
        }
      });
    });

    // Wire full-screen photo viewer (pinch/zoom using LabPhotoViewer)
    listEl.querySelectorAll('.mmr-photo-thumb').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (e.target && e.target.closest('a.mmr-photo-fallback')) return;
        const grid = btn.closest('.mmr-photos-grid');
        if (!grid) return;
        let urls = [];
        try { urls = JSON.parse(grid.getAttribute('data-photo-urls') || '[]'); } catch (err) {}
        const idx = Number(btn.getAttribute('data-photo-idx')) || 0;
        const title = grid.getAttribute('data-photo-title') || 'Maintenance Photo';
        if (urls.length === 0) return;

        if (window.LabPhotoViewer && typeof window.LabPhotoViewer.open === 'function') {
          window.LabPhotoViewer.open({ photos: urls, index: idx, title });
        } else {
          window.open(urls[idx], '_blank', 'noopener');
        }
      });
    });
  }

  async function refreshData(showFeedback = false) {
    if (syncBtn) syncBtn.classList.add('spinning');
    if (showFeedback) showToast('Refreshing report...');

    try {
      const queued = await readQueuedTasks();
      let remote = await fetchTasksFromDirectQuery();
      if (!remote || remote.length === 0) {
        const webRows = await fetchTasksFromWebApp();
        if (Array.isArray(webRows) && webRows.length > 0) {
          remote = webRows;
        }
      }

      if (Array.isArray(remote)) {
        saveCachedTasks(remote);
        const remainingActions = reconcileActionQueueWithRemote(remote);
        allTasks = mergeAndFilterUserTasks(remote, queued, remainingActions);
        renderList();
        if (remainingActions.length > 0 && navigator.onLine) {
          flushPendingActionQueue();
        }
        if (showFeedback) showToast('Report updated!');
      } else if (showFeedback) {
        showToast('Offline — showing saved report');
      }
    } catch (e) {
      if (showFeedback) showToast('Offline — showing saved report');
    } finally {
      setTimeout(() => {
        if (syncBtn) syncBtn.classList.remove('spinning');
      }, 450);
    }
  }

  // ==========================================
  // MAIL COMPOSER (REUSES EXACT EMAIL FORMAT)
  // ==========================================
  function readCachedEmails() {
    try {
      const raw = localStorage.getItem(CACHE_EMAILS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr) && arr.length > 0) return arr;
    } catch (e) {}
    return SEED_EMAILS.slice();
  }

  async function fetchEmailsList() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 7000) : null;
    try {
      const url = `https://docs.google.com/spreadsheets/d/${MDT_DB_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(MDT_DROPDOWN_TAB)}&range=P1:P200&_t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined });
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
        const c = (r && r.c) || [];
        const v = c[0] && (c[0].f !== undefined ? c[0].f : c[0].v);
        const clean = v !== undefined && v !== null ? String(v).trim() : '';
        if (!clean || clean.indexOf('@') < 1) return;
        const k = clean.toLowerCase();
        if (!seen.has(k)) { seen.add(k); out.push(clean); }
      });
      if (out.length > 0) {
        emailsList = out;
        try { localStorage.setItem(CACHE_EMAILS_KEY, JSON.stringify(out)); } catch (e) {}
        renderEmailMultiUI('to');
        renderEmailMultiUI('cc');
      }
      return out;
    } catch (e) {
      return [];
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function showToError() {
    if (toGroupEl) toGroupEl.classList.add('has-error');
    if (toTrigger) {
      toTrigger.classList.remove('is-error');
      void toTrigger.offsetWidth;
      toTrigger.classList.add('is-error');
      toTrigger.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (toErrorMsg) toErrorMsg.hidden = false;
    showToast('Please select at least one recipient in To!');
  }

  function clearToError() {
    if (toGroupEl) toGroupEl.classList.remove('has-error');
    if (toTrigger) toTrigger.classList.remove('is-error');
    if (toErrorMsg) toErrorMsg.hidden = true;
  }

  function getAvailableEmails() {
    const seen = new Set();
    const out = [];
    const add = (e) => {
      const clean = String(e || '').trim();
      if (!clean || clean.indexOf('@') < 1) return;
      const k = clean.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(clean); }
    };
    emailsList.forEach(add);
    if (activeShareTask && activeShareTask.responsibleEmail) add(activeShareTask.responsibleEmail);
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
    const listElRef = isTo ? toList : ccList;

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
        chipsEl.innerHTML = selected.map((email, i) => `
          <span class="mdt-email-chip">
            <span>${escapeHtml(email)}</span>
            <button type="button" data-rm="${kind}:${i}" aria-label="Remove email">&times;</button>
          </span>
        `).join('');
        chipsEl.querySelectorAll('[data-rm]').forEach(b => {
          b.addEventListener('click', () => {
            const idx = Number(b.getAttribute('data-rm').split(':')[1]);
            if (!isNaN(idx)) { selected.splice(idx, 1); renderEmailMultiUI(kind); }
          });
        });
      }
    }

    if (listElRef) {
      const q = norm(searchEl ? searchEl.value : '');
      const opts = getAvailableEmails().filter(e => !q || norm(e).includes(q));
      if (opts.length === 0) {
        listElRef.innerHTML = '<li class="dropdown-item disabled">No emails found</li>';
        return;
      }
      const selSet = new Set(selected.map(s => s.toLowerCase()));
      listElRef.innerHTML = opts.map(email => `
        <li class="dropdown-item multi-item${selSet.has(email.toLowerCase()) ? ' selected' : ''}" data-email="${escapeHtml(email)}">
          <span class="item-name">${escapeHtml(email)}</span>
          <span class="item-checkbox"></span>
        </li>
      `).join('');
    }
  }

  function initMultiDropdown(kind) {
    const isTo = kind === 'to';
    const dropdown = isTo ? toDropdown : ccDropdown;
    const other = isTo ? ccDropdown : toDropdown;
    const trigger = isTo ? toTrigger : ccTrigger;
    const searchEl = isTo ? toSearch : ccSearch;
    const listElRef = isTo ? toList : ccList;
    const clearBtn = isTo ? toClearBtn : ccClearBtn;
    const doneBtn = isTo ? toDoneBtn : ccDoneBtn;
    const getArr = () => (isTo ? selectedToEmails : selectedCcEmails);

    if (!dropdown || !trigger) return;
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (other) other.classList.remove('open');
      if (dropdown.classList.toggle('open')) {
        if (searchEl) { searchEl.value = ''; setTimeout(() => searchEl.focus(), 60); }
        renderEmailMultiUI(kind);
      }
    });
    if (searchEl) {
      searchEl.addEventListener('input', () => renderEmailMultiUI(kind));
      searchEl.addEventListener('click', (e) => e.stopPropagation());
    }
    if (listElRef) {
      listElRef.addEventListener('click', (e) => {
        e.stopPropagation();
        const li = e.target.closest('.dropdown-item[data-email]');
        if (!li || li.classList.contains('disabled')) return;
        const email = li.getAttribute('data-email');
        if (!email) return;
        const arr = getArr();
        const idx = arr.findIndex(x => x.toLowerCase() === email.toLowerCase());
        if (idx >= 0) arr.splice(idx, 1); else arr.push(email);
        if (isTo && arr.length > 0) clearToError();
        renderEmailMultiUI(kind);
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        getArr().length = 0;
        renderEmailMultiUI(kind);
      });
    }
    if (doneBtn) doneBtn.addEventListener('click', (e) => { e.stopPropagation(); dropdown.classList.remove('open'); });
  }

  function priorityColors(p) {
    const k = norm(p);
    if (k === 'CRITICAL') return { bg: '#fef2f2', color: '#991b1b', border: '#fecaca' };
    if (k === 'HIGH') return { bg: '#fff7ed', color: '#9a3412', border: '#fed7aa' };
    if (k === 'MEDIUM') return { bg: '#fefce8', color: '#854d0e', border: '#fde047' };
    if (k === 'LOW') return { bg: '#f0fdf4', color: '#166534', border: '#bbf7d0' };
    return { bg: '#eafaf1', color: '#0d5c3a', border: '#9fdcb9' };
  }

  function taskHasAction(t) {
    return Boolean(t && (String(t.actionTaken || '').trim() || String(t.actionBy || '').trim()));
  }

  function renderMailPreview() {
    if (!liveMailPreview || !activeShareTask) return;
    const t = activeShareTask;
    const hasAction = taskHasAction(t);
    const pCol = priorityColors(t.priority);
    const hasResp = Boolean(t.responsibleName || t.responsibleContact || t.responsibleEmail);
    const rawMsg = mailBodyInput ? String(mailBodyInput.value || '').trim() : '';

    let topMsg = rawMsg;
    let sigText = `Best regards,\n${hasAction ? (t.actionBy || t.submittedBy || getUsername()) : (t.submittedBy || getUsername())}\nMaintenance Team — Trio Group`;
    const m = topMsg.match(/(?:^|\n)\s*((?:best\s+|warm\s+|kind\s+)?regards,?|thanks\s*(?:&|and)\s*regards,?|sincerely,?)[\s\S]*$/i);
    if (m) {
      sigText = m[0].trim();
      topMsg = topMsg.slice(0, m.index).trim();
    }

    const msgHtml = topMsg
      ? `<div class="mdt-ep-msg">${topMsg.split(/\r?\n/).map((line, i) => {
          const tr = line.trim();
          if (!tr) return '<div class="mdt-ep-spacer"></div>';
          if (i === 0 && /^dear\b/i.test(tr)) return `<div class="mdt-ep-dear">${escapeHtml(tr)}</div>`;
          return `<div>${escapeHtml(line)}</div>`;
        }).join('')}</div>`
      : '';

    const sigLines = sigText.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const sigHtml = `<div class="mdt-ep-sig">${sigLines.map((l, i) => {
      if (i === 1) return `<div class="mdt-ep-sig-name">${escapeHtml(l)}</div>`;
      if (i >= 2) return `<div class="mdt-ep-sig-team">${escapeHtml(l)}</div>`;
      return `<div>${escapeHtml(l)}</div>`;
    }).join('')}</div>`;

    const actionBoxHtml = hasAction
      ? `<div>
          <div class="mdt-ep-sec-lbl" style="color:#15803d;">Action Taken</div>
          <div class="mdt-ep-action-box">
            <div class="mdt-ep-action-text">${escapeHtml(t.actionTaken || '—')}</div>
            <div class="mdt-ep-action-meta">
              <span><strong>Action By:</strong> ${escapeHtml(t.actionBy || '—')}</span>
              ${t.actionTimestamp ? `<span><strong>Date &amp; Time:</strong> ${escapeHtml(t.actionTimestamp)}</span>` : ''}
            </div>
          </div>
        </div>`
      : '';

    liveMailPreview.innerHTML = `
      <div class="mdt-ep-card${hasAction ? ' mdt-ep-card--action-done' : ''}">
        <div class="mdt-ep-accent"></div>
        <div class="mdt-ep-head">
          <div>
            <div class="mdt-ep-title">Maintenance-Daily Task</div>
            <div class="mdt-ep-sub">${hasAction ? 'Action Taken &amp; Resolution Update' : 'Daily Visit &amp; Issue Report'}</div>
          </div>
          <div class="mdt-ep-head-badges">
            ${hasAction ? '<span class="mdt-ep-status-done">Action Done</span>' : ''}
            <span class="mdt-ep-priority" style="background:${pCol.bg};color:${pCol.color};border-color:${pCol.border};">${escapeHtml(t.priority || '—')}</span>
          </div>
        </div>
        <div class="mdt-ep-body">
          ${msgHtml}
          <div class="mdt-ep-strip">
            <div class="mdt-ep-tile"><div class="mdt-ep-tile-lbl">Visited At</div><div class="mdt-ep-tile-val">${escapeHtml(t.visitedAt || '—')}</div></div>
            <div class="mdt-ep-tile"><div class="mdt-ep-tile-lbl">Duration</div><div class="mdt-ep-tile-val">${escapeHtml(t.duration || '—')}</div></div>
            <div class="mdt-ep-tile mdt-ep-tile--warm"><div class="mdt-ep-tile-lbl">Deadline</div><div class="mdt-ep-tile-val">${escapeHtml(formatDeadline(t.deadline))}</div></div>
          </div>
          <div>
            <div class="mdt-ep-sec-lbl">${hasAction ? 'Observation / Issue' : 'Observation'}</div>
            <div class="mdt-ep-obs">${escapeHtml(t.observation || 'No observation provided.')}</div>
          </div>
          ${actionBoxHtml}
          <div>
            <div class="mdt-ep-sec-lbl">Visit Details</div>
            <div class="mdt-ep-table">
              ${t.taskId && norm(t.taskId) !== 'SYNCING' ? `<div class="mdt-ep-row"><span>Task ID</span><span>${escapeHtml(t.taskId)}</span></div>` : ''}
              ${hasAction ? '<div class="mdt-ep-row"><span>Action Status</span><span style="color:#15803d;">Action Done</span></div>' : ''}
              <div class="mdt-ep-row"><span>Sign In Time</span><span>${escapeHtml(t.signInTime || '—')}</span></div>
              ${t.submittedTime ? `<div class="mdt-ep-row"><span>Submitted Time</span><span>${escapeHtml(t.submittedTime)}</span></div>` : ''}
              <div class="mdt-ep-row"><span>Submitted By</span><span>${escapeHtml(t.submittedBy || getUsername())}</span></div>
            </div>
          </div>
          ${hasResp ? `<div><div class="mdt-ep-sec-lbl">Responsible Person</div><div class="mdt-ep-resp">
            ${t.responsibleName ? `<div><strong>Name:</strong> ${escapeHtml(t.responsibleName)}</div>` : ''}
            ${t.responsibleContact ? `<div><strong>Contact No.:</strong> ${escapeHtml(t.responsibleContact)}</div>` : ''}
            ${t.responsibleEmail ? `<div><strong>Email:</strong> ${escapeHtml(t.responsibleEmail)}</div>` : ''}
          </div></div>` : ''}
          ${sigHtml}
        </div>
        <div class="mdt-ep-foot">
          <div class="mdt-ep-copy"><span class="mdt-ep-copy-sym">&copy;</span>2026 FMS Workspace - Automation</div>
        </div>
      </div>
    `;
  }

  function openMailModal(task) {
    activeShareTask = task;
    selectedToEmails.length = 0;
    selectedCcEmails.length = 0;
    if (task.responsibleEmail && task.responsibleEmail.indexOf('@') > 0) {
      selectedToEmails.push(task.responsibleEmail);
    }

    const hasAction = taskHasAction(task);
    const now = new Date();
    const dtTag = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const pTag = task.priority ? ` [${task.priority}]` : '';
    const loc = task.visitedAt || 'Site Visit';
    const mailSubEl = mailSheet ? mailSheet.querySelector('.mdt-mail-sub') : null;
    if (mailSubEl) {
      mailSubEl.textContent = hasAction
        ? 'Action Taken update — select recipients'
        : 'Select recipients from Database';
    }

    if (mailSubjectInput) {
      mailSubjectInput.value = hasAction
        ? `Action Taken — Maintenance Daily Task (${loc})${pTag} | ${dtTag}`
        : `Maintenance Daily Task — ${loc}${pTag} | ${dtTag}`;
    }
    if (mailBodyInput) {
      mailBodyInput.value = hasAction
        ? `Dear All,\n\nPlease be informed that action has been taken for the Maintenance-Daily Task issue reported at ${loc}. Kindly find the issue and action taken details below for your reference.`
        : `Dear All,\n\nPlease find the Maintenance-Daily Task report for ${loc} below for your review and timely action.`;
    }

    clearToError();
    renderEmailMultiUI('to');
    renderEmailMultiUI('cc');
    renderMailPreview();
    if (mailOverlay) mailOverlay.hidden = false;
    if (mailSheet) mailSheet.hidden = false;
  }

  function closeMailModal() {
    clearToError();
    if (toDropdown) toDropdown.classList.remove('open');
    if (ccDropdown) ccDropdown.classList.remove('open');
    if (mailOverlay) mailOverlay.hidden = true;
    if (mailSheet) mailSheet.hidden = true;
  }

  async function handleSendReportMail() {
    if (!activeShareTask) return;
    if (selectedToEmails.length === 0) {
      showToError();
      return;
    }

    const t = activeShareTask;
    const payload = {
      action: 'sendMail',
      taskId: t.taskId || '',
      sessionId: t.sessionId || '',
      visitedAt: t.visitedAt || '',
      signInTime: t.signInTime || '',
      submittedTime: t.submittedTime || '',
      duration: t.duration || '',
      observation: t.observation || '',
      priority: t.priority || '',
      responsibleName: t.responsibleName || '',
      responsibleContact: t.responsibleContact || '',
      responsibleEmail: t.responsibleEmail || '',
      deadline: t.deadline || '',
      fileUrls: extractUrls(t.attachedFiles),
      photoUrls: extractUrls(t.photos),
      submittedBy: t.submittedBy || getUsername(),
      actionTaken: String(t.actionTaken || '').trim(),
      actionBy: String(t.actionBy || '').trim(),
      actionTimestamp: String(t.actionTimestamp || '').trim(),
      mailTo: selectedToEmails.slice(),
      mailCc: selectedCcEmails.slice(),
      mailSubject: mailSubjectInput ? String(mailSubjectInput.value || '').trim() : '',
      mailBody: mailBodyInput ? String(mailBodyInput.value || '') : ''
    };

    closeMailModal();
    showToast(navigator.onLine ? 'Email sending...' : 'Offline — connect to send email');
    if (!navigator.onLine) return;

    fetch(MDT_WEB_APP_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(() => {
      showToast('Email sent successfully!');
    }).catch(() => {
      showToast('Could not send email — retry later');
    });
  }

  // ==========================================
  // WHATSAPP SHARE MODAL (BEFORE / AFTER ACTION)
  // ==========================================
  function buildWhatsAppMessage(t) {
    const hasAction = taskHasAction(t);
    const fileUrls = extractUrls(t.attachedFiles);
    const photoUrls = extractUrls(t.photos);
    const respParts = [t.responsibleName, t.responsibleContact, t.responsibleEmail].filter(Boolean);

    if (hasAction) {
      const lines = [
        '*Maintenance-Daily Task — Action Taken*',
        '────────────────────',
        `*Location:* ${t.visitedAt || '—'}`
      ];
      if (t.taskId && norm(t.taskId) !== 'SYNCING') lines.push(`*Task ID:* ${t.taskId}`);
      if (t.priority) lines.push(`*Priority:* ${t.priority}`);
      lines.push('*Status:* Action Done');
      if (t.actionTimestamp) lines.push(`*Action Date & Time:* ${t.actionTimestamp}`);

      if (t.observation) {
        lines.push('');
        lines.push('*Observation / Issue:*');
        lines.push(t.observation);
      }

      if (respParts.length > 0) {
        lines.push('');
        lines.push(`*Responsible Person:* ${respParts.join(' • ')}`);
      }

      lines.push('');
      lines.push('*Action Taken:*');
      lines.push(t.actionTaken || '—');
      if (t.actionBy) lines.push(`*Action Taken By:* ${t.actionBy}`);

      const visitParts = [];
      if (t.signInTime) visitParts.push(`• *Sign In:* ${t.signInTime}`);
      if (t.submittedTime) visitParts.push(`• *Submitted:* ${t.submittedTime}`);
      if (t.duration) visitParts.push(`• *Duration:* ${t.duration}`);
      if (t.deadline) visitParts.push(`• *Deadline:* ${formatDeadline(t.deadline)}`);
      if (visitParts.length > 0) {
        lines.push('');
        lines.push('*Visit Timeline:*');
        visitParts.forEach(p => lines.push(p));
      }

      if (photoUrls.length > 0) {
        lines.push('');
        lines.push('*Photos:*');
        photoUrls.forEach((u, i) => lines.push(`${i + 1}. ${u}`));
      }

      if (fileUrls.length > 0) {
        lines.push('');
        lines.push('*Files:*');
        fileUrls.forEach((u, i) => lines.push(`${i + 1}. ${u}`));
      }

      lines.push('');
      lines.push(`*Reported By:* ${t.submittedBy || getUsername()}`);
      lines.push('');
      lines.push('This issue has been attended and the above action has been recorded.');
      return lines.join('\n');
    }

    const lines = [
      '*Maintenance-Daily Task Report*',
      '────────────────────',
      `*Location:* ${t.visitedAt || '—'}`
    ];
    if (t.taskId && norm(t.taskId) !== 'SYNCING') lines.push(`*Task ID:* ${t.taskId}`);
    if (t.priority) lines.push(`*Priority:* ${t.priority}`);
    if (t.status) lines.push(`*Status:* ${t.status}`);
    if (t.signInTime) lines.push(`*Sign In:* ${t.signInTime}`);
    if (t.submittedTime) lines.push(`*Submitted:* ${t.submittedTime}`);
    if (t.duration) lines.push(`*Duration:* ${t.duration}`);
    if (t.deadline) lines.push(`*Deadline:* ${formatDeadline(t.deadline)}`);

    if (t.observation) {
      lines.push('');
      lines.push('*Observation / Issue:*');
      lines.push(t.observation);
    }

    if (respParts.length > 0) {
      lines.push('');
      lines.push(`*Responsible Person:* ${respParts.join(' • ')}`);
    }

    if (photoUrls.length > 0) {
      lines.push('');
      lines.push('*Photos:*');
      photoUrls.forEach((u, i) => lines.push(`${i + 1}. ${u}`));
    }

    if (fileUrls.length > 0) {
      lines.push('');
      lines.push('*Files:*');
      fileUrls.forEach((u, i) => lines.push(`${i + 1}. ${u}`));
    }

    lines.push('');
    lines.push(`*Submitted By:* ${t.submittedBy || getUsername()}`);
    lines.push('');
    lines.push('Please review and take necessary action at the earliest.');
    return lines.join('\n');
  }

  function normalizeWaPhone(raw) {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.length === 10) return '91' + digits;
    return digits;
  }

  function openWhatsAppModal(task) {
    activeShareTask = task;
    const hasAction = taskHasAction(task);
    const waSubEl = waSheet ? waSheet.querySelector('.mdt-mail-sub') : null;
    if (waSubEl) {
      waSubEl.textContent = hasAction
        ? 'Action Taken update — edit before sending'
        : 'Edit message before sending';
    }
    if (waPhoneInput) waPhoneInput.value = task.responsibleContact || '';
    if (waMessageInput) waMessageInput.value = buildWhatsAppMessage(task);
    if (waOverlay) waOverlay.hidden = false;
    if (waSheet) waSheet.hidden = false;
  }

  function closeWhatsAppModal() {
    if (waOverlay) waOverlay.hidden = true;
    if (waSheet) waSheet.hidden = true;
  }

  async function handleCopyWaMessage() {
    const msg = waMessageInput ? waMessageInput.value : '';
    if (!msg) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(msg);
      } else {
        waMessageInput.select();
        document.execCommand('copy');
      }
      showToast('Message copied!');
    } catch (e) {
      showToast('Could not copy message');
    }
  }

  async function fetchPhotoFilesForShare(urls) {
    const files = [];
    for (let i = 0; i < urls.length; i++) {
      const id = extractDriveFileId(urls[i]);
      const directUrl = id
        ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w1000`
        : urls[i];
      try {
        const res = await fetch(directUrl, { mode: 'cors' });
        if (!res.ok) continue;
        const blob = await res.blob();
        const ext = (blob.type && blob.type.includes('png')) ? 'png' : 'jpg';
        files.push(new File([blob], `maintenance_photo_${i + 1}.${ext}`, { type: blob.type || 'image/jpeg' }));
      } catch (e) {}
    }
    return files;
  }

  async function handleSendWhatsApp() {
    const msg = waMessageInput ? String(waMessageInput.value || '').trim() : '';
    if (!msg) {
      showToast('Message cannot be empty');
      return;
    }

    const phone = normalizeWaPhone(waPhoneInput ? waPhoneInput.value : '');
    const photoUrls = activeShareTask ? extractUrls(activeShareTask.photos) : [];

    // Direct photo + caption sharing via native mobile share sheet (when supported & no direct number forces wa.me)
    if (photoUrls.length > 0 && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const origText = waSendBtn ? (waSendBtn.querySelector('span')?.textContent || 'Send on WhatsApp') : '';
      if (waSendBtn) {
        waSendBtn.disabled = true;
        const sp = waSendBtn.querySelector('span');
        if (sp) sp.textContent = 'Loading photo...';
      }
      try {
        const files = await fetchPhotoFilesForShare(photoUrls);
        if (files.length > 0 && (!navigator.canShare || navigator.canShare({ files }))) {
          await navigator.share({ files, text: msg });
          closeWhatsAppModal();
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return; // User cancelled share sheet
        }
      } finally {
        if (waSendBtn) {
          waSendBtn.disabled = false;
          const sp = waSendBtn.querySelector('span');
          if (sp) sp.textContent = origText;
        }
      }
    }

    const waUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank', 'noopener');
    closeWhatsAppModal();
  }

  // ==========================================
  // ACTION TAKEN FORM MODAL (SAVES TO DATABASE)
  // ==========================================
  function clearActionErrors() {
    if (actionTakenInput) actionTakenInput.classList.remove('is-error');
    if (actionTakenErr) actionTakenErr.hidden = true;
    if (actionByInput) actionByInput.classList.remove('is-error');
    if (actionByErr) actionByErr.hidden = true;
  }

  function stopActionClock() {
    if (actionClockTimer) {
      clearInterval(actionClockTimer);
      actionClockTimer = null;
    }
  }

  function startActionClock() {
    stopActionClock();
    if (!actionTsValEl) return;
    actionTsValEl.textContent = formatDateTimeNow(new Date());
    actionClockTimer = setInterval(() => {
      if (actionTsValEl && actionSheet && !actionSheet.hidden) {
        actionTsValEl.textContent = formatDateTimeNow(new Date());
      } else {
        stopActionClock();
      }
    }, 1000);
  }

  function setActionSubmitBtnState(isBusy, labelText) {
    if (!actionSubmitBtn) return;
    actionSubmitBtn.classList.remove('is-submitted');
    actionSubmitBtn.disabled = Boolean(isBusy);
    if (labelText) {
      const sp = actionSubmitBtn.querySelector('span');
      if (sp) sp.textContent = labelText;
      else actionSubmitBtn.textContent = labelText;
    }
  }

  function showActionSubmittedState(labelText) {
    if (!actionSubmitBtn) return;
    actionSubmitBtn.disabled = true;
    actionSubmitBtn.classList.add('is-submitted');
    actionSubmitBtn.innerHTML = `
      <svg class="mmr-submit-check" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5 12.5L10 17.5L19 7"></path>
      </svg>
      <span>${escapeHtml(labelText || 'Submitted!')}</span>
    `;
  }

  function openActionModal(task) {
    if (!task || !actionSheet || !actionOverlay) return;
    if (actionSubmitTimer) {
      clearTimeout(actionSubmitTimer);
      actionSubmitTimer = null;
    }
    if (actionCloseTimer) {
      clearTimeout(actionCloseTimer);
      actionCloseTimer = null;
    }
    isActionClosing = false;
    actionOverlay.classList.remove('is-closing');
    actionSheet.classList.remove('is-closing');
    activeActionTask = task;
    clearActionErrors();

    const hasExisting = Boolean(task.actionTaken || task.actionBy);

    if (actionTitleEl) actionTitleEl.textContent = hasExisting ? 'Update Action' : 'Take Action';
    if (actionSubEl) {
      actionSubEl.textContent = hasExisting
        ? 'View or update recorded action in Database'
        : 'Record action details & save to Database';
    }
    if (actionLocEl) actionLocEl.textContent = task.visitedAt || '—';
    if (actionTaskIdEl) actionTaskIdEl.textContent = task.taskId || '—';

    if (actionPriorityEl) {
      if (task.priority) {
        actionPriorityEl.hidden = false;
        actionPriorityEl.className = `mmr-pill ${priorityClass(task.priority)}`;
        actionPriorityEl.textContent = task.priority;
      } else {
        actionPriorityEl.hidden = true;
      }
    }

    if (actionStatusBadgeEl) {
      if (hasExisting) {
        actionStatusBadgeEl.hidden = false;
        actionStatusBadgeEl.className = `mmr-pill ${task.actionPending ? 'mmr-pill--action-sync' : 'mmr-pill--action-done'}`;
        actionStatusBadgeEl.textContent = task.actionPending ? 'Syncing' : 'Action Saved';
      } else {
        actionStatusBadgeEl.hidden = true;
      }
    }

    if (actionObservationEl) {
      actionObservationEl.textContent = task.observation || 'No observation provided.';
    }

    if (actionRespDetailsEl) {
      const respRows = [];
      if (task.responsibleName) {
        respRows.push(`<div class="mmr-action-resp-row"><span class="mmr-action-resp-lbl">Name</span><span class="mmr-action-resp-val">${escapeHtml(task.responsibleName)}</span></div>`);
      }
      if (task.responsibleContact) {
        respRows.push(`<div class="mmr-action-resp-row"><span class="mmr-action-resp-lbl">Contact No.</span><span class="mmr-action-resp-val"><a href="tel:${escapeHtml(task.responsibleContact)}">${escapeHtml(task.responsibleContact)}</a></span></div>`);
      }
      if (task.responsibleEmail) {
        respRows.push(`<div class="mmr-action-resp-row"><span class="mmr-action-resp-lbl">Email</span><span class="mmr-action-resp-val"><a href="mailto:${escapeHtml(task.responsibleEmail)}">${escapeHtml(task.responsibleEmail)}</a></span></div>`);
      }
      actionRespDetailsEl.innerHTML = respRows.length > 0
        ? respRows.join('')
        : '<span class="mmr-action-resp-empty">Not assigned</span>';
    }

    if (actionTakenInput) {
      actionTakenInput.value = task.actionTaken || '';
    }

    const currentUser = getUsername();
    if (actionByInput) {
      actionByInput.value = task.actionBy || currentUser;
    }

    if (actionQuickChipsEl) {
      const suggestions = [];
      const seen = new Set();
      [currentUser, task.responsibleName].forEach(name => {
        const clean = String(name || '').trim();
        if (!clean) return;
        const k = norm(clean);
        if (!seen.has(k)) {
          seen.add(k);
          suggestions.push(clean);
        }
      });
      if (suggestions.length > 0) {
        actionQuickChipsEl.hidden = false;
        actionQuickChipsEl.innerHTML = suggestions.map(name =>
          `<button type="button" class="mmr-quick-chip" data-fill-name="${escapeHtml(name)}">${escapeHtml(name)}</button>`
        ).join('');
        actionQuickChipsEl.querySelectorAll('[data-fill-name]').forEach(chip => {
          chip.addEventListener('click', () => {
            if (actionByInput) {
              actionByInput.value = chip.getAttribute('data-fill-name') || '';
              actionByInput.classList.remove('is-error');
              if (actionByErr) actionByErr.hidden = true;
            }
          });
        });
      } else {
        actionQuickChipsEl.hidden = true;
        actionQuickChipsEl.innerHTML = '';
      }
    }

    if (task.actionTimestamp && hasExisting) {
      stopActionClock();
      if (actionTsLblEl) actionTsLblEl.textContent = 'Last Saved Timestamp';
      if (actionTsValEl) actionTsValEl.textContent = task.actionTimestamp;
    } else {
      if (actionTsLblEl) {
        actionTsLblEl.innerHTML = `
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"></circle>
            <polyline points="12 7 12 12 15.5 14"></polyline>
          </svg>
          Timestamp (Auto)
        `;
      }
      startActionClock();
    }

    setActionSubmitBtnState(false, hasExisting ? 'Update' : 'Submit');
    actionOverlay.hidden = false;
    actionSheet.hidden = false;
  }

  function closeActionModal(animated = false) {
    stopActionClock();
    clearActionErrors();
    if (actionSubmitTimer) {
      clearTimeout(actionSubmitTimer);
      actionSubmitTimer = null;
    }
    if (actionCloseTimer) {
      clearTimeout(actionCloseTimer);
      actionCloseTimer = null;
    }
    if (animated && actionSheet && !actionSheet.hidden) {
      isActionClosing = true;
      if (actionOverlay) actionOverlay.classList.add('is-closing');
      actionSheet.classList.add('is-closing');
      actionCloseTimer = setTimeout(() => {
        if (actionOverlay) {
          actionOverlay.classList.remove('is-closing');
          actionOverlay.hidden = true;
        }
        if (actionSheet) {
          actionSheet.classList.remove('is-closing');
          actionSheet.hidden = true;
        }
        if (actionSubmitBtn) actionSubmitBtn.classList.remove('is-submitted');
        activeActionTask = null;
        isActionClosing = false;
        actionCloseTimer = null;
      }, 260);
      return;
    }
    isActionClosing = false;
    if (actionOverlay) {
      actionOverlay.classList.remove('is-closing');
      actionOverlay.hidden = true;
    }
    if (actionSheet) {
      actionSheet.classList.remove('is-closing');
      actionSheet.hidden = true;
    }
    if (actionSubmitBtn) actionSubmitBtn.classList.remove('is-submitted');
    activeActionTask = null;
  }

  function postActionPayload(entry) {
    const payload = {
      action: 'submitAction',
      taskId: entry.taskId || '',
      sessionId: entry.sessionId || '',
      visitedAt: entry.visitedAt || '',
      actionTaken: entry.actionTaken || '',
      actionBy: entry.actionBy || '',
      actionTimestamp: entry.actionTimestamp || '',
      actionTimestampIso: entry.actionTimestampIso || ''
    };
    return fetch(MDT_WEB_APP_URL, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
  }

  function applyActionToLocalTasks(entry, isPending) {
    const aSid = norm(entry.sessionId);
    const aTid = norm(entry.taskId);
    let updated = false;
    allTasks = allTasks.map(row => {
      const matchSid = aSid && norm(row.sessionId) === aSid;
      const matchTid = aTid && aTid !== '—' && aTid !== 'SYNCING' && norm(row.taskId) === aTid;
      if (matchSid || matchTid) {
        updated = true;
        return Object.assign({}, row, {
          actionTaken: entry.actionTaken,
          actionBy: entry.actionBy,
          actionTimestamp: entry.actionTimestamp,
          actionPending: Boolean(isPending)
        });
      }
      return row;
    });
    if (updated) {
      renderList();
    }
  }

  async function flushPendingActionQueue() {
    if (!navigator.onLine || isFlushingActionQueue) return;
    const queue = readActionQueue();
    if (queue.length === 0) return;

    isFlushingActionQueue = true;
    try {
      const updated = queue.slice();
      let changed = false;
      for (let i = 0; i < updated.length; i++) {
        const entry = updated[i];
        if (!entry || entry.postedOk) continue;
        try {
          await postActionPayload(entry);
          updated[i] = Object.assign({}, entry, { postedOk: true, postedAt: Date.now() });
          changed = true;
        } catch (err) {
          // Keep entry for retry when connection improves
        }
      }
      if (changed) {
        saveActionQueue(updated);
        const queued = await readQueuedTasks();
        allTasks = mergeAndFilterUserTasks(readCachedTasks(), queued, updated);
        renderList();
      }
    } finally {
      isFlushingActionQueue = false;
    }
  }

  function handleSubmitAction(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!activeActionTask || isActionClosing) return;

    clearActionErrors();
    const actionTaken = actionTakenInput ? String(actionTakenInput.value || '').trim() : '';
    const actionBy = actionByInput ? String(actionByInput.value || '').trim() : '';

    let hasErr = false;
    if (!actionTaken) {
      if (actionTakenInput) actionTakenInput.classList.add('is-error');
      if (actionTakenErr) actionTakenErr.hidden = false;
      hasErr = true;
    }
    if (!actionBy) {
      if (actionByInput) actionByInput.classList.add('is-error');
      if (actionByErr) actionByErr.hidden = false;
      hasErr = true;
    }
    if (hasErr) {
      showToast('Please fill required action fields');
      const firstErr = !actionTaken ? actionTakenInput : actionByInput;
      if (firstErr) {
        firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => firstErr.focus(), 180);
      }
      return;
    }

    const t = activeActionTask;
    const isUpdate = taskHasAction(t);
    const now = new Date();
    const entry = {
      taskId: t.taskId || '',
      sessionId: t.sessionId || '',
      visitedAt: t.visitedAt || '',
      actionTaken,
      actionBy,
      actionTimestamp: formatDateTimeNow(now),
      actionTimestampIso: now.toISOString(),
      postedOk: false,
      savedAt: now.getTime()
    };

    // 1. Instant local save + card green update + button success animation
    isActionClosing = true;
    upsertActionQueueEntry(entry);
    applyActionToLocalTasks(entry, !navigator.onLine);
    showActionSubmittedState(isUpdate ? 'Updated!' : 'Submitted!');

    // 2. Smoothly close modal after showing confirmation animation
    actionSubmitTimer = setTimeout(() => {
      actionSubmitTimer = null;
      closeActionModal(true);
      showToast(navigator.onLine ? 'Action saved to Database!' : 'Offline — action saved & will sync online!');
    }, 680);

    if (!navigator.onLine) return;

    // 3. Fast background upload with keepalive (already firing during animation!)
    postActionPayload(entry).then(() => {
      entry.postedOk = true;
      entry.postedAt = Date.now();
      upsertActionQueueEntry(entry);
      applyActionToLocalTasks(entry, false);
      setTimeout(() => {
        if (navigator.onLine) refreshData(false);
      }, 3000);
    }).catch(() => {
      applyActionToLocalTasks(entry, true);
      showToast('Saved locally — will retry syncing to Database');
    });
  }

  function initShareModals() {
    emailsList = readCachedEmails();
    initMultiDropdown('to');
    initMultiDropdown('cc');

    if (mailCloseBtn) mailCloseBtn.addEventListener('click', closeMailModal);
    if (mailOverlay) mailOverlay.addEventListener('click', closeMailModal);
    if (mailBodyInput) mailBodyInput.addEventListener('input', renderMailPreview);
    if (sendMailBtn) sendMailBtn.addEventListener('click', handleSendReportMail);

    if (waCloseBtn) waCloseBtn.addEventListener('click', closeWhatsAppModal);
    if (waOverlay) waOverlay.addEventListener('click', closeWhatsAppModal);
    if (waCopyBtn) waCopyBtn.addEventListener('click', handleCopyWaMessage);
    if (waSendBtn) waSendBtn.addEventListener('click', handleSendWhatsApp);

    if (actionCloseBtn) actionCloseBtn.addEventListener('click', () => closeActionModal(true));
    if (actionOverlay) actionOverlay.addEventListener('click', () => closeActionModal(true));
    if (actionForm) actionForm.addEventListener('submit', handleSubmitAction);
    if (actionTakenInput) {
      actionTakenInput.addEventListener('input', () => {
        if (actionTakenInput.value.trim()) {
          actionTakenInput.classList.remove('is-error');
          if (actionTakenErr) actionTakenErr.hidden = true;
        }
      });
    }
    if (actionByInput) {
      actionByInput.addEventListener('input', () => {
        if (actionByInput.value.trim()) {
          actionByInput.classList.remove('is-error');
          if (actionByErr) actionByErr.hidden = true;
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (actionSheet && !actionSheet.hidden) closeActionModal(true);
        else if (mailSheet && !mailSheet.hidden) closeMailModal();
        else if (waSheet && !waSheet.hidden) closeWhatsAppModal();
        else {
          closeAllFilterDropdowns();
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (toDropdown && !toDropdown.contains(e.target)) toDropdown.classList.remove('open');
      if (ccDropdown && !ccDropdown.contains(e.target)) ccDropdown.classList.remove('open');
      if (unitDropdown && !unitDropdown.contains(e.target)) {
        unitDropdown.classList.remove('open');
        if (unitTrigger) unitTrigger.setAttribute('aria-expanded', 'false');
      }
      if (priorityDropdown && !priorityDropdown.contains(e.target)) {
        priorityDropdown.classList.remove('open');
        if (priorityTrigger) priorityTrigger.setAttribute('aria-expanded', 'false');
      }
      if (actionDropdown && !actionDropdown.contains(e.target)) {
        actionDropdown.classList.remove('open');
        if (actionTrigger) actionTrigger.setAttribute('aria-expanded', 'false');
      }
    });

    window.addEventListener('online', () => {
      flushPendingActionQueue();
      refreshData(false);
    });

    if (navigator.onLine) {
      fetchEmailsList().catch(() => {});
    }
  }

  function setCustomFilterDropdownValue(menuEl, textEl, dotEl, value) {
    if (!menuEl) return;
    const items = menuEl.querySelectorAll('.mmr-dd-item');
    items.forEach(item => {
      const isMatch = item.getAttribute('data-value') === value;
      item.classList.toggle('selected', isMatch);
      item.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      if (isMatch) {
        if (textEl) textEl.textContent = item.getAttribute('data-label') || value;
        if (dotEl) {
          const dotClass = item.getAttribute('data-dot') || 'mmr-dd-dot--all';
          if (value === 'ALL') {
            dotEl.hidden = true;
          } else {
            dotEl.hidden = false;
            dotEl.className = `mmr-dd-dot ${dotClass}`;
          }
        }
      }
    });
  }

  function closeAllFilterDropdowns(exceptEl) {
    [
      [unitDropdown, unitTrigger],
      [priorityDropdown, priorityTrigger],
      [actionDropdown, actionTrigger]
    ].forEach(([dd, tr]) => {
      if (dd && dd !== exceptEl) {
        dd.classList.remove('open');
        if (tr) tr.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function initCustomFilterDropdown(dropdownEl, triggerEl, menuEl, textEl, dotEl, onChange) {
    if (!dropdownEl || !triggerEl || !menuEl) return;

    triggerEl.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAllFilterDropdowns(dropdownEl);
      const isOpen = dropdownEl.classList.toggle('open');
      triggerEl.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    menuEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = e.target.closest('.mmr-dd-item[data-value]');
      if (!item) return;
      const val = item.getAttribute('data-value') || 'ALL';
      setCustomFilterDropdownValue(menuEl, textEl, dotEl, val);
      dropdownEl.classList.remove('open');
      triggerEl.setAttribute('aria-expanded', 'false');
      if (typeof onChange === 'function') onChange(val);
    });
  }

  async function init() {
    initShellUI();
    initShareModals();

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value || '';
        renderList();
      });
    }

    initCustomFilterDropdown(
      unitDropdown,
      unitTrigger,
      unitMenuEl,
      unitTextEl,
      unitDotEl,
      (val) => {
        activeUnitFilter = val;
        renderList();
      }
    );

    initCustomFilterDropdown(
      priorityDropdown,
      priorityTrigger,
      priorityMenuEl,
      priorityTextEl,
      priorityDotEl,
      (val) => {
        activeFilter = val;
        renderList();
      }
    );

    initCustomFilterDropdown(
      actionDropdown,
      actionTrigger,
      actionMenuEl,
      actionTextEl,
      actionDotEl,
      (val) => {
        activeActionFilter = val;
        renderList();
      }
    );

    if (dateFromInput) {
      dateFromInput.addEventListener('change', () => {
        dateFromFilter = String(dateFromInput.value || '').trim();
        renderList();
      });
    }

    if (dateToInput) {
      dateToInput.addEventListener('change', () => {
        dateToFilter = String(dateToInput.value || '').trim();
        renderList();
      });
    }

    if (filterResetBtn) {
      filterResetBtn.addEventListener('click', () => {
        searchQuery = '';
        activeUnitFilter = 'ALL';
        activeFilter = 'ALL';
        activeActionFilter = 'ALL';
        dateFromFilter = '';
        dateToFilter = '';
        if (searchInput) searchInput.value = '';
        setCustomFilterDropdownValue(unitMenuEl, unitTextEl, unitDotEl, 'ALL');
        setCustomFilterDropdownValue(priorityMenuEl, priorityTextEl, priorityDotEl, 'ALL');
        setCustomFilterDropdownValue(actionMenuEl, actionTextEl, actionDotEl, 'ALL');
        if (dateFromInput) dateFromInput.value = '';
        if (dateToInput) dateToInput.value = '';
        renderList();
      });
    }

    if (syncBtn) {
      syncBtn.addEventListener('click', () => refreshData(true));
    }

    // 1. Instant local render
    const cached = readCachedTasks();
    const queued = await readQueuedTasks();
    if (cached.length > 0 || queued.length > 0) {
      allTasks = mergeAndFilterUserTasks(cached, queued);
      renderList();
    }

    // 2. Live refresh from Database
    if (navigator.onLine) {
      refreshData(false);
    } else if (allTasks.length === 0) {
      renderList();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
