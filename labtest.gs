// ==========================================
// FMS WORKSPACE — LAB TEST GOOGLE APPS SCRIPT (labtest.gs)
// Spreadsheet: 1dPe4yxFTt9oTVIUq8pnNTe7Fq_IU_ZSwnLJaAq3fbK8
// Master Sheet: "Lab Test Data"
// Target Sheet: "Submitted Data"
// ==========================================

const SPREADSHEET_ID = '1dPe4yxFTt9oTVIUq8pnNTe7Fq_IU_ZSwnLJaAq3fbK8';
const MASTER_SHEET_NAME = 'Lab Test Data';
const SUBMITTED_SHEET_NAME = 'Submitted Data';
const ATTACHMENT_FOLDER_NAME = 'FMS Lab Test Attachments';

const SUBMITTED_COLUMNS = [
  'Submission ID',
  'Type',
  'Buyer',
  'Materials',
  'SL No.',
  'Test Type',
  'Testing Details',
  'Testing Standard',
  'Result (Pass/Fail)',
  'Overall Result',
  'ETD',
  'Buyer Comments',
  'Attachment',
  'Submitted By',
  'Timestamp'
];

function getSpreadsheet_() {
  try {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  } catch (err) {
    return SpreadsheetApp.getActiveSpreadsheet();
  }
}

function createJsonResponse_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function normText_(val) {
  return (val === undefined || val === null ? '' : val.toString()).trim().toUpperCase().replace(/\s+/g, ' ');
}

function normSl_(val) {
  const s = (val === undefined || val === null ? '' : val.toString()).trim();
  if (!s) return '';
  const n = Number(s);
  return !isNaN(n) ? String(n) : normText_(s);
}

function toDDMMYYYY_(dateStr) {
  if (!dateStr) return '';
  if (dateStr instanceof Date && !isNaN(dateStr.getTime())) {
    const day = String(dateStr.getDate()).padStart(2, '0');
    const month = String(dateStr.getMonth() + 1).padStart(2, '0');
    const year = dateStr.getFullYear();
    return day + '/' + month + '/' + year;
  }
  const s = dateStr.toString().trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return isoMatch[3] + '/' + isoMatch[2] + '/' + isoMatch[1];
  }
  const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyMatch) {
    return dmyMatch[1].padStart(2, '0') + '/' + dmyMatch[2].padStart(2, '0') + '/' + dmyMatch[3];
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, '0');
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const year = parsed.getFullYear();
    return day + '/' + month + '/' + year;
  }
  return s;
}

// ------------------------------------------------------------------
// GET: Returns live "Lab Test Data" + "Submitted Data" rows & summary
// ------------------------------------------------------------------
function doGet(e) {
  try {
    const ss = getSpreadsheet_();
    const onlyMode = (e && e.parameter && e.parameter.only) ? e.parameter.only.toString().trim().toLowerCase() : '';

    if (onlyMode === 'submitted') {
      const submittedOnly = getSubmittedRowsAndStats_(ss);
      return createJsonResponse_({
        success: true,
        submittedData: submittedOnly.rows,
        submittedCount: submittedOnly.totalSubmissions,
        submittedCountByUser: submittedOnly.byUser,
        submittedTodayByUser: submittedOnly.todayByUser
      });
    }

    const masterSheet = ss.getSheetByName(MASTER_SHEET_NAME);

    if (!masterSheet) {
      return createJsonResponse_({
        success: false,
        error: '"' + MASTER_SHEET_NAME + '" sheet not found'
      });
    }

    const lastRow = masterSheet.getLastRow();
    const labTestData = [];

    if (lastRow >= 2) {
      const values = masterSheet.getRange(2, 1, lastRow - 1, 7).getValues();
      for (let i = 0; i < values.length; i++) {
        const row = values[i];
        const buyer = row[1] ? row[1].toString().trim() : '';
        const testingDetails = row[2] ? row[2].toString().trim() : '';
        const testType = row[3] ? row[3].toString().trim() : '';
        const testingStandard = row[4] ? row[4].toString().trim() : '';
        const materials = row[5] ? row[5].toString().trim() : '';
        const type = row[6] ? row[6].toString().trim() : '';

        if (!buyer && !testingDetails) continue;

        labTestData.push({
          slNo: row[0] !== '' && row[0] !== null ? row[0] : (i + 1),
          buyer: buyer,
          testingDetails: testingDetails,
          testType: testType,
          testingStandard: testingStandard,
          materials: materials,
          type: type
        });
      }
    }

    const submittedInfo = getSubmittedRowsAndStats_(ss);

    return createJsonResponse_({
      success: true,
      labTestData: labTestData,
      submittedData: submittedInfo.rows,
      submittedCount: submittedInfo.totalSubmissions,
      submittedCountByUser: submittedInfo.byUser,
      submittedTodayByUser: submittedInfo.todayByUser
    });
  } catch (error) {
    return createJsonResponse_({
      success: false,
      error: error.toString()
    });
  }
}

// ------------------------------------------------------------------
// POST: Saves single or multi-test submission into "Submitted Data"
//       Preventing duplicates for same (Type, Buyer, Materials, ETD, SL No.)
// ------------------------------------------------------------------
function doPost(e) {
  const lock = LockService.getScriptLock();
  let lockAcquired = false;

  try {
    lock.waitLock(30000);
    lockAcquired = true;

    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse_({
        success: false,
        error: 'No POST data received'
      });
    }

    const payload = JSON.parse(e.postData.contents);
    const ss = getSpreadsheet_();
    const submittedSheet = ensureSubmittedDataSheet_(ss);

    const type = (payload.type || '').toString().trim();
    const buyer = (payload.buyer || '').toString().trim();
    const materials = (payload.materials || '').toString().trim();
    const topEtd = toDDMMYYYY_(payload.etd || '');
    const fallbackComments = (payload.buyerComments || '').toString().trim();
    const fallbackAttachments = Array.isArray(payload.attachments) ? payload.attachments : [];
    const submittedBy = (payload.submittedBy || '').toString().trim();

    let tests = Array.isArray(payload.tests) ? payload.tests : [];
    if (tests.length === 0 && payload.test && typeof payload.test === 'object') {
      tests = [payload.test];
    }

    if (!type || !buyer || !materials) {
      return createJsonResponse_({
        success: false,
        error: 'Type, Buyer, and Materials are required.'
      });
    }

    if (tests.length === 0) {
      return createJsonResponse_({
        success: false,
        error: 'At least one test result (Pass/Fail) is required.'
      });
    }

    const now = new Date();
    const requestedSubmissionId = (payload.submissionId || '').toString().trim();

    // Read existing rows once for duplicate check (by Type+Buyer+Materials+ETD+SL No.) and Submission ID uniqueness
    const existingKeys = getExistingTestKeys_(submittedSheet);

    let hasFail = false;
    const testsToInsert = [];

    for (let i = 0; i < tests.length; i++) {
      const t = tests[i] || {};
      const itemEtd = toDDMMYYYY_(t.etd || topEtd || '');
      const slNo = t.slNo !== undefined && t.slNo !== null ? t.slNo : '';
      const testingDetails = (t.testingDetails || '').toString().trim();
      const testKey = buildUniqueTestKey_(type, buyer, materials, itemEtd, slNo, testingDetails);

      if (existingKeys.testKeys[testKey]) {
        continue; // Already submitted for this Type/Buyer/Materials/ETD/SL No.
      }

      const rawRes = (t.result || '').toString().trim().toLowerCase();
      const resLabel = rawRes === 'fail' ? 'Fail' : (rawRes === 'pass' ? 'Pass' : (t.result || '').toString().trim());
      if (resLabel === 'Fail') hasFail = true;

      testsToInsert.push({
        slNo: slNo,
        testType: (t.testType || '').toString().trim(),
        testingDetails: testingDetails,
        testingStandard: (t.testingStandard || '').toString().trim(),
        result: resLabel,
        etd: itemEtd,
        buyerComments: (t.buyerComments !== undefined ? t.buyerComments : fallbackComments).toString().trim(),
        attachments: Array.isArray(t.attachments) && t.attachments.length > 0 ? t.attachments : fallbackAttachments
      });
    }

    if (testsToInsert.length === 0) {
      return createJsonResponse_({
        success: true,
        duplicate: true,
        submissionId: requestedSubmissionId,
        message: 'Test item(s) already submitted for this filter and ETD.'
      });
    }

    const normalizedRequestedId = /^LTR-\d{4,}$/i.test(requestedSubmissionId)
      ? requestedSubmissionId.toUpperCase()
      : '';
    const submissionId = (normalizedRequestedId && !existingKeys.submissionIds[normText_(normalizedRequestedId)])
      ? normalizedRequestedId
      : generateUniqueLabSubmissionId_(existingKeys.submissionIds);

    const overallResult = hasFail ? 'Fail' : 'Pass';
    const allUploadedUrls = [];

    const rowsToWrite = testsToInsert.map(function (t, idx) {
      let itemAttachmentCell = '';
      if (t.attachments.length > 0) {
        try {
          const itemPrefix = submissionId + '_SL' + (t.slNo !== '' ? t.slNo : (idx + 1));
          const urls = saveAttachmentsToDrive_(ss, t.attachments, itemPrefix);
          urls.forEach(function (u) { allUploadedUrls.push(u); });
          itemAttachmentCell = urls.join('\n');
        } catch (driveErr) {
          itemAttachmentCell = 'Attachment upload error: ' + driveErr.toString();
        }
      }

      return [
        submissionId,       // Col A: Submission ID
        type,               // Col B: Type (Internal / External)
        buyer,              // Col C: Buyer
        materials,          // Col D: Materials
        t.slNo,             // Col E: SL No.
        t.testType,         // Col F: Test Type
        t.testingDetails,   // Col G: Testing Details
        t.testingStandard,  // Col H: Testing Standard
        t.result,           // Col I: Result (Pass/Fail)
        overallResult,      // Col J: Overall Result
        t.etd,              // Col K: ETD (DD/MM/YYYY text)
        t.buyerComments,    // Col L: Buyer Comments
        itemAttachmentCell, // Col M: Attachment (Drive URL(s))
        submittedBy,        // Col N: Submitted By
        now                 // Col O: Timestamp
      ];
    });

    const startRow = Math.max(2, submittedSheet.getLastRow() + 1);
    // Keep Col K (ETD) formatted as plain text so DD/MM/YYYY never flips locale
    submittedSheet.getRange(startRow, 11, rowsToWrite.length, 1).setNumberFormat('@');

    const targetRange = submittedSheet.getRange(startRow, 1, rowsToWrite.length, SUBMITTED_COLUMNS.length);
    targetRange.setValues(rowsToWrite);
    targetRange.setVerticalAlignment('middle');
    targetRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);

    for (let i = 0; i < rowsToWrite.length; i++) {
      const resultCell = submittedSheet.getRange(startRow + i, 9);
      if (rowsToWrite[i][8] === 'Fail') {
        resultCell.setBackground('#fee2e2').setFontColor('#991b1b').setFontWeight('bold');
      } else if (rowsToWrite[i][8] === 'Pass') {
        resultCell.setBackground('#dcfce7').setFontColor('#166534').setFontWeight('bold');
      }
    }

    return createJsonResponse_({
      success: true,
      submissionId: submissionId,
      rowsInserted: rowsToWrite.length,
      overallResult: overallResult,
      attachmentUrls: allUploadedUrls,
      message: 'Lab test data saved successfully.'
    });
  } catch (error) {
    return createJsonResponse_({
      success: false,
      error: error.toString()
    });
  } finally {
    if (lockAcquired) {
      try { lock.releaseLock(); } catch (e2) {}
    }
  }
}

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
function ensureSubmittedDataSheet_(ss) {
  let sheet = ss.getSheetByName(SUBMITTED_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SUBMITTED_SHEET_NAME);
  }

  const lastRow = sheet.getLastRow();
  const firstVal = lastRow >= 1 ? (sheet.getRange(1, 1).getValue() || '').toString().trim().toLowerCase() : '';
  const hasEtdHeader = lastRow === 1 && sheet.getLastColumn() >= 11 &&
    (sheet.getRange(1, 11).getValue() || '').toString().trim().toLowerCase() === 'etd';

  if (lastRow === 0 || firstVal === '' || (lastRow === 1 && !hasEtdHeader)) {
    const headerRange = sheet.getRange(1, 1, 1, SUBMITTED_COLUMNS.length);
    headerRange.setValues([SUBMITTED_COLUMNS]);
    headerRange
      .setFontWeight('bold')
      .setBackground('#0d5c3a')
      .setFontColor('#ffffff')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    sheet.setRowHeight(1, 34);
    sheet.setFrozenRows(1);

    const widths = [180, 95, 130, 145, 70, 105, 280, 240, 125, 115, 115, 240, 280, 150, 160];
    for (let c = 0; c < widths.length; c++) {
      sheet.setColumnWidth(c + 1, widths[c]);
    }
  }

  return sheet;
}

function generateUniqueLabSubmissionId_(existingSubmissionIds) {
  const used = existingSubmissionIds || {};

  for (let attempt = 0; attempt < 250; attempt++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const candidate = 'LTR-' + num;
    if (!used[normText_(candidate)]) {
      return candidate;
    }
  }

  const start = Math.floor(Math.random() * 9000);
  for (let offset = 0; offset < 9000; offset++) {
    const num = 1000 + ((start + offset) % 9000);
    const candidate = 'LTR-' + num;
    if (!used[normText_(candidate)]) {
      return candidate;
    }
  }

  let ext = 10000 + Math.floor(Math.random() * 90000);
  while (used[normText_('LTR-' + ext)]) {
    ext++;
  }
  return 'LTR-' + ext;
}

function buildUniqueTestKey_(type, buyer, materials, etdDDMMYYYY, slNo, testingDetails) {
  const slPart = normSl_(slNo) || normText_(testingDetails);
  return [normText_(type), normText_(buyer), normText_(materials), normText_(etdDDMMYYYY), slPart].join('|');
}

function getExistingTestKeys_(sheet) {
  const submissionIds = {};
  const testKeys = {};
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { submissionIds: submissionIds, testKeys: testKeys };

  const values = sheet.getRange(2, 1, lastRow - 1, SUBMITTED_COLUMNS.length).getValues();
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const subId = normText_(row[0]);
    if (subId) submissionIds[subId] = true;

    const etdStr = toDDMMYYYY_(row[10]);
    const key = buildUniqueTestKey_(row[1], row[2], row[3], etdStr, row[4], row[6]);
    if (row[1] && row[2] && row[3]) {
      testKeys[key] = true;
    }
  }

  return { submissionIds: submissionIds, testKeys: testKeys };
}

function getOrCreateAttachmentFolder_(ss) {
  try {
    const props = PropertiesService.getScriptProperties();
    const cachedId = props.getProperty('LAB_ATTACHMENT_FOLDER_ID');
    if (cachedId) {
      const folder = DriveApp.getFolderById(cachedId);
      if (folder && !folder.isTrashed()) {
        return folder;
      }
    }
  } catch (e) {}

  let folder = null;
  let parentFolder = null;
  try {
    const ssFile = DriveApp.getFileById(ss.getId());
    const parents = ssFile.getParents();
    if (parents.hasNext()) {
      parentFolder = parents.next();
    }
  } catch (e) {}

  if (parentFolder) {
    const existingInParent = parentFolder.getFoldersByName(ATTACHMENT_FOLDER_NAME);
    folder = existingInParent.hasNext() ? existingInParent.next() : parentFolder.createFolder(ATTACHMENT_FOLDER_NAME);
  } else {
    const existingInRoot = DriveApp.getFoldersByName(ATTACHMENT_FOLDER_NAME);
    folder = existingInRoot.hasNext() ? existingInRoot.next() : DriveApp.createFolder(ATTACHMENT_FOLDER_NAME);
  }

  try {
    PropertiesService.getScriptProperties().setProperty('LAB_ATTACHMENT_FOLDER_ID', folder.getId());
  } catch (e) {}

  return folder;
}

function saveAttachmentsToDrive_(ss, attachments, prefix) {
  const folder = getOrCreateAttachmentFolder_(ss);
  const urls = [];

  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i];
    if (!att || !att.base64) continue;

    let rawBase64 = att.base64.toString();
    let detectedMime = (att.mimeType || 'image/jpeg').toString();

    const dataUriMatch = rawBase64.match(/^data:([^;]+);base64,([\s\S]+)$/);
    if (dataUriMatch) {
      detectedMime = dataUriMatch[1] || detectedMime;
      rawBase64 = dataUriMatch[2];
    }

    const bytes = Utilities.base64Decode(rawBase64);
    const origName = (att.name || ('photo_' + (i + 1) + '.jpg')).toString().replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileName = prefix + '_' + (i + 1) + '_' + origName;
    const blob = Utilities.newBlob(bytes, detectedMime, fileName);
    const file = folder.createFile(blob);

    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {
      try {
        file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr2) {}
    }

    urls.push(file.getUrl());
  }

  return urls;
}

function getSubmittedRowsAndStats_(ss) {
  const sheet = ss.getSheetByName(SUBMITTED_SHEET_NAME);
  const result = { rows: [], totalSubmissions: 0, byUser: {}, todayByUser: {} };
  if (!sheet || sheet.getLastRow() < 2) return result;

  const tz = ss.getSpreadsheetTimeZone();
  const todayStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, SUBMITTED_COLUMNS.length).getValues();

  const seenAll = {};
  const seenByUser = {};
  const seenTodayByUser = {};

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const subId = (r[0] || '').toString().trim();
    const user = (r[13] || '').toString().trim().toUpperCase();
    const rawTs = r[14];
    if (!subId) continue;

    result.rows.push({
      submissionId: subId,
      type: (r[1] || '').toString().trim(),
      buyer: (r[2] || '').toString().trim(),
      materials: (r[3] || '').toString().trim(),
      slNo: r[4],
      testType: (r[5] || '').toString().trim(),
      testingDetails: (r[6] || '').toString().trim(),
      testingStandard: (r[7] || '').toString().trim(),
      result: (r[8] || '').toString().trim(),
      etd: toDDMMYYYY_(r[10]),
      buyerComments: (r[11] || '').toString().trim(),
      attachment: (r[12] || '').toString().trim(),
      submittedBy: (r[13] || '').toString().trim(),
      timestamp: rawTs instanceof Date ? Utilities.formatDate(rawTs, tz, 'dd/MM/yyyy HH:mm') : (rawTs || '').toString()
    });

    seenAll[subId] = true;

    if (user) {
      if (!seenByUser[user]) seenByUser[user] = {};
      seenByUser[user][subId] = true;

      if (rawTs) {
        let ts = rawTs instanceof Date ? rawTs : new Date(rawTs);
        if (!isNaN(ts.getTime())) {
          const tsStr = Utilities.formatDate(ts, tz, 'yyyy-MM-dd');
          if (tsStr === todayStr) {
            if (!seenTodayByUser[user]) seenTodayByUser[user] = {};
            seenTodayByUser[user][subId] = true;
          }
        }
      }
    }
  }

  result.totalSubmissions = Object.keys(seenAll).length;
  Object.keys(seenByUser).forEach(function (u) {
    result.byUser[u] = Object.keys(seenByUser[u]).length;
  });
  Object.keys(seenTodayByUser).forEach(function (u) {
    result.todayByUser[u] = Object.keys(seenTodayByUser[u]).length;
  });

  return result;
}

// ------------------------------------------------------------------
// ONE-TIME SETUP: Run once from the Apps Script editor to initialize
// the "Submitted Data" header row and authorize Google Drive access.
// ------------------------------------------------------------------
function setupLabTest() {
  const ss = getSpreadsheet_();
  const sheet = ensureSubmittedDataSheet_(ss);
  const folder = getOrCreateAttachmentFolder_(ss);
  Logger.log('Setup complete. Sheet: ' + sheet.getName() + ', Drive Folder: ' + folder.getName());
}
