// ==========================================
// FMS WORKSPACE — LAB TEST FORM CONTROLLER (lab-test.js)
// Local-First <1s Optimistic Submit + Live Real-Time Database Sync
// ==========================================

(() => {
  'use strict';

  const LAB_SPREADSHEET_ID = '1dPe4yxFTt9oTVIUq8pnNTe7Fq_IU_ZSwnLJaAq3fbK8';
  const LAB_MASTER_SHEET = 'Lab Test Data';
  const LAB_SUBMITTED_SHEET = 'Submitted Data';
  const LAB_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxUU4EGC3Pk8fbxFLW9dHT3dsDTygMNLMJ00oDh3fa6wNb9UM7udh_DUZWIbWjLYBnjuA/exec';
  const LAB_CACHE_KEY = 'fms_lab_test_master_cache_v1';
  const LAB_SUBMITTED_CACHE_KEY = 'fms_lab_test_submitted_records_v1';
  const LAB_QUEUE_LS_KEY = 'fms_lab_test_pending_queue_v1';
  const LAB_IDB_NAME = 'FMS_LabTest_DB';
  const LAB_IDB_STORE = 'queue';
  const MAX_ATTACHMENTS_PER_TEST = 5;
  const LIVE_POLL_INTERVAL_MS = 4000;

  // ---------- Shell UI (Profile, Notifications, Topbar, Toast) ----------
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window._labToastTimer);
    window._labToastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function initShellUI() {
    const username = (localStorage.getItem('nimbus_username') || 'Inspector').trim();
    const parts = username.split(/\s+/).filter(Boolean);
    const initials = parts.length > 1
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : username.slice(0, 2).toUpperCase();

    const userAvatarText = document.getElementById('userAvatarText');
    const profileUserName = document.getElementById('profileUserName');
    const profileAvatarText = document.getElementById('profileAvatarText');
    const profileAppVer = document.getElementById('profileAppVer');
    if (userAvatarText) userAvatarText.textContent = initials;
    if (profileUserName) profileUserName.textContent = username;
    if (profileAvatarText) profileAvatarText.textContent = initials;
    if (profileAppVer) {
      profileAppVer.textContent = 'v' + (localStorage.getItem('fms_installed_version') || '1.4.4');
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
    const profileLogoutBtn = document.getElementById('profileLogoutBtn');

    function closeNotif() {
      notifSheet?.classList.remove('open');
      notifOverlay?.classList.remove('open');
    }
    function closeProfile() {
      profileSheet?.classList.remove('open');
      profileOverlay?.classList.remove('open');
    }
    function openNotif() {
      closeProfile();
      notifSheet?.classList.add('open');
      notifOverlay?.classList.add('open');
    }
    function openProfile() {
      closeNotif();
      profileSheet?.classList.add('open');
      profileOverlay?.classList.add('open');
    }

    bellBtn?.addEventListener('click', openNotif);
    notifCloseBtn?.addEventListener('click', closeNotif);
    notifOverlay?.addEventListener('click', closeNotif);

    avatarBtn?.addEventListener('click', openProfile);
    profileCloseBtn?.addEventListener('click', closeProfile);
    profileOverlay?.addEventListener('click', closeProfile);

    profileLogoutBtn?.addEventListener('click', () => {
      if (typeof window.fmsSignOut === 'function') {
        window.fmsSignOut();
        return;
      }
      if (confirm('Are you sure you want to sign out?')) {
        localStorage.removeItem('nimbus_logged_in');
        localStorage.removeItem('nimbus_username');
        window.location.replace('login.html?locked=1');
      }
    });
  }

  // ---------- IndexedDB Async Queue ----------
  let idbPromise = null;
  function openLabIdb() {
    if (idbPromise) return idbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);

    idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(LAB_IDB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(LAB_IDB_STORE)) {
            db.createObjectStore(LAB_IDB_STORE, { keyPath: 'submissionId' });
          }
        };
        req.onsuccess = (ev) => resolve(ev.target.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
    return idbPromise;
  }

  function getLsQueue() {
    try {
      const raw = localStorage.getItem(LAB_QUEUE_LS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveLsQueue(items) {
    try {
      localStorage.setItem(LAB_QUEUE_LS_KEY, JSON.stringify(items));
      return true;
    } catch (e) {
      return false;
    }
  }

  async function enqueueSubmissionPayload(payload) {
    if (payload && payload.submissionId) {
      knownQueuedIds.add(payload.submissionId);
    }
    const db = await openLabIdb();
    if (db) {
      const saved = await new Promise((resolve) => {
        try {
          const tx = db.transaction([LAB_IDB_STORE], 'readwrite');
          tx.objectStore(LAB_IDB_STORE).put(payload);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (e) {
          resolve(false);
        }
      });
      if (saved) return true;
    }

    const q = getLsQueue();
    q.push(payload);
    if (!saveLsQueue(q)) {
      const light = {
        ...payload,
        tests: (payload.tests || []).map(t => ({ ...t, attachments: [] }))
      };
      q[q.length - 1] = light;
      return saveLsQueue(q);
    }
    return true;
  }

  async function getAllQueuedPayloads() {
    const db = await openLabIdb();
    const fromIdb = db ? await new Promise((resolve) => {
      try {
        const tx = db.transaction([LAB_IDB_STORE], 'readonly');
        const req = tx.objectStore(LAB_IDB_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch (e) {
        resolve([]);
      }
    }) : [];

    const fromLs = getLsQueue();
    if (fromLs.length === 0) return fromIdb;

    const seen = new Set(fromIdb.map(i => i.submissionId));
    const merged = fromIdb.slice();
    fromLs.forEach(item => {
      if (item && !seen.has(item.submissionId)) {
        merged.push(item);
      }
    });
    merged.forEach(item => {
      if (item && item.submissionId) knownQueuedIds.add(item.submissionId);
      if (item && item.submissionId && Array.isArray(item.tests)) {
        const firstWithAtt = item.tests.find(t => Array.isArray(t.attachments) && t.attachments.length > 0);
        if (firstWithAtt && !localPhotoPreviews.has(item.submissionId)) {
          const imgs = firstWithAtt.attachments.map(a => a && a.base64).filter(Boolean);
          if (imgs.length > 0) localPhotoPreviews.set(item.submissionId, imgs);
        }
      }
    });
    return merged;
  }

  async function removeQueuedPayload(submissionId) {
    knownQueuedIds.delete(submissionId);
    const db = await openLabIdb();
    if (db) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction([LAB_IDB_STORE], 'readwrite');
          tx.objectStore(LAB_IDB_STORE).delete(submissionId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    }

    const lsQ = getLsQueue();
    if (lsQ.length > 0) {
      saveLsQueue(lsQ.filter(i => i && i.submissionId !== submissionId));
    }
  }

  // ---------- DOM References ----------
  const formEl = document.getElementById('labTestForm');
  const quickSyncBtn = document.getElementById('labQuickSyncBtn');
  const resetBtn = document.getElementById('labResetBtn');
  const typeBtns = Array.from(document.querySelectorAll('#labTypeGroup .lab-type-btn'));
  const typeHiddenInput = document.getElementById('lab_type');

  const buyerDropdown = document.getElementById('labBuyerDropdown');
  const buyerTrigger = document.getElementById('labBuyerTrigger');
  const buyerText = document.getElementById('labBuyerText');
  const buyerSearch = document.getElementById('labBuyerSearch');
  const buyerList = document.getElementById('labBuyerList');
  const buyerHiddenInput = document.getElementById('lab_buyer');

  const materialDropdown = document.getElementById('labMaterialDropdown');
  const materialTrigger = document.getElementById('labMaterialTrigger');
  const materialText = document.getElementById('labMaterialText');
  const materialSearch = document.getElementById('labMaterialSearch');
  const materialList = document.getElementById('labMaterialList');
  const materialHiddenInput = document.getElementById('lab_materials');

  const inhouseInput = document.getElementById('lab_inhouse_date');
  const inhouseDisplay = document.getElementById('lab_inhouse_date_display');
  const inhouseLabel = document.getElementById('lab_inhouse_date_label');
  const etdInput = document.getElementById('lab_etd');
  const etdDisplay = document.getElementById('lab_etd_display');
  const invoiceInput = document.getElementById('lab_invoice_no');
  const testingDateInput = document.getElementById('lab_testing_date');
  const testingDateDisplay = document.getElementById('lab_testing_date_display');
  const testingDateLabel = document.getElementById('lab_testing_date_label');

  const testsListEl = document.getElementById('labTestsList');
  const testCountNumEl = document.getElementById('labTestCountNum');
  const progressBadgeEl = document.getElementById('labProgressBadge');
  const overallPillEl = document.getElementById('labOverallPill');
  const profileSyncBtn = document.getElementById('labProfileSyncBtn');

  // ---------- State ----------
  let masterRows = [];
  let submittedRecords = [];
  let selectedType = '';
  let selectedBuyer = '';
  let selectedMaterials = '';
  let selectedInhouseDate = '';
  let selectedEtd = '';
  let selectedInvoiceNo = '';
  let selectedTestingDate = '';
  let activeTests = [];
  let draftStates = {}; // key -> { result: '', buyerComments: '', attachments: [] }
  let pendingSyncIds = new Set(); // Only submissions actively queued or uploading
  let knownQueuedIds = new Set(); // Mirrors IDB + LS queued submissionIds for sync uniqueness checks
  const localPhotoPreviews = new Map(); // submissionId -> base64[] for instant in-app preview before Drive URLs sync
  let isFlushingQueue = false;
  let flushRequestedAgain = false;
  let isSyncingRemote = false;
  let livePollTimer = null;
  let syncGeneration = 0;

  function norm(val) {
    return String(val || '').trim().toUpperCase().replace(/\s+/g, ' ');
  }

  function normSl(slNo) {
    const raw = String(slNo === undefined || slNo === null ? '' : slNo).trim();
    if (!raw) return '';
    const num = Number(raw);
    return Number.isFinite(num) ? String(num) : norm(raw);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDDMMYYYY(isoStr) {
    if (!isoStr || typeof isoStr !== 'string') return '';
    const m = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function normalizeSheetDateToIso(rawVal, formattedVal) {
    const candidates = [rawVal, formattedVal];
    for (const c of candidates) {
      if (c === undefined || c === null) continue;
      const s = String(c).trim();
      if (!s) continue;

      const gvizDate = s.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})/);
      if (gvizDate) {
        const y = gvizDate[1];
        const m = String(Number(gvizDate[2]) + 1).padStart(2, '0');
        const d = String(Number(gvizDate[3])).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }

      const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

      const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    return '';
  }

  function makeRecordKey(type, buyer, materials, etdIso, slNo, testingDetails, inhouseIso, testingDateIso) {
    const slKey = normSl(slNo) || norm(testingDetails);
    const tdPart = String(testingDateIso || '').trim();
    if (tdPart) {
      return ['TD', norm(type), norm(buyer), norm(materials), tdPart, slKey].join('|');
    }
    const inhousePart = String(inhouseIso || '').trim();
    const base = [norm(type), norm(buyer), norm(materials), String(etdIso || '').trim(), slKey];
    if (inhousePart) base.push(inhousePart);
    return base.join('|');
  }

  function getTestKey(test, idx) {
    return `${normSl(test.slNo) || idx}__${idx}`;
  }

  function getUsedSubmissionIds() {
    const used = new Set();
    const addId = (id) => {
      const clean = norm(id);
      if (clean) used.add(clean);
    };
    submittedRecords.forEach(r => addId(r && r.submissionId));
    pendingSyncIds.forEach(addId);
    knownQueuedIds.forEach(addId);
    getLsQueue().forEach(item => addId(item && item.submissionId));
    return used;
  }

  function generateUniqueSubmissionId() {
    const used = getUsedSubmissionIds();

    for (let attempt = 0; attempt < 250; attempt++) {
      const candidate = `LTR-${Math.floor(1000 + Math.random() * 9000)}`;
      if (!used.has(norm(candidate))) return candidate;
    }

    const start = Math.floor(Math.random() * 9000);
    for (let offset = 0; offset < 9000; offset++) {
      const num = 1000 + ((start + offset) % 9000);
      const candidate = `LTR-${num}`;
      if (!used.has(norm(candidate))) return candidate;
    }

    let ext = 10000 + Math.floor(Math.random() * 90000);
    while (used.has(norm(`LTR-${ext}`))) {
      ext++;
    }
    return `LTR-${ext}`;
  }

  function getOrInitDraft(key) {
    if (!draftStates[key]) {
      draftStates[key] = {
        result: '',
        buyerComments: '',
        attachments: []
      };
    }
    return draftStates[key];
  }

  // ---------- Instant Local Cache (0ms Boot) ----------
  function loadCachedMasterRows() {
    try {
      const cached = localStorage.getItem(LAB_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          masterRows = parsed;
        }
      }
    } catch (e) {}

    if (masterRows.length === 0 && Array.isArray(window.BUNDLED_LAB_TEST_DATA)) {
      masterRows = window.BUNDLED_LAB_TEST_DATA.slice();
    }
  }

  function loadCachedSubmittedRecords() {
    try {
      const raw = localStorage.getItem(LAB_SUBMITTED_CACHE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      submittedRecords = Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      submittedRecords = [];
    }
  }

  function saveSubmittedRecordsCache() {
    try {
      localStorage.setItem(LAB_SUBMITTED_CACHE_KEY, JSON.stringify(submittedRecords));
    } catch (e) {}
  }

  function upsertSubmittedRecord(rec) {
    const key = makeRecordKey(rec.type, rec.buyer, rec.materials, rec.etd, rec.slNo, rec.testingDetails, rec.materialInhouseDate, rec.testingDate);
    const idx = submittedRecords.findIndex(r =>
      makeRecordKey(r.type, r.buyer, r.materials, r.etd, r.slNo, r.testingDetails, r.materialInhouseDate, r.testingDate) === key
    );
    if (idx >= 0) {
      submittedRecords[idx] = { ...submittedRecords[idx], ...rec };
    } else {
      submittedRecords.push(rec);
    }
    saveSubmittedRecordsCache();
  }

  function findSubmittedRecordForTest(test) {
    if (!selectedBuyer || !selectedMaterials || !selectedTestingDate) return null;
    const bNorm = norm(selectedBuyer);
    const mNorm = norm(selectedMaterials);
    const targetSl = normSl(test.slNo);
    const targetDetails = norm(test.testingDetails);

    return submittedRecords.find(r => {
      if (norm(r.buyer) !== bNorm || norm(r.materials) !== mNorm) return false;
      const rTd = String(r.testingDate || '').trim();
      if (!rTd || rTd !== selectedTestingDate) return false;
      const rSl = normSl(r.slNo);
      if (targetSl && rSl) return targetSl === rSl;
      return norm(r.testingDetails) === targetDetails;
    }) || null;
  }

  function findLatestSubmissionHintForTest(test) {
    if (!selectedBuyer || !selectedMaterials) return null;
    const bNorm = norm(selectedBuyer);
    const mNorm = norm(selectedMaterials);
    const targetSl = normSl(test.slNo);
    const targetDetails = norm(test.testingDetails);

    const matches = submittedRecords.filter(r => {
      if (norm(r.buyer) !== bNorm || norm(r.materials) !== mNorm) return false;
      const rSl = normSl(r.slNo);
      if (targetSl && rSl) return targetSl === rSl;
      return norm(r.testingDetails) === targetDetails;
    });
    if (matches.length === 0) return null;
    matches.sort((a, b) => String(b.testingDate || b.materialInhouseDate || b.etd || '').localeCompare(String(a.testingDate || a.materialInhouseDate || a.etd || '')));
    return matches[0];
  }

  // ---------- Live Database Sync (WebApp no-cache + fast gviz) ----------
  async function fetchGvizRows(sheetName) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const url = `https://docs.google.com/spreadsheets/d/${LAB_SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}&_t=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);/);
    if (!match || !match[1]) throw new Error('Invalid gviz response');
    return JSON.parse(match[1]);
  }

  async function fetchWebAppLiveData(onlySubmitted = true) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9000);
    const sep = LAB_WEB_APP_URL.includes('?') ? '&' : '?';
    const url = `${LAB_WEB_APP_URL}${sep}${onlySubmitted ? 'only=submitted&' : ''}_t=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }

  function parseMasterGvizJson(json) {
    const rows = [];
    if (json.table && Array.isArray(json.table.rows)) {
      json.table.rows.forEach((r, idx) => {
        const c = r.c || [];
        const cellVal = (i) => {
          if (!c[i]) return '';
          if (c[i].v !== null && c[i].v !== undefined) return String(c[i].v).trim();
          if (c[i].f !== null && c[i].f !== undefined) return String(c[i].f).trim();
          return '';
        };
        const rawSl = cellVal(0);
        const buyer = cellVal(1);
        const testingDetails = cellVal(2);
        const testType = cellVal(3);
        const testingStandard = cellVal(4);
        const materials = cellVal(5);
        const type = cellVal(6);
        if (!buyer && !testingDetails) return;
        if (norm(buyer) === 'BUYER' && norm(type) === 'TYPE') return;

        const parsedSl = Number(rawSl);
        rows.push({
          slNo: Number.isFinite(parsedSl) && rawSl !== '' ? parsedSl : (idx + 1),
          buyer,
          testingDetails,
          testType,
          testingStandard,
          materials,
          type
        });
      });
    }
    return rows;
  }

  function parseSubmittedGvizJson(json) {
    if (!json.table) return [];
    const cols = Array.isArray(json.table.cols) ? json.table.cols : [];
    const colNames = cols.map(col => norm(col && col.label ? col.label : ''));
    const findCol = (name, fallbackIdx) => {
      const i = colNames.indexOf(norm(name));
      return i >= 0 ? i : fallbackIdx;
    };

    const idxSubId = findCol('Submission ID', 0);
    const idxType = findCol('Type', 1);
    const idxBuyer = findCol('Buyer', 2);
    const idxMaterials = findCol('Materials', 3);
    const idxSlNo = findCol('SL No.', 4);
    const idxTestType = findCol('Test Type', 5);
    const idxDetails = findCol('Testing Details', 6);
    const idxStandard = findCol('Testing Standard', 7);
    const idxResult = findCol('Result (Pass/Fail)', 8);
    const idxEtd = findCol('ETD', 10);
    const idxComments = findCol('Buyer Comments', 11);
    const idxAttachment = findCol('Attachment', 12);
    const idxSubmittedBy = findCol('Submitted By', 13);
    const idxTimestamp = findCol('Timestamp', 14);
    const idxInhouseDate = findCol('Material Inhouse Date', 15);
    const idxInvoiceNo = findCol('Invoice No.', 16);
    const idxTestingDate = colNames.indexOf(norm('Testing Date'));

    const sheetRows = [];
    const rows = Array.isArray(json.table.rows) ? json.table.rows : [];
    rows.forEach(r => {
      const c = r.c || [];
      const getStr = (idx) => {
        if (idx < 0 || idx >= c.length || !c[idx]) return '';
        if (c[idx].f !== null && c[idx].f !== undefined && String(c[idx].f).trim() !== '') {
          return String(c[idx].f).trim();
        }
        if (c[idx].v !== null && c[idx].v !== undefined) {
          return String(c[idx].v).trim();
        }
        return '';
      };
      const getRaw = (idx) => (idx >= 0 && idx < c.length && c[idx] ? c[idx].v : '');
      const getFmt = (idx) => (idx >= 0 && idx < c.length && c[idx] ? c[idx].f : '');

      const subId = getStr(idxSubId);
      const type = getStr(idxType);
      const buyer = getStr(idxBuyer);
      const materials = getStr(idxMaterials);
      const testingDetails = getStr(idxDetails);
      const result = getStr(idxResult);

      // Ignore empty rows or unparsed header row (when sheet has 0 data rows)
      if (!type || !buyer || !materials || !result) return;
      if (norm(subId) === 'SUBMISSION ID' || (norm(type) === 'TYPE' && norm(buyer) === 'BUYER')) return;

      const etdIso = normalizeSheetDateToIso(getRaw(idxEtd), getFmt(idxEtd));
      const inhouseIso = normalizeSheetDateToIso(getRaw(idxInhouseDate), getFmt(idxInhouseDate));
      const invoiceNo = getStr(idxInvoiceNo);
      const testingDateIso = idxTestingDate >= 0 ? normalizeSheetDateToIso(getRaw(idxTestingDate), getFmt(idxTestingDate)) : '';
      const attText = getStr(idxAttachment);
      const attUrls = attText
        ? attText.split(/\r?\n/).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s))
        : [];

      sheetRows.push({
        submissionId: subId,
        type,
        buyer,
        materials,
        slNo: getStr(idxSlNo),
        testType: getStr(idxTestType),
        testingDetails,
        testingStandard: getStr(idxStandard),
        result: norm(result) === 'FAIL' ? 'Fail' : 'Pass',
        etd: etdIso,
        materialInhouseDate: inhouseIso,
        invoiceNo,
        testingDate: testingDateIso,
        buyerComments: getStr(idxComments),
        attachmentUrls: attUrls,
        attachmentCount: attUrls.length,
        submittedBy: getStr(idxSubmittedBy),
        timestampDisplay: getStr(idxTimestamp),
        syncStatus: 'synced'
      });
    });

    return sheetRows;
  }

  function parseSubmittedWebAppArray(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    arr.forEach(r => {
      if (!r) return;
      const type = String(r.type || '').trim();
      const buyer = String(r.buyer || '').trim();
      const materials = String(r.materials || '').trim();
      const result = String(r.result || '').trim();
      if (!type || !buyer || !materials || !result) return;

      const etdIso = normalizeSheetDateToIso(r.etd, r.etd);
      const inhouseIso = normalizeSheetDateToIso(r.materialInhouseDate, r.materialInhouseDate);
      const invoiceNo = String(r.invoiceNo || '').trim();
      const testingDateIso = normalizeSheetDateToIso(r.testingDate, r.testingDate);
      const attText = String(r.attachment || '').trim();
      const attUrls = attText
        ? attText.split(/\r?\n/).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s))
        : [];

      out.push({
        submissionId: String(r.submissionId || '').trim(),
        type,
        buyer,
        materials,
        slNo: String(r.slNo !== undefined && r.slNo !== null ? r.slNo : '').trim(),
        testType: String(r.testType || '').trim(),
        testingDetails: String(r.testingDetails || '').trim(),
        testingStandard: String(r.testingStandard || '').trim(),
        result: norm(result) === 'FAIL' ? 'Fail' : 'Pass',
        etd: etdIso,
        materialInhouseDate: inhouseIso,
        invoiceNo,
        testingDate: testingDateIso,
        buyerComments: String(r.buyerComments || '').trim(),
        attachmentUrls: attUrls,
        attachmentCount: attUrls.length,
        submittedBy: String(r.submittedBy || '').trim(),
        timestampDisplay: String(r.timestamp || '').trim(),
        syncStatus: 'synced'
      });
    });
    return out;
  }

  function submittedSignature(list) {
    return list
      .map(r => makeRecordKey(r.type, r.buyer, r.materials, r.etd, r.slNo, r.testingDetails, r.materialInhouseDate, r.testingDate) + ':' + (r.submissionId || '') + ':' + (r.result || '') + ':' + (r.attachmentCount || 0) + ':' + (r.buyerComments || '') + ':' + (r.invoiceNo || '') + ':' + (r.testingDate || ''))
      .sort()
      .join(';');
  }

  async function reconcileSubmittedRecords(remoteRows, genSnapshot) {
    // Discard stale responses if a newer submission or sync happened while request was in flight
    if (genSnapshot < syncGeneration) return false;

    const queuedItems = await getAllQueuedPayloads();
    if (genSnapshot < syncGeneration) return false;

    const queuedSubIds = new Set(queuedItems.map(q => q.submissionId).filter(Boolean));
    const remoteKeys = new Set(
      remoteRows.map(r => makeRecordKey(r.type, r.buyer, r.materials, r.etd, r.slNo, r.testingDetails, r.materialInhouseDate, r.testingDate))
    );

    // STRICT LIVE LINK: Only keep local items genuinely waiting in offline/in-flight queue.
    // Once uploaded to remote, remote IS the single source of truth — deleted rows vanish immediately!
    const keptPending = submittedRecords.filter(r => {
      const k = makeRecordKey(r.type, r.buyer, r.materials, r.etd, r.slNo, r.testingDetails, r.materialInhouseDate, r.testingDate);
      if (remoteKeys.has(k)) return false;
      return queuedSubIds.has(r.submissionId) || pendingSyncIds.has(r.submissionId);
    });

    const merged = [...remoteRows, ...keptPending];
    remoteRows.forEach(r => {
      if (r && r.submissionId && Array.isArray(r.attachmentUrls) && r.attachmentUrls.length > 0) {
        localPhotoPreviews.delete(r.submissionId);
      }
    });
    const changed = submittedSignature(submittedRecords) !== submittedSignature(merged);
    submittedRecords = merged;
    saveSubmittedRecordsCache();

    if (changed && selectedBuyer && selectedMaterials) {
      renderRecentEtds();
      renderTestsList();
    }
    return true;
  }

  async function syncMasterDataFromSheet() {
    if (!navigator.onLine) {
      return false;
    }

    try {
      const json = await fetchGvizRows(LAB_MASTER_SHEET);
      const rows = parseMasterGvizJson(json);
      if (rows.length > 0) {
        const prevSig = `${masterRows.length}:${masterRows[0]?.slNo || ''}:${masterRows[masterRows.length - 1]?.slNo || ''}`;
        const nextSig = `${rows.length}:${rows[0]?.slNo || ''}:${rows[rows.length - 1]?.slNo || ''}`;
        masterRows = rows;
        try {
          localStorage.setItem(LAB_CACHE_KEY, JSON.stringify(rows));
        } catch (e) {}
        if (prevSig !== nextSig) {
          refreshCascadingOptionsAfterSync();
        }
        return true;
      }
    } catch (err) {}
    return false;
  }

  async function syncSubmittedLive() {
    if (!navigator.onLine) return false;
    const genSnapshot = syncGeneration;

    // 1. Authoritative uncached live WebApp GET (immediately reflects deletions in Google Sheet)
    try {
      const res = await fetchWebAppLiveData(true);
      if (res && res.success && Array.isArray(res.submittedData)) {
        const remoteRows = parseSubmittedWebAppArray(res.submittedData);
        await reconcileSubmittedRecords(remoteRows, genSnapshot);
        return true;
      }
    } catch (e) {}

    // 2. Fallback to gviz if WebApp unreachable
    try {
      const json = await fetchGvizRows(LAB_SUBMITTED_SHEET);
      const remoteRows = parseSubmittedGvizJson(json);
      await reconcileSubmittedRecords(remoteRows, genSnapshot);
      return true;
    } catch (e2) {}

    return false;
  }

  async function refreshAllFromDatabase(showFeedback = false) {
    if (!navigator.onLine) {
      if (showFeedback) showToast('Offline — using local Database');
      return;
    }
    if (isSyncingRemote) return;
    isSyncingRemote = true;

    try {
      await Promise.all([
        syncMasterDataFromSheet(),
        syncSubmittedLive()
      ]);
      if (showFeedback) {
        showToast('Database refreshed!');
      }
    } finally {
      isSyncingRemote = false;
    }
  }

  function startLivePolling() {
    if (livePollTimer) clearInterval(livePollTimer);
    livePollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine && !isSyncingRemote && pendingSyncIds.size === 0) {
        syncSubmittedLive();
      }
    }, LIVE_POLL_INTERVAL_MS);
  }

  function refreshCascadingOptionsAfterSync() {
    populateBuyers();
    if (selectedBuyer) {
      populateMaterials();
      if (selectedMaterials) {
        loadMatchingTests();
        renderRecentEtds();
        renderTestsList();
      }
    }
  }

  // ---------- Dropdown Helpers ----------
  function closeAllDropdowns(except = null) {
    if (buyerDropdown && buyerDropdown !== except) buyerDropdown.classList.remove('open');
    if (materialDropdown && materialDropdown !== except) materialDropdown.classList.remove('open');
  }

  document.addEventListener('click', (e) => {
    if (
      (buyerDropdown && buyerDropdown.contains(e.target)) ||
      (materialDropdown && materialDropdown.contains(e.target))
    ) {
      return;
    }
    closeAllDropdowns();
  });

  function getUniqueBuyersForType() {
    const map = new Map();
    masterRows.forEach(r => {
      if (r.buyer) {
        const key = norm(r.buyer);
        if (!map.has(key)) map.set(key, r.buyer.trim());
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }

  function getUniqueMaterials(buyerVal) {
    const map = new Map();
    const bNorm = norm(buyerVal);
    masterRows.forEach(r => {
      if (norm(r.buyer) === bNorm && r.materials) {
        const key = norm(r.materials);
        if (!map.has(key)) map.set(key, r.materials.trim());
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }

  function populateBuyers() {
    if (!buyerList) return;
    const buyers = getUniqueBuyersForType();
    buyerList.innerHTML = '';

    if (buyers.length === 0) {
      buyerList.innerHTML = '<li class="dropdown-item disabled">No buyers found</li>';
      return;
    }

    buyers.forEach(buyer => {
      const li = document.createElement('li');
      li.className = 'dropdown-item';
      li.dataset.value = buyer;

      const count = masterRows.filter(
        r => norm(r.buyer) === norm(buyer)
      ).length;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = buyer;
      const metaSpan = document.createElement('span');
      metaSpan.style.fontSize = '10.5px';
      metaSpan.style.color = '#0d5c3a';
      metaSpan.textContent = `${count} tests`;

      li.appendChild(nameSpan);
      li.appendChild(metaSpan);
      li.addEventListener('click', () => selectBuyer(buyer));
      buyerList.appendChild(li);
    });

    filterDropdownList(buyerList, buyerSearch ? buyerSearch.value : '');
  }

  function populateMaterials() {
    if (!materialList) return;
    const mats = getUniqueMaterials(selectedBuyer);
    materialList.innerHTML = '';

    if (mats.length === 0) {
      materialList.innerHTML = '<li class="dropdown-item disabled">No materials found for this buyer</li>';
      return;
    }

    mats.forEach(mat => {
      const li = document.createElement('li');
      li.className = 'dropdown-item';
      li.dataset.value = mat;

      const count = masterRows.filter(
        r => norm(r.buyer) === norm(selectedBuyer) &&
             norm(r.materials) === norm(mat)
      ).length;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = mat;
      const metaSpan = document.createElement('span');
      metaSpan.style.fontSize = '10.5px';
      metaSpan.style.color = '#0d5c3a';
      metaSpan.textContent = `${count} tests`;

      li.appendChild(nameSpan);
      li.appendChild(metaSpan);
      li.addEventListener('click', () => selectMaterials(mat));
      materialList.appendChild(li);
    });

    filterDropdownList(materialList, materialSearch ? materialSearch.value : '');
  }

  function filterDropdownList(listEl, term) {
    if (!listEl) return;
    const q = String(term || '').trim().toLowerCase();
    const items = listEl.querySelectorAll('.dropdown-item:not(.disabled)');
    items.forEach(item => {
      item.style.display = item.textContent.toLowerCase().includes(q) ? 'flex' : 'none';
    });
  }

  // ---------- Material Inhouse Date, ETD & Invoice Handling ----------
  function syncTopInhouseDisplay() {
    if (!inhouseInput || !inhouseDisplay) return;
    selectedInhouseDate = inhouseInput.value || '';
    inhouseInput.classList.remove('is-missing-field');
    if (inhouseLabel) {
      inhouseLabel.style.color = selectedInhouseDate ? '#0d5c3a' : '#b91c1c';
    }
    const formatted = formatDDMMYYYY(selectedInhouseDate);
    if (formatted) {
      inhouseDisplay.textContent = formatted;
      inhouseDisplay.classList.add('has-value');
    } else {
      inhouseDisplay.textContent = 'DD/MM/YYYY';
      inhouseDisplay.classList.remove('has-value');
    }
    if (selectedBuyer && selectedMaterials) {
      renderTestsList();
    }
  }

  if (inhouseInput) {
    inhouseInput.addEventListener('input', syncTopInhouseDisplay);
    inhouseInput.addEventListener('change', syncTopInhouseDisplay);
  }

  if (invoiceInput) {
    invoiceInput.addEventListener('input', () => {
      selectedInvoiceNo = (invoiceInput.value || '').trim();
      invoiceInput.classList.remove('is-missing-field');
    });
    invoiceInput.addEventListener('change', () => {
      selectedInvoiceNo = (invoiceInput.value || '').trim();
      invoiceInput.classList.remove('is-missing-field');
    });
  }

  function syncTopTestingDateDisplay() {
    if (!testingDateInput) return;
    selectedTestingDate = testingDateInput.value || '';
    testingDateInput.classList.remove('is-missing-field');
    if (testingDateLabel) {
      testingDateLabel.style.color = selectedTestingDate ? '#0d5c3a' : '#b91c1c';
    }
    if (testingDateDisplay) {
      const formatted = formatDDMMYYYY(selectedTestingDate);
      if (formatted) {
        testingDateDisplay.textContent = formatted;
        testingDateDisplay.classList.add('has-value');
      } else {
        testingDateDisplay.textContent = 'DD/MM/YYYY';
        testingDateDisplay.classList.remove('has-value');
      }
    }
    if (selectedBuyer && selectedMaterials) {
      renderTestsList();
    }
  }

  if (testingDateInput) {
    testingDateInput.addEventListener('input', syncTopTestingDateDisplay);
    testingDateInput.addEventListener('change', syncTopTestingDateDisplay);
  }

  function syncTopEtdDisplay() {
    if (!etdInput || !etdDisplay) return;
    selectedEtd = etdInput.value || '';
    etdInput.classList.remove('is-missing-field');
    const formatted = formatDDMMYYYY(selectedEtd);
    if (formatted) {
      etdDisplay.textContent = formatted;
      etdDisplay.classList.add('has-value');
    } else {
      etdDisplay.textContent = 'DD/MM/YYYY';
      etdDisplay.classList.remove('has-value');
    }
    renderRecentEtds();
    if (selectedBuyer && selectedMaterials) {
      renderTestsList();
    }
  }

  function renderRecentEtds() {
    // Removed per user request (Recent ETD chips are no longer shown)
  }

  if (etdInput) {
    etdInput.addEventListener('input', syncTopEtdDisplay);
    etdInput.addEventListener('change', syncTopEtdDisplay);
  }

  // ---------- Cascading Selection Handlers ----------
  function selectType(typeVal) {
    // Lab Type (Internal / External) is selected normally for saving;
    // it does NOT filter Buyers, Materials, or Lab Tests and keeps current selections intact.
    selectedType = typeVal;
    if (typeHiddenInput) typeHiddenInput.value = typeVal;

    typeBtns.forEach(btn => {
      const active = btn.dataset.type === typeVal;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function selectBuyer(buyerVal) {
    selectedBuyer = buyerVal;
    if (buyerHiddenInput) buyerHiddenInput.value = buyerVal;
    if (buyerText) buyerText.textContent = buyerVal;
    if (buyerTrigger) buyerTrigger.classList.add('has-value');

    selectedMaterials = '';
    if (materialHiddenInput) materialHiddenInput.value = '';
    if (materialSearch) materialSearch.value = '';

    if (materialTrigger) {
      materialTrigger.classList.remove('is-disabled', 'has-value');
    }
    if (materialText) materialText.textContent = 'Select Materials...';
    populateMaterials();

    closeAllDropdowns();
    activeTests = [];
    draftStates = {};
    renderRecentEtds();
    renderTestsList('Select <strong>Materials</strong> above to load applicable lab tests.');
  }

  function selectMaterials(materialVal) {
    selectedMaterials = materialVal;
    if (materialHiddenInput) materialHiddenInput.value = materialVal;
    if (materialText) materialText.textContent = materialVal;
    if (materialTrigger) materialTrigger.classList.add('has-value');

    closeAllDropdowns();
    draftStates = {};
    loadMatchingTests();
    renderRecentEtds();
    renderTestsList();
  }

  typeBtns.forEach(btn => {
    btn.addEventListener('click', () => selectType(btn.dataset.type));
  });

  if (buyerTrigger) {
    buyerTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAllDropdowns(buyerDropdown);
      buyerDropdown.classList.toggle('open');
      if (buyerDropdown.classList.contains('open') && buyerSearch) {
        setTimeout(() => buyerSearch.focus(), 50);
      }
    });
  }

  if (materialTrigger) {
    materialTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!selectedBuyer) {
        showToast('Please select Buyer first');
        return;
      }
      closeAllDropdowns(materialDropdown);
      materialDropdown.classList.toggle('open');
      if (materialDropdown.classList.contains('open') && materialSearch) {
        setTimeout(() => materialSearch.focus(), 50);
      }
    });
  }

  if (buyerSearch) {
    buyerSearch.addEventListener('input', () => filterDropdownList(buyerList, buyerSearch.value));
  }
  if (materialSearch) {
    materialSearch.addEventListener('input', () => filterDropdownList(materialList, materialSearch.value));
  }

  // ---------- Test List Loading & Rendering ----------
  function loadMatchingTests() {
    const bNorm = norm(selectedBuyer);
    const mNorm = norm(selectedMaterials);

    activeTests = masterRows
      .filter(r => norm(r.buyer) === bNorm && norm(r.materials) === mNorm)
      .sort((a, b) => (Number(a.slNo) || 0) - (Number(b.slNo) || 0));
  }

  function updateSummaryBadges() {
    const total = activeTests.length;
    let submittedCount = 0;

    if (total > 0 && selectedTestingDate) {
      activeTests.forEach(t => {
        if (findSubmittedRecordForTest(t)) submittedCount++;
      });
    }

    const remaining = Math.max(0, total - submittedCount);

    if (testCountNumEl) testCountNumEl.textContent = String(total);
    if (progressBadgeEl) progressBadgeEl.textContent = `${submittedCount} / ${total} Done`;

    if (overallPillEl) {
      overallPillEl.hidden = total === 0;
      if (total > 0) {
        overallPillEl.textContent = remaining === 0 ? 'All Submitted' : `${remaining} Remaining`;
      }
    }
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const maxDim = 1024;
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

          const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
          const approxBytes = Math.round((dataUrl.length * 3) / 4);
          resolve({
            id: 'att_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            name: (file.name || 'lab_photo.jpg').replace(/\.[^.]+$/, '') + '.jpg',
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

  function renderCardAttachments(gridEl, key) {
    if (!gridEl) return;
    const draft = getOrInitDraft(key);
    gridEl.innerHTML = '';

    if (draft.attachments.length === 0) {
      gridEl.hidden = true;
      return;
    }

    gridEl.hidden = false;
    draft.attachments.forEach((att, attIdx) => {
      const item = document.createElement('div');
      item.className = 'lab-attach-item';
      item.innerHTML = `
        <img src="${att.base64}" alt="${escapeHtml(att.name)}">
        <button type="button" class="lab-attach-remove" aria-label="Remove photo">&times;</button>
        <div class="lab-attach-meta">${escapeHtml(att.sizeKb + ' KB')}</div>
      `;
      item.querySelector('.lab-attach-remove').addEventListener('click', () => {
        draft.attachments.splice(attIdx, 1);
        renderCardAttachments(gridEl, key);
      });
      item.querySelector('img').addEventListener('click', () => {
        if (window.LabPhotoViewer) {
          window.LabPhotoViewer.open({
            photos: draft.attachments.map(a => a && a.base64).filter(Boolean),
            index: attIdx,
            title: 'Selected Photo',
            subtitle: att.name || ''
          });
        }
      });
      gridEl.appendChild(item);
    });
  }

  async function handleCardFileSelection(fileList, key, gridEl) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const draft = getOrInitDraft(key);
    const remainingSlots = MAX_ATTACHMENTS_PER_TEST - draft.attachments.length;
    if (remainingSlots <= 0) {
      showToast(`Maximum ${MAX_ATTACHMENTS_PER_TEST} photos per test`);
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      showToast(`Added ${remainingSlots} photo(s) (max ${MAX_ATTACHMENTS_PER_TEST} per test)`);
    }

    for (const file of toProcess) {
      if (!file.type || !file.type.startsWith('image/')) {
        showToast(`Skipped "${file.name}" — images only`);
        continue;
      }
      try {
        const compressed = await compressImageFile(file);
        draft.attachments.push(compressed);
      } catch (err) {
        showToast(`Could not load "${file.name}"`);
      }
    }

    renderCardAttachments(gridEl, key);
  }

  function buildSubmittedSummaryHtml(sub) {
    const isPass = norm(sub.result) === 'PASS';
    const resBadge = `<span class="lab-submitted-result-badge ${isPass ? 'pass' : 'fail'}">${isPass ? '✓ Pass' : '✕ Fail'}</span>`;
    const inhouseStr = formatDDMMYYYY(sub.materialInhouseDate) || sub.materialInhouseDate || '';
    const etdStr = formatDDMMYYYY(sub.etd) || sub.etd || '';
    const invStr = String(sub.invoiceNo || '').trim();
    const testingDateStr = formatDDMMYYYY(sub.testingDate) || sub.testingDate || '';
    const byStr = sub.submittedBy ? escapeHtml(sub.submittedBy) : 'Inspector';
    const primaryDateText = inhouseStr
      ? `Inhouse: ${inhouseStr}`
      : (etdStr ? `ETD: ${etdStr}` : '—');
    const extraMetaParts = [];
    if (sub.type) extraMetaParts.push(escapeHtml(sub.type));
    if (inhouseStr && etdStr) extraMetaParts.push(`ETD: ${escapeHtml(etdStr)}`);
    if (invStr) extraMetaParts.push(`Inv: ${escapeHtml(invStr)}`);
    if (testingDateStr) extraMetaParts.push(`Tested: ${escapeHtml(testingDateStr)}`);
    const extraMetaHtml = extraMetaParts.length > 0
      ? `<div class="lab-submitted-meta">${extraMetaParts.join(' • ')}</div>`
      : '';

    let commentHtml = '';
    if (sub.buyerComments) {
      commentHtml = `<div class="lab-submitted-comment"><strong>Remarks:</strong> ${escapeHtml(sub.buyerComments)}</div>`;
    }

    let attachHtml = '';
    const photoSources = (Array.isArray(sub.attachmentUrls) && sub.attachmentUrls.length > 0)
      ? sub.attachmentUrls
      : (localPhotoPreviews.get(sub.submissionId) || []);
    if (photoSources.length > 0) {
      const buttons = photoSources
        .map((_, i) => `
          <button type="button" class="lab-submitted-photo-btn" data-sub-id="${escapeHtml(sub.submissionId || '')}" data-photo-idx="${i}">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <circle cx="8.5" cy="8.5" r="1.5"></circle>
              <polyline points="21 15 16 10 5 21"></polyline>
            </svg>
            <span>Photo ${i + 1}</span>
          </button>
        `)
        .join('');
      attachHtml = `<div class="lab-submitted-attach"><span>Attachments:</span> ${buttons}</div>`;
    } else if (sub.attachmentCount > 0) {
      attachHtml = `<div class="lab-submitted-attach">${sub.attachmentCount} photo(s) saved</div>`;
    }

    const subIdHtml = sub.submissionId
      ? `<div class="lab-submitted-id-row">
           <span class="lab-submitted-id-label">Submission ID</span>
           <span class="lab-submitted-id-badge">${escapeHtml(sub.submissionId)}</span>
         </div>`
      : '';

    return `
      <div class="lab-submitted-summary">
        <div class="lab-submitted-row">
          ${resBadge}
          <span class="lab-submitted-meta">${escapeHtml(primaryDateText)}</span>
        </div>
        ${extraMetaHtml}
        ${subIdHtml}
        <div class="lab-submitted-meta">By: ${byStr}${sub.timestampDisplay ? ' • ' + escapeHtml(sub.timestampDisplay) : ''}</div>
        ${commentHtml}
        ${attachHtml}
      </div>
      <div class="lab-submitted-lock-bar">✓ Saved in Database</div>
    `;
  }

  function renderTestsList(emptyHtml = null) {
    if (!testsListEl) return;

    if (activeTests.length === 0) {
      const msg = emptyHtml || (
        selectedBuyer && selectedMaterials
          ? 'No lab test standards found for this selection.'
          : 'Select <strong>Buyer</strong> and <strong>Materials</strong> above to load tests.'
      );
      testsListEl.innerHTML = `<div class="lab-empty-state">${msg}</div>`;
      updateSummaryBadges();
      return;
    }

    testsListEl.innerHTML = '';

    activeTests.forEach((test, idx) => {
      const key = getTestKey(test, idx);
      const typeUpper = norm(test.testType);
      const pillClass = typeUpper === 'PHYSICAL' ? 'physical' : (typeUpper === 'CHEMICAL' ? 'chemical' : 'other');
      const submittedRec = findSubmittedRecordForTest(test);

      const card = document.createElement('div');
      card.className = 'lab-test-card';
      card.dataset.testKey = key;

      if (submittedRec) {
        card.classList.add('is-submitted');
        card.innerHTML = `
          <div class="lab-test-top">
            <span class="lab-test-index">#${String(idx + 1).padStart(2, '0')} • SL ${escapeHtml(test.slNo)}</span>
            <div class="lab-test-badges">
              <span class="lab-test-type-pill ${pillClass}">${escapeHtml(test.testType || 'TEST')}</span>
              <span class="lab-submitted-pill">✓ Submitted</span>
            </div>
          </div>
          <div class="lab-test-details">${escapeHtml(test.testingDetails)}</div>
          <div class="lab-test-standard"><strong>Standard:</strong> ${escapeHtml(test.testingStandard || 'N/A')}</div>
          ${buildSubmittedSummaryHtml(submittedRec)}
        `;
        testsListEl.appendChild(card);
        return;
      }

      const draft = getOrInitDraft(key);
      const currentRes = draft.result || '';
      if (currentRes === 'Pass') card.classList.add('is-pass');
      if (currentRes === 'Fail') card.classList.add('is-fail');

      let prevHintHtml = '';
      if (!selectedTestingDate) {
        const prev = findLatestSubmissionHintForTest(test);
        if (prev && (prev.testingDate || prev.materialInhouseDate || prev.etd)) {
          const hintLabel = prev.testingDate
            ? `Testing Date ${formatDDMMYYYY(prev.testingDate) || prev.testingDate}`
            : (prev.materialInhouseDate
              ? `Inhouse ${formatDDMMYYYY(prev.materialInhouseDate) || prev.materialInhouseDate}`
              : `ETD ${formatDDMMYYYY(prev.etd) || prev.etd}`);
          prevHintHtml = `<div class="lab-prev-hint">Previously submitted for ${escapeHtml(hintLabel)} (${escapeHtml(prev.result)})</div>`;
        }
      }

      card.innerHTML = `
        <div class="lab-test-top">
          <span class="lab-test-index">#${String(idx + 1).padStart(2, '0')} • SL ${escapeHtml(test.slNo)}</span>
          <span class="lab-test-type-pill ${pillClass}">${escapeHtml(test.testType || 'TEST')}</span>
        </div>
        <div class="lab-test-details">${escapeHtml(test.testingDetails)}</div>
        <div class="lab-test-standard"><strong>Standard:</strong> ${escapeHtml(test.testingStandard || 'N/A')}</div>
        ${prevHintHtml}

        <div class="lab-pf-group" role="group" aria-label="Result for ${escapeHtml(test.testingDetails)}">
          <button type="button" class="lab-pf-btn pass${currentRes === 'Pass' ? ' active' : ''}" data-result="Pass">✓ Pass</button>
          <button type="button" class="lab-pf-btn fail${currentRes === 'Fail' ? ' active' : ''}" data-result="Fail">✕ Fail</button>
        </div>

        <div class="lab-card-extras">
          <div class="form-group">
            <label class="form-label">Remarks</label>
            <textarea class="form-input form-textarea lab-card-comments" rows="2"
              placeholder="Write remarks for this test..."></textarea>
          </div>

          <div class="form-group">
            <label class="form-label">Attachment</label>
            <div class="lab-attach-actions compact">
              <button type="button" class="lab-attach-btn lab-card-choose-btn">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"
                  stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <circle cx="8.5" cy="8.5" r="1.5"></circle>
                  <polyline points="21 15 16 10 5 21"></polyline>
                </svg>
                <span>Choose Photo</span>
              </button>

              <button type="button" class="lab-attach-btn lab-card-take-btn">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"
                  stroke-linecap="round" stroke-linejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                  <circle cx="12" cy="13" r="4"></circle>
                </svg>
                <span>Take Photo</span>
              </button>
            </div>
            <input type="file" class="lab-card-choose-input" accept="image/*" multiple hidden>
            <input type="file" class="lab-card-take-input" accept="image/*" capture="environment" hidden>
            <div class="lab-attach-grid" hidden></div>
          </div>

          <button type="button" class="lab-card-submit-btn">Submit</button>
        </div>
      `;

      const pfBtns = card.querySelectorAll('.lab-pf-btn');
      pfBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.result;
          draft.result = val;
          card.classList.remove('is-missing', 'is-pass', 'is-fail');
          card.classList.add(val === 'Pass' ? 'is-pass' : 'is-fail');
          pfBtns.forEach(b => b.classList.toggle('active', b === btn));
        });
      });

      const commentsEl = card.querySelector('.lab-card-comments');
      commentsEl.value = draft.buyerComments || '';
      commentsEl.addEventListener('input', () => {
        draft.buyerComments = commentsEl.value;
      });

      const chooseBtn = card.querySelector('.lab-card-choose-btn');
      const takeBtn = card.querySelector('.lab-card-take-btn');
      const chooseInput = card.querySelector('.lab-card-choose-input');
      const takeInput = card.querySelector('.lab-card-take-input');
      const attachGrid = card.querySelector('.lab-attach-grid');

      chooseBtn.addEventListener('click', () => chooseInput.click());
      takeBtn.addEventListener('click', () => takeInput.click());

      chooseInput.addEventListener('change', async (e) => {
        await handleCardFileSelection(e.target.files, key, attachGrid);
        chooseInput.value = '';
      });
      takeInput.addEventListener('change', async (e) => {
        await handleCardFileSelection(e.target.files, key, attachGrid);
        takeInput.value = '';
      });

      const cardSubmitBtn = card.querySelector('.lab-card-submit-btn');
      cardSubmitBtn.addEventListener('click', () => submitSingleTest(test, idx, card));

      renderCardAttachments(attachGrid, key);
      testsListEl.appendChild(card);
    });

    updateSummaryBadges();
  }

  // ---------- Background Uploader (Apps Script compatible no-cors POST) ----------
  async function postPayloadToBackend(payload) {
    await fetch(LAB_WEB_APP_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
  }

  async function flushPendingQueue(showFeedback = false) {
    if (!navigator.onLine) return;
    if (isFlushingQueue) {
      flushRequestedAgain = true;
      return;
    }

    isFlushingQueue = true;
    let syncedCount = 0;

    try {
      do {
        flushRequestedAgain = false;
        const queue = await getAllQueuedPayloads();
        if (queue.length === 0) break;

        for (const item of queue) {
          if (!item || !item.submissionId) continue;
          try {
            await postPayloadToBackend(item);
            await removeQueuedPayload(item.submissionId);
            pendingSyncIds.delete(item.submissionId);
            syncedCount++;

            if (Array.isArray(item.tests)) {
              item.tests.forEach(t => {
                upsertSubmittedRecord({
                  submissionId: item.submissionId,
                  type: item.type,
                  buyer: item.buyer,
                  materials: item.materials,
                  etd: item.etd || t.etd || '',
                  materialInhouseDate: item.materialInhouseDate || t.materialInhouseDate || '',
                  invoiceNo: item.invoiceNo || t.invoiceNo || '',
                  testingDate: item.testingDate || t.testingDate || '',
                  slNo: t.slNo,
                  testType: t.testType,
                  testingDetails: t.testingDetails,
                  testingStandard: t.testingStandard,
                  result: t.result,
                  buyerComments: t.buyerComments || '',
                  attachmentCount: (t.attachments || []).length,
                  submittedBy: item.submittedBy,
                  syncStatus: 'synced'
                });
              });
            }
          } catch (err) {
            break;
          }
        }
      } while (flushRequestedAgain && navigator.onLine);

      if (syncedCount > 0) {
        if (selectedBuyer && selectedMaterials) {
          renderRecentEtds();
          renderTestsList();
        }
        // Pull authoritative sheet rows after upload (picks up Drive URLs & reconciles deletions)
        syncSubmittedLive();
        if (showFeedback) {
          showToast(`Database synced (${syncedCount} record${syncedCount > 1 ? 's' : ''})!`);
        }
      }
    } finally {
      isFlushingQueue = false;
    }
  }

  // ---------- <1s Optimistic Submit ----------
  function submitSingleTest(test, idx, card) {
    const key = getTestKey(test, idx);

    if (!selectedType) {
      showToast('Please select Lab Type first');
      return;
    }
    if (!selectedBuyer) {
      showToast('Please select Buyer first');
      return;
    }
    if (!selectedMaterials) {
      showToast('Please select Materials first');
      return;
    }
    if (!selectedInhouseDate) {
      if (inhouseInput) {
        inhouseInput.classList.add('is-missing-field');
        inhouseInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      showToast('Please select Material Inhouse Date first');
      return;
    }
    selectedInvoiceNo = invoiceInput ? String(invoiceInput.value || '').trim() : selectedInvoiceNo;
    if (!selectedInvoiceNo) {
      if (invoiceInput) {
        invoiceInput.classList.add('is-missing-field');
        invoiceInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => invoiceInput.focus(), 150);
      }
      showToast('Please enter Invoice No. first');
      return;
    }
    selectedTestingDate = testingDateInput ? String(testingDateInput.value || '').trim() : selectedTestingDate;
    if (!selectedTestingDate) {
      if (testingDateInput) {
        testingDateInput.classList.add('is-missing-field');
        (testingDateInput._fmsCalTrigger || testingDateInput).scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      showToast('Please select Testing Date first');
      return;
    }

    const draft = getOrInitDraft(key);
    if (!draft.result) {
      if (card) {
        card.classList.add('is-missing');
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      showToast('Please select Pass or Fail for this test');
      return;
    }

    if (findSubmittedRecordForTest(test)) {
      showToast('Already saved in Database');
      renderTestsList();
      return;
    }

    syncGeneration++;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const submissionId = generateUniqueSubmissionId();
    const submittedBy = (localStorage.getItem('nimbus_username') || 'Inspector').trim();
    const timeDisplay = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const payload = {
      submissionId,
      type: selectedType,
      buyer: selectedBuyer,
      materials: selectedMaterials,
      materialInhouseDate: selectedInhouseDate,
      etd: selectedEtd,
      invoiceNo: selectedInvoiceNo,
      testingDate: selectedTestingDate,
      tests: [{
        slNo: test.slNo,
        testType: test.testType,
        testingDetails: test.testingDetails,
        testingStandard: test.testingStandard,
        result: draft.result,
        materialInhouseDate: selectedInhouseDate,
        etd: selectedEtd,
        invoiceNo: selectedInvoiceNo,
      testingDate: selectedTestingDate,
        buyerComments: (draft.buyerComments || '').trim(),
        attachments: (draft.attachments || []).map(a => ({
          name: a.name,
          mimeType: a.mimeType,
          base64: a.base64
        }))
      }],
      submittedBy,
      clientTimestamp: now.toISOString()
    };

    pendingSyncIds.add(submissionId);
    const localPreviewImgs = (draft.attachments || []).map(a => a && a.base64).filter(Boolean);
    if (localPreviewImgs.length > 0) {
      localPhotoPreviews.set(submissionId, localPreviewImgs);
    }
    upsertSubmittedRecord({
      submissionId,
      type: selectedType,
      buyer: selectedBuyer,
      materials: selectedMaterials,
      materialInhouseDate: selectedInhouseDate,
      etd: selectedEtd,
      invoiceNo: selectedInvoiceNo,
      testingDate: selectedTestingDate,
      slNo: test.slNo,
      testType: test.testType,
      testingDetails: test.testingDetails,
      testingStandard: test.testingStandard,
      result: draft.result,
      buyerComments: (draft.buyerComments || '').trim(),
      attachmentCount: (draft.attachments || []).length,
      submittedBy,
      timestampDisplay: timeDisplay,
      syncStatus: 'pending'
    });

    delete draftStates[key];
    renderRecentEtds();
    renderTestsList();
    showToast(navigator.onLine ? 'Saved to Database!' : 'Saved to Database (offline)!');

    enqueueSubmissionPayload(payload).then(() => {
      if (navigator.onLine) {
        flushPendingQueue(false);
      }
    });
  }

  if (testsListEl) {
    testsListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.lab-submitted-photo-btn');
      if (!btn || !window.LabPhotoViewer) return;

      const subId = btn.dataset.subId || '';
      const photoIdx = Number(btn.dataset.photoIdx || 0);
      const rec = submittedRecords.find(r => r && r.submissionId === subId);
      const photos = (rec && Array.isArray(rec.attachmentUrls) && rec.attachmentUrls.length > 0)
        ? rec.attachmentUrls
        : (localPhotoPreviews.get(subId) || []);

      if (photos.length === 0) {
        showToast('Photo preview unavailable');
        return;
      }

      window.LabPhotoViewer.open({
        photos,
        index: photoIdx,
        title: (rec && rec.testingDetails) || 'Lab Test Photo',
        subtitle: [subId, rec && rec.slNo ? `SL ${rec.slNo}` : '', rec && rec.buyer ? rec.buyer : ''].filter(Boolean).join(' • ')
      });
    });
  }

  if (formEl) {
    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
    });
  }

  function resetFormState(showResetToast = false) {
    selectedType = '';
    selectedBuyer = '';
    selectedMaterials = '';
    selectedInhouseDate = '';
    selectedEtd = '';
    selectedInvoiceNo = '';
    selectedTestingDate = '';
    activeTests = [];
    draftStates = {};

    if (typeHiddenInput) typeHiddenInput.value = '';
    if (buyerHiddenInput) buyerHiddenInput.value = '';
    if (materialHiddenInput) materialHiddenInput.value = '';
    if (inhouseInput) {
      inhouseInput.value = '';
      inhouseInput.classList.remove('is-missing-field');
    }
    if (inhouseLabel) {
      inhouseLabel.style.color = '#b91c1c';
    }
    if (inhouseDisplay) {
      inhouseDisplay.textContent = 'DD/MM/YYYY';
      inhouseDisplay.classList.remove('has-value');
    }
    if (etdInput) {
      etdInput.value = '';
      etdInput.classList.remove('is-missing-field');
    }
    if (etdDisplay) {
      etdDisplay.textContent = 'DD/MM/YYYY';
      etdDisplay.classList.remove('has-value');
    }
    if (invoiceInput) {
      invoiceInput.value = '';
      invoiceInput.classList.remove('is-missing-field');
    }
    if (testingDateInput) {
      testingDateInput.value = '';
      testingDateInput.classList.remove('is-missing-field');
    }
    if (testingDateLabel) {
      testingDateLabel.style.color = '#b91c1c';
    }
    if (testingDateDisplay) {
      testingDateDisplay.textContent = 'DD/MM/YYYY';
      testingDateDisplay.classList.remove('has-value');
    }

    typeBtns.forEach(btn => {
      btn.classList.remove('active');
      btn.setAttribute('aria-pressed', 'false');
    });

    if (buyerTrigger) {
      buyerTrigger.classList.remove('is-disabled', 'has-value');
    }
    if (buyerText) buyerText.textContent = 'Select Buyer...';
    if (buyerSearch) buyerSearch.value = '';
    populateBuyers();

    if (materialTrigger) {
      materialTrigger.classList.add('is-disabled');
      materialTrigger.classList.remove('has-value');
    }
    if (materialText) materialText.textContent = 'Select Buyer first...';
    if (materialSearch) materialSearch.value = '';
    if (materialList) materialList.innerHTML = '<li class="dropdown-item disabled">Select Buyer first...</li>';

    renderRecentEtds();
    renderTestsList();
    closeAllDropdowns();

    if (showResetToast) showToast('Selection cleared');
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', (e) => {
      e.preventDefault();
      resetFormState(true);
    });
  }

  if (quickSyncBtn) {
    quickSyncBtn.addEventListener('click', async () => {
      const iconSvg = quickSyncBtn.querySelector('svg');
      quickSyncBtn.disabled = true;
      if (iconSvg) iconSvg.style.animation = 'spin 0.8s linear infinite';
      try {
        await flushPendingQueue(false);
        await refreshAllFromDatabase(true);
      } finally {
        quickSyncBtn.disabled = false;
        if (iconSvg) iconSvg.style.animation = '';
      }
    });
  }

  if (profileSyncBtn) {
    profileSyncBtn.addEventListener('click', async () => {
      document.getElementById('profileSheet')?.classList.remove('open');
      document.getElementById('profileOverlay')?.classList.remove('open');
      await flushPendingQueue(false);
      await refreshAllFromDatabase(true);
    });
  }

  window.addEventListener('online', () => {
    flushPendingQueue(false);
    refreshAllFromDatabase(false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      flushPendingQueue(false);
      syncSubmittedLive();
    }
  });

  // ---------- Boot (0ms Cache Render + Immediate Live Sync + 4s Polling) ----------
  initShellUI();
  loadCachedMasterRows();
  loadCachedSubmittedRecords();
  populateBuyers();
  renderTestsList();

  getAllQueuedPayloads().then(() => {
    if (localPhotoPreviews.size > 0 && selectedBuyer && selectedMaterials) {
      renderTestsList();
    }
  }).catch(() => []);
  refreshAllFromDatabase(false);
  flushPendingQueue(false);
  startLivePolling();
})();
