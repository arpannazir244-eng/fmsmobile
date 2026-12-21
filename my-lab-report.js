// ==========================================
// FMS WORKSPACE — MY LAB TEST REPORT CONTROLLER (my-lab-report.js)
// Displays Submitted Data live from Database with KPIs, Filters & Excel Export
// ==========================================

(() => {
  'use strict';

  const LAB_SPREADSHEET_ID = '1dPe4yxFTt9oTVIUq8pnNTe7Fq_IU_ZSwnLJaAq3fbK8';
  const LAB_SUBMITTED_SHEET = 'Submitted Data';
  const LAB_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxUU4EGC3Pk8fbxFLW9dHT3dsDTygMNLMJ00oDh3fa6wNb9UM7udh_DUZWIbWjLYBnjuA/exec';
  const LAB_SUBMITTED_CACHE_KEY = 'fms_lab_test_submitted_records_v1';
  const LAB_QUEUE_LS_KEY = 'fms_lab_test_pending_queue_v1';
  const LAB_IDB_NAME = 'FMS_LabTest_DB';
  const LAB_IDB_STORE = 'queue';
  const LIVE_POLL_MS = 5000;

  let allSubmittedRecords = [];
  let filteredRecords = [];
  let activeQuickFilter = 'ALL'; // ALL | PASS | FAIL | INTERNAL | EXTERNAL
  let buyerFilter = '';
  let materialFilter = '';
  let etdFrom = '';
  let etdTo = '';
  let searchQuery = '';
  let isSyncing = false;
  let hasCompletedInitialSync = false;
  let pollTimer = null;
  const queuedPhotoMap = new Map(); // recordKey -> base64[] for local preview while queued

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window._labRepToastTimer);
    window._labRepToastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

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

  function formatNumber(num) {
    return (Number(num) || 0).toLocaleString('en-IN');
  }

  function formatDDMMYYYY(isoStr) {
    if (!isoStr || typeof isoStr !== 'string') return '';
    const m = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoStr;
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function normalizeDateToIso(rawVal, formattedVal) {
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

  function parseTimestampMs(tsStr, isoFallback) {
    if (tsStr) {
      const s = String(tsStr).trim();
      const dmyTime = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      if (dmyTime) {
        const dt = new Date(
          Number(dmyTime[3]),
          Number(dmyTime[2]) - 1,
          Number(dmyTime[1]),
          Number(dmyTime[4] || 0),
          Number(dmyTime[5] || 0),
          Number(dmyTime[6] || 0)
        );
        if (!isNaN(dt.getTime())) return dt.getTime();
      }
      const dt2 = new Date(s);
      if (!isNaN(dt2.getTime())) return dt2.getTime();
    }
    if (isoFallback) {
      const dt3 = new Date(isoFallback);
      if (!isNaN(dt3.getTime())) return dt3.getTime();
    }
    return 0;
  }

  function getLoggedInUsername() {
    return (localStorage.getItem('nimbus_username') || '').trim();
  }

  function isUserMatch(recordUser, loggedIn) {
    if (!recordUser || !loggedIn) return false;
    const r = String(recordUser).trim().toLowerCase().replace(/\s+/g, ' ');
    const l = String(loggedIn).trim().toLowerCase().replace(/\s+/g, ' ');
    if (!r || !l || l === 'inspector') return false;
    if (r === l) return true;
    if (r.replace(/\s+/g, '') === l.replace(/\s+/g, '')) return true;

    const rTok = r.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
    const lTok = l.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
    if (rTok.length >= 2 && lTok.length >= 2) {
      return rTok[0] === lTok[0] && rTok[rTok.length - 1] === lTok[lTok.length - 1];
    }
    if (lTok.length === 1 && lTok[0].length >= 3 && rTok[0] === lTok[0]) return true;
    if (rTok.length === 1 && rTok[0].length >= 3 && lTok[0] === rTok[0]) return true;
    return false;
  }

  function filterForLoggedInUser(list) {
    const loggedInUser = getLoggedInUsername();
    if (!Array.isArray(list) || !loggedInUser) return [];
    return list.filter(r => r && isUserMatch(r.submittedBy, loggedInUser));
  }

  function makeRecordKey(r) {
    const slKey = normSl(r.slNo) || norm(r.testingDetails);
    const tdPart = String(r.testingDate || '').trim();
    if (tdPart) {
      return ['TD', norm(r.type), norm(r.buyer), norm(r.materials), tdPart, slKey].join('|');
    }
    const parts = [norm(r.type), norm(r.buyer), norm(r.materials), String(r.etd || '').trim(), slKey];
    const inhousePart = String(r.materialInhouseDate || '').trim();
    if (inhousePart) parts.push(inhousePart);
    return parts.join('|');
  }

  // ---------- Shell & Profile ----------
  function initUserProfile() {
    const username = (localStorage.getItem('nimbus_username') || 'Inspector').trim();
    const parts = username.split(/\s+/).filter(Boolean);
    const initials = parts.length > 1
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : username.slice(0, 2).toUpperCase();

    ['userAvatarText', 'heroAvatar', 'profileAvatarText'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = initials;
    });
    ['heroUserName', 'heroUserNameSub', 'profileUserName'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = username;
    });

    const topbar = document.querySelector('.topbar');
    if (topbar) {
      window.addEventListener('scroll', () => {
        topbar.classList.toggle('scrolled', window.scrollY > 8);
      }, { passive: true });
    }

    const avatarBtn = document.getElementById('avatarBtn');
    const profileSheet = document.getElementById('profileSheet');
    const profileOverlay = document.getElementById('profileOverlay');
    const profileCloseBtn = document.getElementById('profileCloseBtn');
    const profileLogoutBtn = document.getElementById('profileLogoutBtn');

    const closeProfile = () => {
      profileSheet?.classList.remove('open');
      profileOverlay?.classList.remove('open');
    };

    avatarBtn?.addEventListener('click', () => {
      profileSheet?.classList.add('open');
      profileOverlay?.classList.add('open');
    });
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

  // ---------- Local Cache + IndexedDB Queue Helpers ----------
  function openLabIdb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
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
  }

  async function getAllQueuedRecords() {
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

    let fromLs = [];
    try {
      const raw = localStorage.getItem(LAB_QUEUE_LS_KEY);
      fromLs = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(fromLs)) fromLs = [];
    } catch (e) {}

    const seen = new Set(fromIdb.map(i => i.submissionId));
    const combinedPayloads = fromIdb.slice();
    fromLs.forEach(item => {
      if (item && !seen.has(item.submissionId)) combinedPayloads.push(item);
    });

    const formatClientTs = (iso) => {
      if (!iso) return '';
      const dt = new Date(iso);
      if (isNaN(dt.getTime())) return '';
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    };

    const flat = [];
    combinedPayloads.forEach(p => {
      if (!p || !Array.isArray(p.tests)) return;
      const clientTsDisplay = formatClientTs(p.clientTimestamp);
      p.tests.forEach(t => {
        const etdIso = normalizeDateToIso(p.etd || t.etd, '');
        const inhouseIso = normalizeDateToIso(p.materialInhouseDate || t.materialInhouseDate, '');
        const invoiceNo = String(t.invoiceNo !== undefined ? t.invoiceNo : (p.invoiceNo || '')).trim();
        const testingDateIso = normalizeDateToIso(p.testingDate || t.testingDate, '');
        const rec = {
          submissionId: p.submissionId || '',
          type: p.type || '',
          buyer: p.buyer || '',
          materials: p.materials || '',
          slNo: t.slNo !== undefined && t.slNo !== null ? String(t.slNo) : '',
          testType: t.testType || '',
          testingDetails: t.testingDetails || '',
          testingStandard: t.testingStandard || '',
          result: norm(t.result) === 'FAIL' ? 'Fail' : 'Pass',
          etd: etdIso,
          materialInhouseDate: inhouseIso,
          invoiceNo,
          testingDate: testingDateIso,
          buyerComments: t.buyerComments || '',
          attachmentUrls: [],
          attachmentCount: Array.isArray(t.attachments) ? t.attachments.length : 0,
          submittedBy: p.submittedBy || '',
          timestampDisplay: clientTsDisplay,
          sortMs: parseTimestampMs(p.clientTimestamp, inhouseIso || etdIso) || Date.now(),
          syncStatus: 'pending'
        };
        const imgs = Array.isArray(t.attachments)
          ? t.attachments.map(a => a && a.base64).filter(Boolean)
          : [];
        if (imgs.length > 0) {
          queuedPhotoMap.set(makeRecordKey(rec), imgs);
        }
        flat.push(rec);
      });
    });
    return flat;
  }

  function loadCachedRecordsSync() {
    try {
      const raw = localStorage.getItem(LAB_SUBMITTED_CACHE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        const mapped = parsed.map(r => ({
          ...r,
          sortMs: r.sortMs || parseTimestampMs(r.timestampDisplay, r.etd)
        }));
        allSubmittedRecords = filterForLoggedInUser(mapped);
      }
    } catch (e) {
      allSubmittedRecords = [];
    }
  }

  // ---------- Live Database Fetching ----------
  async function fetchWebAppSubmitted() {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9000);
    const sep = LAB_WEB_APP_URL.includes('?') ? '&' : '?';
    const url = `${LAB_WEB_APP_URL}${sep}only=submitted&_t=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }

  async function fetchGvizSubmitted() {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const url = `https://docs.google.com/spreadsheets/d/${LAB_SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(LAB_SUBMITTED_SHEET)}&_t=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);/);
    if (!match || !match[1]) throw new Error('Invalid response');
    return JSON.parse(match[1]);
  }

  function parseWebAppRows(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    arr.forEach(r => {
      if (!r) return;
      const type = String(r.type || '').trim();
      const buyer = String(r.buyer || '').trim();
      const materials = String(r.materials || '').trim();
      const result = String(r.result || '').trim();
      if (!type || !buyer || !materials || !result) return;

      const etdIso = normalizeDateToIso(r.etd, r.etd);
      const inhouseIso = normalizeDateToIso(r.materialInhouseDate, r.materialInhouseDate);
      const invoiceNo = String(r.invoiceNo || '').trim();
      const testingDateIso = normalizeDateToIso(r.testingDate, r.testingDate);
      const tsStr = String(r.timestamp || '').trim();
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
        timestampDisplay: tsStr,
        sortMs: parseTimestampMs(tsStr, inhouseIso || etdIso),
        syncStatus: 'synced'
      });
    });
    return out;
  }

  function parseGvizRows(json) {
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

    const out = [];
    const rows = Array.isArray(json.table.rows) ? json.table.rows : [];
    rows.forEach(r => {
      const c = r.c || [];
      const getStr = (idx) => {
        if (idx < 0 || idx >= c.length || !c[idx]) return '';
        if (c[idx].f !== null && c[idx].f !== undefined && String(c[idx].f).trim() !== '') {
          return String(c[idx].f).trim();
        }
        if (c[idx].v !== null && c[idx].v !== undefined) return String(c[idx].v).trim();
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

      if (!type || !buyer || !materials || !result) return;
      if (norm(subId) === 'SUBMISSION ID' || (norm(type) === 'TYPE' && norm(buyer) === 'BUYER')) return;

      const etdIso = normalizeDateToIso(getRaw(idxEtd), getFmt(idxEtd));
      const inhouseIso = normalizeDateToIso(getRaw(idxInhouseDate), getFmt(idxInhouseDate));
      const invoiceNo = getStr(idxInvoiceNo);
      const testingDateIso = idxTestingDate >= 0 ? normalizeDateToIso(getRaw(idxTestingDate), getFmt(idxTestingDate)) : '';
      const tsStr = getStr(idxTimestamp);
      const attText = getStr(idxAttachment);
      const attUrls = attText
        ? attText.split(/\r?\n/).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s))
        : [];

      out.push({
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
        timestampDisplay: tsStr,
        sortMs: parseTimestampMs(tsStr, inhouseIso || etdIso),
        syncStatus: 'synced'
      });
    });
    return out;
  }

  function recordsSignature(list) {
    return list
      .map(r => makeRecordKey(r) + ':' + r.result + ':' + (r.buyerComments || '') + ':' + (r.invoiceNo || '') + ':' + (r.testingDate || '') + ':' + (r.attachmentCount || 0) + ':' + (r.syncStatus || ''))
      .sort()
      .join(';');
  }

  async function syncSubmittedData(showFeedback = false) {
    if (!navigator.onLine) {
      if (showFeedback) showToast('Offline — showing local Database records');
      return;
    }
    if (isSyncing) return;
    isSyncing = true;

    const syncBtn = document.getElementById('labRepSyncBtn');
    if (showFeedback && syncBtn) syncBtn.classList.add('spinning');

    try {
      let remoteRows = null;
      try {
        const resp = await fetchWebAppSubmitted();
        if (resp && resp.success && Array.isArray(resp.submittedData)) {
          remoteRows = parseWebAppRows(resp.submittedData);
        }
      } catch (e) {}

      if (remoteRows === null) {
        try {
          const json = await fetchGvizSubmitted();
          remoteRows = parseGvizRows(json);
        } catch (e2) {}
      }

      if (remoteRows !== null) {
        const queued = await getAllQueuedRecords();
        const remoteKeys = new Set(remoteRows.map(makeRecordKey));
        const keptQueued = queued.filter(q => !remoteKeys.has(makeRecordKey(q)));
        const merged = [...remoteRows, ...keptQueued];
        const userOnlyRecords = filterForLoggedInUser(merged);

        const changed = recordsSignature(allSubmittedRecords) !== recordsSignature(userOnlyRecords);
        allSubmittedRecords = userOnlyRecords;
        try {
          localStorage.setItem(LAB_SUBMITTED_CACHE_KEY, JSON.stringify(merged));
        } catch (e) {}

        if (changed) {
          populateSelectOptions();
          applyFiltersAndRender();
        }
        if (showFeedback) showToast('Database refreshed!');
      } else if (showFeedback) {
        showToast('Could not refresh Database');
      }
    } finally {
      const wasInitial = !hasCompletedInitialSync;
      hasCompletedInitialSync = true;
      document.body.dataset.labSyncDone = '1';
      isSyncing = false;
      if (syncBtn) syncBtn.classList.remove('spinning');
      if (wasInitial && allSubmittedRecords.length === 0) {
        applyFiltersAndRender();
      }
    }
  }

  // ---------- Dropdown Option Population ----------
  function populateSelectOptions() {
    const buyerSel = document.getElementById('repBuyerFilter');
    const matSel = document.getElementById('repMaterialFilter');
    if (!buyerSel || !matSel) return;

    const buyers = Array.from(new Set(allSubmittedRecords.map(r => r.buyer).filter(Boolean))).sort();
    const materials = Array.from(new Set(allSubmittedRecords.map(r => r.materials).filter(Boolean))).sort();

    buyerSel.innerHTML = '<option value="">All Buyers</option>';
    buyers.forEach(b => {
      const opt = document.createElement('option');
      opt.value = b;
      opt.textContent = b;
      buyerSel.appendChild(opt);
    });
    if (buyerFilter && buyers.includes(buyerFilter)) {
      buyerSel.value = buyerFilter;
    } else {
      buyerFilter = '';
      buyerSel.value = '';
    }

    matSel.innerHTML = '<option value="">All Materials</option>';
    materials.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      matSel.appendChild(opt);
    });
    if (materialFilter && materials.includes(materialFilter)) {
      matSel.value = materialFilter;
    } else {
      materialFilter = '';
      matSel.value = '';
    }
  }

  // ---------- Filter & KPI Rendering ----------
  function applyFiltersAndRender() {
    const q = searchQuery.trim().toLowerCase();

    const filtered = allSubmittedRecords.filter(r => {
      if (activeQuickFilter === 'PASS' && norm(r.result) !== 'PASS') return false;
      if (activeQuickFilter === 'FAIL' && norm(r.result) !== 'FAIL') return false;
      if (activeQuickFilter === 'INTERNAL' && norm(r.type) !== 'INTERNAL') return false;
      if (activeQuickFilter === 'EXTERNAL' && norm(r.type) !== 'EXTERNAL') return false;

      if (buyerFilter && norm(r.buyer) !== norm(buyerFilter)) return false;
      if (materialFilter && norm(r.materials) !== norm(materialFilter)) return false;

      if (etdFrom && (!r.testingDate || r.testingDate < etdFrom)) return false;
      if (etdTo && (!r.testingDate || r.testingDate > etdTo)) return false;

      if (q) {
        const haystack = [
          r.submissionId,
          r.type,
          r.buyer,
          r.materials,
          r.slNo,
          r.testType,
          r.testingDetails,
          r.testingStandard,
          r.result,
          formatDDMMYYYY(r.etd),
          formatDDMMYYYY(r.materialInhouseDate),
          formatDDMMYYYY(r.testingDate),
          r.invoiceNo,
          r.buyerComments,
          r.submittedBy
        ].join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    // Sort newest first
    filtered.sort((a, b) => {
      const diff = (b.sortMs || 0) - (a.sortMs || 0);
      if (diff !== 0) return diff;
      const subCmp = String(b.submissionId || '').localeCompare(String(a.submissionId || ''));
      if (subCmp !== 0) return subCmp;
      return (Number(a.slNo) || 0) - (Number(b.slNo) || 0);
    });

    filteredRecords = filtered;

    // KPIs
    const total = filtered.length;
    let passCount = 0;
    let failCount = 0;

    filtered.forEach(r => {
      if (norm(r.result) === 'FAIL') failCount++;
      else passCount++;
    });

    const passRate = total > 0 ? Math.round((passCount / total) * 100) : 0;

    const elTotal = document.getElementById('kpiLabTotal');
    const elPass = document.getElementById('kpiLabPass');
    const elFail = document.getElementById('kpiLabFail');
    const elPassRatePct = document.getElementById('kpiLabPassRatePct');
    const elCountText = document.getElementById('repResultsCount');
    const elFilterLabel = document.getElementById('activeFilterLabel');

    if (elTotal) elTotal.textContent = formatNumber(total);
    if (elPass) elPass.textContent = formatNumber(passCount);
    if (elFail) elFail.textContent = formatNumber(failCount);
    if (elPassRatePct) elPassRatePct.textContent = `${passRate}%`;
    if (elCountText) elCountText.textContent = `Showing ${formatNumber(total)} ${total === 1 ? 'entry' : 'entries'}`;

    if (elFilterLabel) {
      const labels = [];
      if (activeQuickFilter !== 'ALL') labels.push(activeQuickFilter);
      if (buyerFilter) labels.push(buyerFilter);
      if (materialFilter) labels.push(materialFilter);
      if (etdFrom || etdTo) labels.push('Testing Date Range');
      elFilterLabel.textContent = labels.length > 0 ? labels.join(' • ') : 'All Records';
    }

    renderEntryCards(filtered);
  }

  function renderEntryCards(records) {
    const container = document.getElementById('labRepEntriesList');
    if (!container) return;

    if (!records || records.length === 0) {
      const hasAnyAtAll = allSubmittedRecords.length > 0;
      const loggedInUser = getLoggedInUsername() || 'Inspector';
      if (!hasAnyAtAll && !hasCompletedInitialSync) {
        container.innerHTML = `
          <div class="my-rep-empty-state">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            <h4>Loading Submitted Data...</h4>
            <p>Syncing lab test records from Database</p>
          </div>
        `;
        return;
      }
      container.innerHTML = `
        <div class="my-rep-empty-state">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2" />
            <path d="M8.5 2h7" />
            <path d="M7 16h10" />
          </svg>
          <h4>${hasAnyAtAll ? 'No Matching Lab Tests' : `No Entries Found for ${escapeHtml(loggedInUser)}`}</h4>
          <p>${hasAnyAtAll ? 'Try adjusting your filters or search query.' : 'You currently have <strong>0 submitted lab tests</strong> in the database.'}</p>
          <div style="display: flex; gap: 8px; justify-content: center; margin-top: 14px;">
            ${hasAnyAtAll ? '<button type="button" class="date-preset-pill active" id="emptyResetFiltersBtn">Reset Filters</button>' : ''}
            <a href="lab-test.html" class="date-preset-pill" style="text-decoration: none; background: #ecfdf5; border-color: #a7f3d0; color: #059669; font-weight: 750;">
              + New Lab Test
            </a>
          </div>
        </div>
      `;
      document.getElementById('emptyResetFiltersBtn')?.addEventListener('click', resetAllFilters);
      return;
    }

    container.innerHTML = records.map((r, recIdx) => {
      const isFail = norm(r.result) === 'FAIL';
      const statusBadge = isFail
        ? '<span class="mec-status-badge mec-status-repair">✕ Fail</span>'
        : '<span class="mec-status-badge mec-status-approved">✓ Pass</span>';

      const typeUpper = norm(r.type);
      const typeChip = `<span class="lab-rep-chip ${typeUpper === 'INTERNAL' ? 'type-internal' : 'type-external'}">${escapeHtml(r.type || 'LAB')}</span>`;

      const ttUpper = norm(r.testType);
      const ttClass = ttUpper === 'PHYSICAL' ? 'tt-physical' : (ttUpper === 'CHEMICAL' ? 'tt-chemical' : 'tt-other');
      const ttChip = r.testType ? `<span class="lab-rep-chip ${ttClass}">${escapeHtml(r.testType)}</span>` : '';

      const slLabel = r.slNo ? `SL ${escapeHtml(r.slNo)}` : 'TEST';
      const inhouseText = formatDDMMYYYY(r.materialInhouseDate);
      const etdText = formatDDMMYYYY(r.etd);
      const invText = String(r.invoiceNo || '').trim();
      const testingDateText = formatDDMMYYYY(r.testingDate);
      const topRightBadge = inhouseText
        ? `<span class="lab-rep-etd">Inhouse: ${escapeHtml(inhouseText)}</span>`
        : `<span class="lab-rep-etd">ETD: ${escapeHtml(etdText || '—')}</span>`;
      const extraMetaBadges = [];
      if (inhouseText && etdText) {
        extraMetaBadges.push(`<span class="lab-rep-etd">ETD: ${escapeHtml(etdText)}</span>`);
      }
      if (invText) {
        extraMetaBadges.push(`<span class="lab-rep-etd">Inv: ${escapeHtml(invText)}</span>`);
      }
      if (testingDateText) {
        extraMetaBadges.push(`<span class="lab-rep-etd">Tested: ${escapeHtml(testingDateText)}</span>`);
      }
      const extraMetaRow = extraMetaBadges.length > 0
        ? `<div style="display: flex; flex-wrap: wrap; gap: 6px;">${extraMetaBadges.join('')}</div>`
        : '';

      const commentBox = r.buyerComments
        ? `<div class="lab-rep-comment-box${isFail ? ' is-fail' : ''}"><strong>Remarks:</strong> ${escapeHtml(r.buyerComments)}</div>`
        : '';

      let attachRow = '';
      const photoSources = (Array.isArray(r.attachmentUrls) && r.attachmentUrls.length > 0)
        ? r.attachmentUrls
        : (queuedPhotoMap.get(makeRecordKey(r)) || []);
      if (photoSources.length > 0) {
        const getThumbUrls = (rawUrl) => {
          const clean = String(rawUrl || '').trim();
          if (!clean) return [];
          if (clean.startsWith('data:') || clean.startsWith('blob:')) return [clean];
          const driveId = (window.LabPhotoViewer && typeof window.LabPhotoViewer.extractDriveFileId === 'function')
            ? window.LabPhotoViewer.extractDriveFileId(clean)
            : '';
          if (driveId) {
            return [
              `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w240`,
              `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w240`
            ];
          }
          return [clean];
        };
        const showCountBadge = photoSources.length > 1;
        const buttons = photoSources.map((src, idx) => {
          const urls = getThumbUrls(src);
          const primarySrc = urls[0] || '';
          const fallbackSrc = urls[1] || '';
          const countBadge = showCountBadge ? `<span class="lab-rep-thumb-badge">${idx + 1}</span>` : '';
          return `
          <button type="button" class="lab-rep-photo-link is-thumb" data-rec-idx="${recIdx}" data-photo-idx="${idx}" title="View Photo ${idx + 1}" aria-label="View Photo ${idx + 1}">
            <img class="lab-rep-thumb-img" src="${escapeHtml(primarySrc)}"${fallbackSrc ? ` data-fallback="${escapeHtml(fallbackSrc)}"` : ''} alt="Photo ${idx + 1}" loading="lazy" referrerpolicy="no-referrer">
            <span class="lab-rep-thumb-fallback" hidden>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                <circle cx="8.5" cy="8.5" r="1.5"></circle>
                <polyline points="21 15 16 10 5 21"></polyline>
              </svg>
            </span>
            ${countBadge}
          </button>
        `;
        }).join('');
        attachRow = `<div class="lab-rep-attach-row">${buttons}</div>`;
      } else if (r.attachmentCount > 0) {
        attachRow = `<div class="lab-rep-attach-row"><span class="lab-rep-chip tt-other">${r.attachmentCount} Photo(s) Queued</span></div>`;
      }

      const syncTag = r.syncStatus === 'pending' ? ' • Syncing' : '';
      const subIdRow = r.submissionId
        ? `<div class="lab-rep-id-row">
             <span class="lab-rep-id-label">Submission ID</span>
             <span class="lab-rep-id-badge">${escapeHtml(r.submissionId)}</span>
           </div>`
        : '';

      return `
        <article class="my-entry-card">
          <div class="lab-rep-card-top">
            <div class="lab-rep-pills-left">
              <span class="lab-rep-sl">${slLabel}</span>
              ${typeChip}
              ${ttChip}
            </div>
            ${statusBadge}
          </div>

          ${subIdRow}

          <div class="lab-rep-buyer-row">
            <div class="lab-rep-buyer-mat">${escapeHtml(r.buyer)} <span>&bull; ${escapeHtml(r.materials)}</span></div>
            ${topRightBadge}
          </div>
          ${extraMetaRow}

          <div class="lab-rep-details-title">${escapeHtml(r.testingDetails)}</div>
          ${r.testingStandard ? `<div class="lab-rep-standard-box"><strong>Standard:</strong> ${escapeHtml(r.testingStandard)}</div>` : ''}
          ${commentBox}
          ${attachRow}

          <div class="lab-rep-footer-meta">
            <span>By: ${escapeHtml(r.submittedBy || 'Inspector')}${syncTag}</span>
            <span>${escapeHtml(r.timestampDisplay || (r.syncStatus === 'pending' ? 'Pending sync' : ''))}</span>
          </div>
        </article>
      `;
    }).join('');
  }

  function resetAllFilters() {
    activeQuickFilter = 'ALL';
    buyerFilter = '';
    materialFilter = '';
    etdFrom = '';
    etdTo = '';
    searchQuery = '';

    document.querySelectorAll('#labRepQuickPills .date-preset-pill').forEach(p => {
      p.classList.toggle('active', p.dataset.filter === 'ALL');
    });

    const bSel = document.getElementById('repBuyerFilter');
    const mSel = document.getElementById('repMaterialFilter');
    const fEl = document.getElementById('repEtdFrom');
    const tEl = document.getElementById('repEtdTo');
    const sEl = document.getElementById('repSearchInput');
    const scBtn = document.getElementById('repSearchClearBtn');

    if (bSel) bSel.value = '';
    if (mSel) mSel.value = '';
    if (fEl) fEl.value = '';
    if (tEl) tEl.value = '';
    if (sEl) sEl.value = '';
    if (scBtn) scBtn.style.display = 'none';

    applyFiltersAndRender();
    showToast('Filters reset');
  }

  function exportExcelReport() {
    if (!filteredRecords || filteredRecords.length === 0) {
      showToast('No entries to export!');
      return;
    }

    const exportRows = filteredRecords.map((r, i) => ({
      'Sl No': i + 1,
      'Submission ID': r.submissionId,
      'Type': r.type,
      'Buyer': r.buyer,
      'Materials': r.materials,
      'Test SL No.': r.slNo,
      'Test Type': r.testType,
      'Testing Details': r.testingDetails,
      'Testing Standard': r.testingStandard,
      'Result': r.result,
      'Material Inhouse Date': formatDDMMYYYY(r.materialInhouseDate),
      'ETD': formatDDMMYYYY(r.etd),
      'Invoice No.': r.invoiceNo || '',
      'Testing Date': formatDDMMYYYY(r.testingDate),
      'Remarks': r.buyerComments,
      'Attachments': Array.isArray(r.attachmentUrls) ? r.attachmentUrls.join(', ') : '',
      'Submitted By': r.submittedBy,
      'Timestamp': r.timestampDisplay
    }));

    const dateTag = new Date().toISOString().split('T')[0];
    if (typeof XLSX !== 'undefined') {
      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Lab Test Report');
      const filename = `Lab_Test_Submitted_Data_${dateTag}.xlsx`;
      const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([excelBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 10000);
      showToast('Excel report downloaded!');
    } else {
      const headers = Object.keys(exportRows[0]);
      const csvLines = [
        headers.join(','),
        ...exportRows.map(row => headers.map(h => `"${String(row[h] || '').replace(/"/g, '""')}"`).join(','))
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Lab_Test_Submitted_Data_${dateTag}.csv`;
      a.click();
      showToast('CSV report downloaded!');
    }
  }

  function bindEventListeners() {
    document.querySelectorAll('#labRepQuickPills .date-preset-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        activeQuickFilter = pill.dataset.filter || 'ALL';
        document.querySelectorAll('#labRepQuickPills .date-preset-pill').forEach(p => {
          p.classList.toggle('active', p === pill);
        });
        applyFiltersAndRender();
      });
    });

    document.getElementById('repBuyerFilter')?.addEventListener('change', (e) => {
      buyerFilter = e.target.value || '';
      applyFiltersAndRender();
    });

    document.getElementById('repMaterialFilter')?.addEventListener('change', (e) => {
      materialFilter = e.target.value || '';
      applyFiltersAndRender();
    });

    document.getElementById('repEtdFrom')?.addEventListener('change', (e) => {
      etdFrom = e.target.value || '';
      applyFiltersAndRender();
    });

    document.getElementById('repEtdTo')?.addEventListener('change', (e) => {
      etdTo = e.target.value || '';
      applyFiltersAndRender();
    });

    document.getElementById('repFilterResetBtn')?.addEventListener('click', resetAllFilters);

    const searchInput = document.getElementById('repSearchInput');
    const searchClear = document.getElementById('repSearchClearBtn');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value || '';
        if (searchClear) searchClear.style.display = searchQuery ? 'block' : 'none';
        applyFiltersAndRender();
      });
    }
    if (searchClear && searchInput) {
      searchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClear.style.display = 'none';
        applyFiltersAndRender();
      });
    }

    const entriesListEl = document.getElementById('labRepEntriesList');
    entriesListEl?.addEventListener('error', (e) => {
      const img = e.target;
      if (!img || img.tagName !== 'IMG' || !img.classList.contains('lab-rep-thumb-img')) return;
      const fallbackUrl = img.dataset.fallback || '';
      if (fallbackUrl && !img.dataset.triedFallback) {
        img.dataset.triedFallback = '1';
        img.src = fallbackUrl;
        return;
      }
      img.hidden = true;
      const fb = img.parentElement?.querySelector('.lab-rep-thumb-fallback');
      if (fb) fb.hidden = false;
    }, true);

    entriesListEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('.lab-rep-photo-link');
      if (!btn || !window.LabPhotoViewer) return;

      const recIdx = Number(btn.dataset.recIdx);
      const photoIdx = Number(btn.dataset.photoIdx || 0);
      const r = filteredRecords[recIdx];
      if (!r) return;

      const photos = (Array.isArray(r.attachmentUrls) && r.attachmentUrls.length > 0)
        ? r.attachmentUrls
        : (queuedPhotoMap.get(makeRecordKey(r)) || []);

      if (photos.length === 0) {
        showToast('Photo preview unavailable');
        return;
      }

      window.LabPhotoViewer.open({
        photos,
        index: photoIdx,
        title: r.testingDetails || 'Lab Test Photo',
        subtitle: [r.submissionId, r.slNo ? `SL ${r.slNo}` : '', r.buyer].filter(Boolean).join(' • ')
      });
    });

    document.getElementById('labRepSyncBtn')?.addEventListener('click', () => syncSubmittedData(true));
    document.getElementById('repExportExcelBtn')?.addEventListener('click', exportExcelReport);

    window.addEventListener('online', () => syncSubmittedData(false));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        syncSubmittedData(false);
      }
    });
  }

  // ---------- Boot ----------
  initUserProfile();
  bindEventListeners();
  loadCachedRecordsSync();
  populateSelectOptions();
  applyFiltersAndRender();

  // Merge queued offline entries immediately + live sync from Database
  getAllQueuedRecords().then(queued => {
    const userQueued = filterForLoggedInUser(queued);
    if (userQueued.length > 0) {
      const existingKeys = new Set(allSubmittedRecords.map(makeRecordKey));
      let added = false;
      userQueued.forEach(q => {
        if (!existingKeys.has(makeRecordKey(q))) {
          allSubmittedRecords.push(q);
          added = true;
        }
      });
      if (added || queuedPhotoMap.size > 0) {
        if (added) populateSelectOptions();
        applyFiltersAndRender();
      }
    }
  });

  syncSubmittedData(false);
  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      syncSubmittedData(false);
    }
  }, LIVE_POLL_MS);
})();
