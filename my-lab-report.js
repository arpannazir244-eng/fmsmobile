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
  let activeQuickFilter = 'ALL'; // ALL | PASS | FAIL | INTERNAL | EXTERNAL | MINE
  let buyerFilter = '';
  let materialFilter = '';
  let etdFrom = '';
  let etdTo = '';
  let searchQuery = '';
  let isSyncing = false;
  let hasCompletedInitialSync = false;
  let pollTimer = null;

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

  function isUserMatch(recordUser, loggedIn) {
    if (!recordUser || !loggedIn) return false;
    const r = String(recordUser).trim().toLowerCase();
    const l = String(loggedIn).trim().toLowerCase();
    if (!r || !l) return false;
    if (r === l || r.includes(l) || l.includes(r)) return true;
    const rTok = r.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
    const lTok = l.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
    if (rTok.length >= 2 && lTok.length >= 2) {
      return rTok[0] === lTok[0] && rTok[rTok.length - 1] === lTok[lTok.length - 1];
    }
    return false;
  }

  function makeRecordKey(r) {
    const slKey = normSl(r.slNo) || norm(r.testingDetails);
    return [norm(r.type), norm(r.buyer), norm(r.materials), String(r.etd || '').trim(), slKey].join('|');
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
    ['heroUserName', 'profileUserName'].forEach(id => {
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

    const flat = [];
    combinedPayloads.forEach(p => {
      if (!p || !Array.isArray(p.tests)) return;
      p.tests.forEach(t => {
        const etdIso = normalizeDateToIso(p.etd || t.etd, '');
        flat.push({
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
          buyerComments: t.buyerComments || '',
          attachmentUrls: [],
          attachmentCount: Array.isArray(t.attachments) ? t.attachments.length : 0,
          submittedBy: p.submittedBy || 'Inspector',
          timestampDisplay: '',
          sortMs: parseTimestampMs(p.clientTimestamp, etdIso) || Date.now(),
          syncStatus: 'pending'
        });
      });
    });
    return flat;
  }

  function loadCachedRecordsSync() {
    try {
      const raw = localStorage.getItem(LAB_SUBMITTED_CACHE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        allSubmittedRecords = parsed.map(r => ({
          ...r,
          sortMs: r.sortMs || parseTimestampMs(r.timestampDisplay, r.etd)
        }));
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
        buyerComments: String(r.buyerComments || '').trim(),
        attachmentUrls: attUrls,
        attachmentCount: attUrls.length,
        submittedBy: String(r.submittedBy || '').trim(),
        timestampDisplay: tsStr,
        sortMs: parseTimestampMs(tsStr, etdIso),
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
        buyerComments: getStr(idxComments),
        attachmentUrls: attUrls,
        attachmentCount: attUrls.length,
        submittedBy: getStr(idxSubmittedBy),
        timestampDisplay: tsStr,
        sortMs: parseTimestampMs(tsStr, etdIso),
        syncStatus: 'synced'
      });
    });
    return out;
  }

  function recordsSignature(list) {
    return list
      .map(r => makeRecordKey(r) + ':' + r.result + ':' + (r.buyerComments || '') + ':' + (r.attachmentCount || 0) + ':' + (r.syncStatus || ''))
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

        const changed = recordsSignature(allSubmittedRecords) !== recordsSignature(merged);
        allSubmittedRecords = merged;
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
    const loggedInUser = (localStorage.getItem('nimbus_username') || 'Inspector').trim();
    const q = searchQuery.trim().toLowerCase();

    const filtered = allSubmittedRecords.filter(r => {
      if (activeQuickFilter === 'PASS' && norm(r.result) !== 'PASS') return false;
      if (activeQuickFilter === 'FAIL' && norm(r.result) !== 'FAIL') return false;
      if (activeQuickFilter === 'INTERNAL' && norm(r.type) !== 'INTERNAL') return false;
      if (activeQuickFilter === 'EXTERNAL' && norm(r.type) !== 'EXTERNAL') return false;
      if (activeQuickFilter === 'MINE' && !isUserMatch(r.submittedBy, loggedInUser)) return false;

      if (buyerFilter && norm(r.buyer) !== norm(buyerFilter)) return false;
      if (materialFilter && norm(r.materials) !== norm(materialFilter)) return false;

      if (etdFrom && (!r.etd || r.etd < etdFrom)) return false;
      if (etdTo && (!r.etd || r.etd > etdTo)) return false;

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
    const uniqueBuyers = new Set();
    const uniqueMaterials = new Set();

    filtered.forEach(r => {
      if (norm(r.result) === 'FAIL') failCount++;
      else passCount++;
      if (r.buyer) uniqueBuyers.add(norm(r.buyer));
      if (r.materials) uniqueMaterials.add(norm(r.materials));
    });

    const passRate = total > 0 ? Math.round((passCount / total) * 100) : 0;

    const elTotal = document.getElementById('kpiLabTotal');
    const elPass = document.getElementById('kpiLabPass');
    const elPassRate = document.getElementById('kpiLabPassRate');
    const elFail = document.getElementById('kpiLabFail');
    const elBuyers = document.getElementById('kpiLabBuyers');
    const elMatSub = document.getElementById('kpiLabMaterialsSub');
    const elCountText = document.getElementById('repResultsCount');
    const elFilterLabel = document.getElementById('activeFilterLabel');

    if (elTotal) elTotal.textContent = formatNumber(total);
    if (elPass) elPass.textContent = formatNumber(passCount);
    if (elPassRate) elPassRate.textContent = `${passRate}% Pass Rate`;
    if (elFail) elFail.textContent = formatNumber(failCount);
    if (elBuyers) elBuyers.textContent = formatNumber(uniqueBuyers.size);
    if (elMatSub) elMatSub.textContent = `${uniqueMaterials.size} Material${uniqueMaterials.size === 1 ? '' : 's'}`;
    if (elCountText) elCountText.textContent = `Showing ${formatNumber(total)} ${total === 1 ? 'entry' : 'entries'}`;

    if (elFilterLabel) {
      const labels = [];
      if (activeQuickFilter !== 'ALL') labels.push(activeQuickFilter);
      if (buyerFilter) labels.push(buyerFilter);
      if (materialFilter) labels.push(materialFilter);
      if (etdFrom || etdTo) labels.push('ETD Range');
      elFilterLabel.textContent = labels.length > 0 ? labels.join(' • ') : 'All Records';
    }

    renderEntryCards(filtered);
  }

  function renderEntryCards(records) {
    const container = document.getElementById('labRepEntriesList');
    if (!container) return;

    if (!records || records.length === 0) {
      const hasAnyAtAll = allSubmittedRecords.length > 0;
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
          <h4>${hasAnyAtAll ? 'No Matching Lab Tests' : 'No Submitted Lab Tests Yet'}</h4>
          <p>${hasAnyAtAll ? 'Try adjusting your filters or search query.' : 'Submitted lab test records will appear here live.'}</p>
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

    container.innerHTML = records.map(r => {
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
      const etdText = formatDDMMYYYY(r.etd) || '—';

      const commentBox = r.buyerComments
        ? `<div class="lab-rep-comment-box${isFail ? ' is-fail' : ''}"><strong>Buyer Comments:</strong> ${escapeHtml(r.buyerComments)}</div>`
        : '';

      let attachRow = '';
      if (Array.isArray(r.attachmentUrls) && r.attachmentUrls.length > 0) {
        const links = r.attachmentUrls.map((u, idx) => `
          <a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer" class="lab-rep-photo-link">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <circle cx="8.5" cy="8.5" r="1.5"></circle>
              <polyline points="21 15 16 10 5 21"></polyline>
            </svg>
            <span>Photo ${idx + 1}</span>
          </a>
        `).join('');
        attachRow = `<div class="lab-rep-attach-row">${links}</div>`;
      } else if (r.attachmentCount > 0) {
        attachRow = `<div class="lab-rep-attach-row"><span class="lab-rep-chip tt-other">${r.attachmentCount} Photo(s) Queued</span></div>`;
      }

      const syncTag = r.syncStatus === 'pending' ? ' • Syncing' : '';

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

          <div class="lab-rep-buyer-row">
            <div class="lab-rep-buyer-mat">${escapeHtml(r.buyer)} <span>&bull; ${escapeHtml(r.materials)}</span></div>
            <span class="lab-rep-etd">ETD: ${escapeHtml(etdText)}</span>
          </div>

          <div class="lab-rep-details-title">${escapeHtml(r.testingDetails)}</div>
          ${r.testingStandard ? `<div class="lab-rep-standard-box"><strong>Standard:</strong> ${escapeHtml(r.testingStandard)}</div>` : ''}
          ${commentBox}
          ${attachRow}

          <div class="lab-rep-footer-meta">
            <span>By: ${escapeHtml(r.submittedBy || 'Inspector')}${syncTag}</span>
            <span>${escapeHtml(r.timestampDisplay || r.submissionId || '')}</span>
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
      'ETD': formatDDMMYYYY(r.etd),
      'Buyer Comments': r.buyerComments,
      'Attachments': Array.isArray(r.attachmentUrls) ? r.attachmentUrls.join(', ') : '',
      'Submitted By': r.submittedBy,
      'Timestamp': r.timestampDisplay
    }));

    const dateTag = new Date().toISOString().split('T')[0];
    if (typeof XLSX !== 'undefined') {
      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Lab Test Report');
      XLSX.writeFile(wb, `Lab_Test_Submitted_Data_${dateTag}.xlsx`);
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
    if (queued.length > 0) {
      const existingKeys = new Set(allSubmittedRecords.map(makeRecordKey));
      let added = false;
      queued.forEach(q => {
        if (!existingKeys.has(makeRecordKey(q))) {
          allSubmittedRecords.push(q);
          added = true;
        }
      });
      if (added) {
        populateSelectOptions();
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
