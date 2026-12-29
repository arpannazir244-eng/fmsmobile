// ==========================================
// FMS WORKSPACE — MAINTENANCE-DAILY TASK
// Google Apps Script Backend (maintenance.gs)
// Spreadsheet: 1_u7xBrG3f1fQOVHSzdvO6YYeK6i5yZ-mAMY5L66wUOw
// Dropdown Sheet: "DROPDOWN" (Column B = LOCATION / Visited At)
// Target Sheet: "Daily Task"
// ==========================================

const SPREADSHEET_ID = '1_u7xBrG3f1fQOVHSzdvO6YYeK6i5yZ-mAMY5L66wUOw';
const DROPDOWN_SHEET_NAME = 'DROPDOWN';
const DAILY_TASK_SHEET_NAME = 'Daily Task';
const ATTACHMENT_FOLDER_NAME = 'FMS Maintenance Attachments';
const FMS_FOOTER_LOGO_BASE64 = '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';

function getFooterLogoBlob_() {
  const bytes = Utilities.base64Decode(FMS_FOOTER_LOGO_BASE64);
  return Utilities.newBlob(bytes, 'image/png', 'fms-workspace-logo.png');
}

const DAILY_TASK_COLUMNS = [
  'Task ID',              // Col A (e.g. MDT-1001)
  'Session ID',           // Col B (unique Sign In session identifier)
  'Visited At',           // Col C (DROPDOWN Column B)
  'Sign In Time',         // Col D (dd/MM/yyyy HH:mm:ss)
  'Submitted / Sign Out', // Col E (dd/MM/yyyy HH:mm:ss)
  'Duration',             // Col F (HH:MM:SS)
  'Observation',          // Col G
  'Priority',             // Col H (Low / Medium / High / Critical)
  'Responsible Name',     // Col I (Optional)
  'Responsible Contact',  // Col J (Optional)
  'Responsible Email',    // Col K (Optional)
  'Deadline',             // Col L (DD/MM/YYYY text)
  'Attached Files',       // Col M (Drive URLs, newline separated)
  'Photos',               // Col N (Drive URLs, newline separated)
  'Submitted By',         // Col O
  'Status',               // Col P ('Signed In' / 'Completed')
  'Action Taken',         // Col Q (What action was taken)
  'Action Taken By',      // Col R (Who took the action)
  'Action Timestamp'      // Col S (dd/MM/yyyy HH:mm:ss)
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

function parseTimestampToDate_(rawVal) {
  if (!rawVal) return null;
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) return rawVal;
  const s = rawVal.toString().trim();
  if (!s) return null;

  // dd/MM/yyyy HH:mm:ss or dd/MM/yyyy HH:mm
  const dmyTime = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmyTime) {
    const d = Number(dmyTime[1]);
    const m = Number(dmyTime[2]) - 1;
    const y = Number(dmyTime[3]);
    const hh = Number(dmyTime[4] || 0);
    const mm = Number(dmyTime[5] || 0);
    const ss = Number(dmyTime[6] || 0);
    return new Date(y, m, d, hh, mm, ss);
  }

  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) return parsed;
  return null;
}

function formatDuration_(startDate, endDate) {
  if (!(startDate instanceof Date) || isNaN(startDate.getTime())) return '00:00:00';
  if (!(endDate instanceof Date) || isNaN(endDate.getTime())) return '00:00:00';
  const totalSec = Math.max(0, Math.floor((endDate.getTime() - startDate.getTime()) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return String(hrs).padStart(2, '0') + ':' + String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
}

function formatDateTime_(dateObj, tz) {
  return Utilities.formatDate(dateObj, tz, 'dd/MM/yyyy HH:mm:ss');
}

function ensureDailyTaskSheet_(ss) {
  let sheet = ss.getSheetByName(DAILY_TASK_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(DAILY_TASK_SHEET_NAME);
  }

  const widths = [110, 200, 140, 160, 165, 100, 280, 105, 160, 135, 190, 120, 260, 260, 150, 115, 260, 160, 165];
  const lastRow = sheet.getLastRow();

  if (lastRow >= 1) {
    // Ensure newly added trailing headers (e.g. Action Taken / Action Taken By / Action Timestamp) exist on existing sheets
    const existingCols = sheet.getLastColumn();
    if (existingCols < DAILY_TASK_COLUMNS.length) {
      const startCol = existingCols + 1;
      const missingHeaders = DAILY_TASK_COLUMNS.slice(existingCols);
      const missRange = sheet.getRange(1, startCol, 1, missingHeaders.length);
      missRange.setValues([missingHeaders]);
      missRange
        .setFontWeight('bold')
        .setBackground('#0d5c3a')
        .setFontColor('#ffffff')
        .setHorizontalAlignment('center')
        .setVerticalAlignment('middle')
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
      for (let c = existingCols; c < widths.length; c++) {
        sheet.setColumnWidth(c + 1, widths[c]);
      }
    } else {
      // Also fill blank header cells for Q–S if sheet had empty formatted columns
      const actionHeaderRange = sheet.getRange(1, 17, 1, 3);
      const actionHeaderVals = actionHeaderRange.getDisplayValues()[0];
      let needsUpdate = false;
      for (let i = 0; i < 3; i++) {
        if (!normText_(actionHeaderVals[i])) {
          actionHeaderVals[i] = DAILY_TASK_COLUMNS[16 + i];
          needsUpdate = true;
        }
      }
      if (needsUpdate) {
        actionHeaderRange.setValues([actionHeaderVals]);
        actionHeaderRange
          .setFontWeight('bold')
          .setBackground('#0d5c3a')
          .setFontColor('#ffffff')
          .setHorizontalAlignment('center')
          .setVerticalAlignment('middle')
          .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
      }
    }
    return sheet;
  }

  const headerRange = sheet.getRange(1, 1, 1, DAILY_TASK_COLUMNS.length);
  headerRange.setValues([DAILY_TASK_COLUMNS]);
  headerRange
    .setFontWeight('bold')
    .setBackground('#0d5c3a')
    .setFontColor('#ffffff')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  sheet.setRowHeight(1, 36);
  sheet.setFrozenRows(1);

  for (let c = 0; c < widths.length; c++) {
    sheet.setColumnWidth(c + 1, widths[c]);
  }

  return sheet;
}

function getVisitedAtLocations_(ss) {
  const sheet = ss.getSheetByName(DROPDOWN_SHEET_NAME);
  if (!sheet) return [];

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();
  const seen = {};
  const list = [];

  for (let i = 0; i < values.length; i++) {
    const val = (values[i][0] || '').toString().trim();
    if (!val) continue;
    const key = normText_(val);
    if (key === 'LOCATION') continue;
    if (!seen[key]) {
      seen[key] = true;
      list.push(val);
    }
  }

  return list;
}

function getEmailRecipients_(ss) {
  const sheet = ss.getSheetByName(DROPDOWN_SHEET_NAME);
  if (!sheet) return [];

  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return [];

  // Column P (index 16) starts at Row 1 (no header row)
  const values = sheet.getRange(1, 16, lastRow, 1).getDisplayValues();
  const seen = {};
  const list = [];

  for (let i = 0; i < values.length; i++) {
    const val = (values[i][0] || '').toString().trim();
    if (!val || val.indexOf('@') < 1) continue;
    const key = val.toLowerCase();
    if (!seen[key]) {
      seen[key] = true;
      list.push(val);
    }
  }

  return list;
}

function buildEmailHtml_(data) {
  const esc = function (s) {
    return (s === undefined || s === null ? '' : s.toString())
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  const FONT_STACK = "'Google Sans', 'Product Sans', Roboto, 'Segoe UI', Arial, sans-serif";
  const MONO_STACK = "'Roboto Mono', 'Courier New', monospace";

  const priorityRaw = (data.priority || '—').toString().trim();
  const pNorm = normText_(priorityRaw);
  let pBg = '#eafaf1';
  let pText = '#0d5c3a';
  let pBorder = '#9fdcb9';
  if (pNorm === 'CRITICAL') {
    pBg = '#fef2f2'; pText = '#991b1b'; pBorder = '#fecaca';
  } else if (pNorm === 'HIGH') {
    pBg = '#fff7ed'; pText = '#9a3412'; pBorder = '#fed7aa';
  } else if (pNorm === 'MEDIUM') {
    pBg = '#fefce8'; pText = '#854d0e'; pBorder = '#fde047';
  } else if (pNorm === 'LOW') {
    pBg = '#f0fdf4'; pText = '#166534'; pBorder = '#bbf7d0';
  }

  const visitedAt = data.visitedAt || '—';
  const duration = data.duration || '00:00:00';
  const deadline = data.deadline || '—';
  const taskIdRaw = (data.taskId || '').toString().trim();
  const hasRealTaskId = Boolean(taskIdRaw && normText_(taskIdRaw) !== 'DRAFT' && normText_(taskIdRaw) !== 'PENDING');
  const signInTime = data.signInTime || '—';
  const submittedTime = data.submittedTime || '—';
  const observation = data.observation || 'No observation provided.';
  const submittedBy = (data.submittedBy || '').toString().trim() || '—';

  const rName = (data.responsibleName || '').toString().trim();
  const rContact = (data.responsibleContact || '').toString().trim();
  const rEmail = (data.responsibleEmail || '').toString().trim();
  const hasResp = Boolean(rName || rContact || rEmail);

  const actionTaken = (data.actionTaken || '').toString().trim();
  const actionBy = (data.actionBy || '').toString().trim();
  const actionTimestamp = (data.actionTimestamp || '').toString().trim();
  const hasAction = Boolean(actionTaken || actionBy);

  // Separate intro message (top) from sign-off signature (bottom)
  let topMsg = (data.customMessage || '').toString().trim();
  let signOffText = '';
  if (topMsg) {
    const sigMatch = topMsg.match(/(?:^|\n)\s*((?:best\s+|warm\s+|kind\s+)?regards,?|thanks\s*(?:&|and)\s*regards,?|sincerely,?)[\s\S]*$/i);
    if (sigMatch) {
      signOffText = sigMatch[0].trim();
      topMsg = topMsg.slice(0, sigMatch.index).trim();
    }
  }
  if (!signOffText) {
    const signer = hasAction ? (actionBy || submittedBy) : submittedBy;
    signOffText = 'Best regards,\n' + (signer !== '—' ? signer + '\n' : '') + 'Maintenance Team — Trio Group';
  }

  const detailRows = [];
  if (hasRealTaskId) {
    detailRows.push(['Task ID', taskIdRaw, true]);
  }
  if (hasAction) {
    detailRows.push(['Action Status', 'Action Done', false, '#15803d']);
  }
  detailRows.push(['Sign In Time', signInTime, false]);
  if (submittedTime && submittedTime !== '—') {
    detailRows.push(['Submitted Time', submittedTime, false]);
  }
  detailRows.push(['Submitted By', submittedBy, false]);

  const detailsHtml = detailRows.map(function (item, idx) {
    const rowBg = idx % 2 === 0 ? '#ffffff' : '#f9fcf9';
    const valColor = item[3] ? item[3] : (item[2] ? '#0d5c3a' : '#173628');
    const valStyle = item[2]
      ? 'font-family:' + MONO_STACK + ';font-weight:700;color:' + valColor + ';'
      : 'font-family:' + FONT_STACK + ';font-weight:' + (item[3] ? '700' : '600') + ';color:' + valColor + ';';
    const borderBottom = idx === detailRows.length - 1 ? '' : 'border-bottom:1px solid #e6efe9;';
    return '<tr>' +
      '<td style="padding:11px 14px;background:' + rowBg + ';' + borderBottom + 'font-family:' + FONT_STACK + ';font-size:12px;font-weight:600;color:#5a7065;width:38%;">' + esc(item[0]) + '</td>' +
      '<td style="padding:11px 14px;background:' + rowBg + ';' + borderBottom + 'font-size:13px;' + valStyle + '">' + esc(item[1]) + '</td>' +
      '</tr>';
  }).join('');

  let actionTakenHtml = '';
  if (hasAction) {
    const actMetaParts = [];
    if (actionBy) actMetaParts.push('<span style="color:#166534;"><strong>Action By:</strong> ' + esc(actionBy) + '</span>');
    if (actionTimestamp) actMetaParts.push('<span style="color:#166534;font-family:' + MONO_STACK + ';font-size:11.5px;"><strong>Timestamp:</strong> ' + esc(actionTimestamp) + '</span>');
    actionTakenHtml =
      '<tr><td style="padding:18px 24px 0;">' +
        '<div style="font-family:' + FONT_STACK + ';font-size:10.5px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#15803d;margin-bottom:8px;">Action Taken</div>' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ecfdf5;border:1px solid #86efac;border-radius:12px;border-left:4px solid #16a34a;">' +
          '<tr><td style="padding:14px 16px;">' +
            '<div style="font-family:' + FONT_STACK + ';font-size:13.5px;font-weight:600;line-height:1.6;color:#143624;white-space:pre-line;">' + esc(actionTaken || '—') + '</div>' +
            (actMetaParts.length > 0
              ? '<div style="margin-top:10px;padding-top:8px;border-top:1px solid #bbf7d0;font-family:' + FONT_STACK + ';font-size:12px;line-height:1.5;">' + actMetaParts.join(' &nbsp;&bull;&nbsp; ') + '</div>'
              : '') +
          '</td></tr>' +
        '</table>' +
      '</td></tr>';
  }

  let respHtml = '';
  if (hasResp) {
    const respRows = [];
    if (rName) {
      respRows.push('<tr><td style="padding:4px 0;font-family:' + FONT_STACK + ';font-size:12px;color:#5a7065;width:96px;">Name</td><td style="padding:4px 0;font-family:' + FONT_STACK + ';font-size:13px;font-weight:700;color:#173628;">' + esc(rName) + '</td></tr>');
    }
    if (rContact) {
      respRows.push('<tr><td style="padding:4px 0;font-family:' + FONT_STACK + ';font-size:12px;color:#5a7065;">Contact No.</td><td style="padding:4px 0;font-family:' + FONT_STACK + ';font-size:13px;font-weight:600;color:#0d5c3a;"><a href="tel:' + esc(rContact) + '" style="color:#0d5c3a;text-decoration:none;">' + esc(rContact) + '</a></td></tr>');
    }
    if (rEmail) {
      respRows.push('<tr><td style="padding:4px 0;font-family:' + FONT_STACK + ';font-size:12px;color:#5a7065;">Email</td><td style="padding:4px 0;font-family:' + FONT_STACK + ';font-size:13px;font-weight:600;color:#0d5c3a;"><a href="mailto:' + esc(rEmail) + '" style="color:#0d5c3a;text-decoration:none;">' + esc(rEmail) + '</a></td></tr>');
    }

    respHtml =
      '<tr><td style="padding:18px 24px 0;">' +
        '<div style="font-family:' + FONT_STACK + ';font-size:10.5px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#0d5c3a;margin-bottom:8px;">Responsible Person</div>' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4fbf7;border:1px solid #d5eadc;border-radius:12px;">' +
          '<tr><td style="padding:12px 16px;">' +
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + respRows.join('') + '</table>' +
          '</td></tr>' +
        '</table>' +
      '</td></tr>';
  }

  let msgHtml = '';
  if (topMsg) {
    const msgLines = topMsg.split(/\r?\n/);
    const renderedMsg = msgLines.map(function (line, idx) {
      const trimmed = line.trim();
      if (!trimmed) {
        return '<div style="height:8px;font-size:0;line-height:0;">&nbsp;</div>';
      }
      if (idx === 0 && /^dear\b/i.test(trimmed)) {
        return '<div style="font-weight:700;color:#0d5c3a;font-size:14.5px;margin-bottom:2px;">' + esc(trimmed) + '</div>';
      }
      return '<div>' + esc(line) + '</div>';
    }).join('');
    msgHtml =
      '<tr><td style="padding:22px 24px 0;">' +
        '<div style="font-family:' + FONT_STACK + ';font-size:14px;line-height:1.65;color:#233d30;">' + renderedMsg + '</div>' +
      '</td></tr>';
  }

  const sigLines = signOffText.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  const sigHtml =
    '<tr><td style="padding:22px 24px 0;">' +
      '<div style="font-family:' + FONT_STACK + ';font-size:13.5px;line-height:1.65;color:#233d30;">' +
        sigLines.map(function (line, i) {
          if (i === 1) {
            return '<div style="font-weight:700;color:#0d5c3a;font-size:14px;margin-top:2px;">' + esc(line) + '</div>';
          }
          if (i >= 2) {
            return '<div style="font-size:12.5px;color:#5a7065;">' + esc(line) + '</div>';
          }
          return '<div>' + esc(line) + '</div>';
        }).join('') +
      '</div>' +
    '</td></tr>';

  return '<!DOCTYPE html>' +
    '<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<link href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;700&display=swap" rel="stylesheet">' +
    '</head>' +
    '<body style="margin:0;padding:0;background:#f4efe4;font-family:' + FONT_STACK + ';-webkit-font-smoothing:antialiased;">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe4;padding:24px 12px;">' +
        '<tr><td align="center">' +
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid ' + (hasAction ? '#86efac' : '#e1e9e3') + ';box-shadow:0 12px 32px ' + (hasAction ? 'rgba(22,163,74,0.12)' : 'rgba(13,92,58,0.08)') + ';">' +

            // Top accent strip
            '<tr><td style="height:5px;background:' + (hasAction ? 'linear-gradient(90deg,#15803d 0%,#22c55e 55%,#15803d 100%)' : 'linear-gradient(90deg,#0d5c3a 0%,#10b981 60%,#0d5c3a 100%)') + ';font-size:0;line-height:0;">&nbsp;</td></tr>' +

            // Header
            '<tr><td style="background:' + (hasAction ? '#15803d' : '#0d5c3a') + ';padding:22px 24px;">' +
              '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
                '<tr>' +
                  '<td valign="middle">' +
                    '<div style="font-family:' + FONT_STACK + ';font-size:21px;font-weight:700;color:#ffffff;line-height:1.25;letter-spacing:-0.2px;">Maintenance-Daily Task</div>' +
                    '<div style="font-family:' + FONT_STACK + ';font-size:12.5px;color:#d1fae5;margin-top:3px;">' + (hasAction ? 'Action Taken &amp; Resolution Update' : 'Daily Visit &amp; Issue Report') + '</div>' +
                  '</td>' +
                  '<td align="right" valign="middle" style="padding-left:12px;">' +
                    (hasAction ? '<div style="margin-bottom:5px;"><span style="display:inline-block;padding:4px 11px;border-radius:999px;background:#dcfce7;border:1px solid #86efac;font-family:' + FONT_STACK + ';font-size:10px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:#14532d;white-space:nowrap;">Action Done</span></div>' : '') +
                    '<span style="display:inline-block;padding:6px 13px;border-radius:999px;background:' + pBg + ';border:1px solid ' + pBorder + ';font-family:' + FONT_STACK + ';font-size:11px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:' + pText + ';white-space:nowrap;">' + esc(priorityRaw) + '</span>' +
                  '</td>' +
                '</tr>' +
              '</table>' +
            '</td></tr>' +

            // Greeting / cover note (top)
            msgHtml +

            // 3-Column Summary Strip (Visited At / Duration / Deadline)
            '<tr><td style="padding:20px 24px 0;">' +
              '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:8px 0;margin:0 -8px;">' +
                '<tr>' +
                  '<td width="33.33%" style="background:#f3faf6;border:1px solid #d5eadc;border-radius:12px;padding:12px 10px;text-align:center;">' +
                    '<div style="font-family:' + FONT_STACK + ';font-size:9.5px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#5a7065;">Visited At</div>' +
                    '<div style="font-family:' + FONT_STACK + ';font-size:15px;font-weight:700;color:#0d5c3a;margin-top:4px;">' + esc(visitedAt) + '</div>' +
                  '</td>' +
                  '<td width="33.33%" style="background:#f3faf6;border:1px solid #d5eadc;border-radius:12px;padding:12px 10px;text-align:center;">' +
                    '<div style="font-family:' + FONT_STACK + ';font-size:9.5px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#5a7065;">Duration</div>' +
                    '<div style="font-family:' + MONO_STACK + ';font-size:14.5px;font-weight:700;color:#0d5c3a;margin-top:4px;">' + esc(duration) + '</div>' +
                  '</td>' +
                  '<td width="33.33%" style="background:#fbf6eb;border:1px solid #ebdcb9;border-radius:12px;padding:12px 10px;text-align:center;">' +
                    '<div style="font-family:' + FONT_STACK + ';font-size:9.5px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#8a6a2a;">Deadline</div>' +
                    '<div style="font-family:' + MONO_STACK + ';font-size:14px;font-weight:700;color:#5c4412;margin-top:4px;">' + esc(deadline) + '</div>' +
                  '</td>' +
                '</tr>' +
              '</table>' +
            '</td></tr>' +

            // Highlighted Observation Callout
            '<tr><td style="padding:18px 24px 0;">' +
              '<div style="font-family:' + FONT_STACK + ';font-size:10.5px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#0d5c3a;margin-bottom:8px;">' + (hasAction ? 'Observation / Issue' : 'Observation') + '</div>' +
              '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf6eb;border-radius:12px;border-left:4px solid #0d5c3a;">' +
                '<tr><td style="padding:14px 16px;font-family:' + FONT_STACK + ';font-size:13.5px;line-height:1.65;color:#173628;white-space:pre-line;">' + esc(observation) + '</td></tr>' +
              '</table>' +
            '</td></tr>' +

            // Action Taken Card (only after action recorded)
            actionTakenHtml +

            // Task Metadata Table
            '<tr><td style="padding:18px 24px 0;">' +
              '<div style="font-family:' + FONT_STACK + ';font-size:10.5px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#0d5c3a;margin-bottom:8px;">Visit Details</div>' +
              '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #d5e6dc;border-radius:12px;overflow:hidden;border-collapse:separate;">' +
                detailsHtml +
              '</table>' +
            '</td></tr>' +

            // Responsible Person Card (optional)
            respHtml +

            // Sign-off signature (bottom)
            sigHtml +

            // Footer (FMS Workspace Logo + Copyright)
            '<tr><td style="padding:20px 24px 0;">' +
              '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e6efe9;">' +
                '<tr><td style="padding:18px 0 22px;text-align:center;">' +
                  '<img src="cid:fmsWorkspaceLogo" alt="Trio Group | FMS Workspace" width="170" style="display:block;margin:0 auto 8px;width:170px;max-width:100%;height:auto;border:0;border-radius:4px;">' +
                  '<div style="font-family:' + FONT_STACK + ';font-size:11px;color:#7a8f84;letter-spacing:0.2px;"><span style="font-family:Arial,Helvetica,sans-serif;font-size:13.5px;line-height:1;vertical-align:-1px;margin-right:2px;">&copy;</span>2026 FMS Workspace - Automation</div>' +
                '</td></tr>' +
              '</table>' +
            '</td></tr>' +

          '</table>' +
        '</td></tr>' +
      '</table>' +
    '</body></html>';
}

function buildMailBlobs_(items, prefix) {
  const blobs = [];
  if (!Array.isArray(items)) return blobs;
  for (let i = 0; i < items.length; i++) {
    const att = items[i];
    if (!att || !att.base64) continue;
    let rawBase64 = att.base64.toString();
    let mime = (att.mimeType || 'application/octet-stream').toString();
    const m = rawBase64.match(/^data:([^;]+);base64,([\s\S]+)$/);
    if (m) {
      mime = m[1] || mime;
      rawBase64 = m[2];
    }
    const bytes = Utilities.base64Decode(rawBase64);
    const name = (att.name || (prefix + '_' + (i + 1))).toString().replace(/[^a-zA-Z0-9._-]/g, '_');
    blobs.push(Utilities.newBlob(bytes, mime, name));
  }
  return blobs;
}

function extractDriveIdFromUrl_(url) {
  if (!url) return '';
  const s = url.toString().trim();
  const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m1) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m2) return m2[1];
  const m3 = s.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m3) return m3[1];
  return '';
}

function fetchDriveBlobsFromUrls_(urls) {
  const blobs = [];
  if (!Array.isArray(urls)) return blobs;
  for (let i = 0; i < urls.length; i++) {
    const id = extractDriveIdFromUrl_(urls[i]);
    if (!id) continue;
    try {
      const f = DriveApp.getFileById(id);
      blobs.push(f.getBlob());
    } catch (e) {}
  }
  return blobs;
}

function sendMaintenanceEmail_(opts) {
  const toList = Array.isArray(opts.to) ? opts.to.filter(Boolean) : [];
  const ccList = Array.isArray(opts.cc) ? opts.cc.filter(Boolean) : [];
  if (toList.length === 0) {
    throw new Error('At least one To email recipient is required.');
  }

  const subject = (opts.subject || 'Maintenance-Daily Task Update').toString().trim();
  const body = (opts.body || '').toString();

  // Reuse pre-decoded blobs if supplied (avoids double base64Decode overhead)
  const blobs = Array.isArray(opts.preDecodedBlobs)
    ? opts.preDecodedBlobs
    : [].concat(
        buildMailBlobs_(opts.attachedFiles, 'file'),
        buildMailBlobs_(opts.photos, 'photo')
      );

  const htmlData = opts.htmlData || {};
  htmlData.inlineAttachmentCount = blobs.length;
  const htmlBody = buildEmailHtml_(htmlData);

  let plainBody = body;
  if (htmlData.actionTaken || htmlData.actionBy) {
    const plainLines = [
      '',
      '--- ACTION TAKEN ---',
      'Status: Action Done'
    ];
    if (htmlData.actionTaken) plainLines.push('Action Taken: ' + htmlData.actionTaken);
    if (htmlData.actionBy) plainLines.push('Action Taken By: ' + htmlData.actionBy);
    if (htmlData.actionTimestamp) plainLines.push('Action Timestamp: ' + htmlData.actionTimestamp);
    if (htmlData.observation) plainLines.push('Observation / Issue: ' + htmlData.observation);
    plainBody = (body ? body + '\n' : '') + plainLines.join('\n');
  }

  const mailOptions = {
    to: toList.join(','),
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
    name: 'FMS Workspace — Maintenance',
    inlineImages: {
      fmsWorkspaceLogo: getFooterLogoBlob_()
    }
  };

  if (ccList.length > 0) {
    mailOptions.cc = ccList.join(',');
  }

  if (blobs.length > 0) {
    mailOptions.attachments = blobs;
  }

  MailApp.sendEmail(mailOptions);
  return { sentTo: toList, sentCc: ccList, attachmentCount: blobs.length };
}

function getAllDailyTasks_(ss, tz) {
  const sheet = ss.getSheetByName(DAILY_TASK_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, DAILY_TASK_COLUMNS.length).getDisplayValues();
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0] && !r[1] && !r[2]) continue;
    out.push({
      taskId: (r[0] || '').toString().trim(),
      sessionId: (r[1] || '').toString().trim(),
      visitedAt: (r[2] || '').toString().trim(),
      signInTime: (r[3] || '').toString().trim(),
      submittedTime: (r[4] || '').toString().trim(),
      duration: (r[5] || '').toString().trim(),
      observation: (r[6] || '').toString().trim(),
      priority: (r[7] || '').toString().trim(),
      responsibleName: (r[8] || '').toString().trim(),
      responsibleContact: (r[9] || '').toString().trim(),
      responsibleEmail: (r[10] || '').toString().trim(),
      deadline: (r[11] || '').toString().trim(),
      attachedFiles: (r[12] || '').toString().trim(),
      photos: (r[13] || '').toString().trim(),
      submittedBy: (r[14] || '').toString().trim(),
      status: (r[15] || '').toString().trim() || 'Completed',
      actionTaken: (r[16] || '').toString().trim(),
      actionBy: (r[17] || '').toString().trim(),
      actionTimestamp: (r[18] || '').toString().trim()
    });
  }
  return out;
}

function getExistingTaskMeta_(sheet) {
  const usedTaskIds = {};
  const sessionRowMap = {};
  const taskRowMap = {};
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { usedTaskIds: usedTaskIds, sessionRowMap: sessionRowMap, taskRowMap: taskRowMap };
  }

  // Read only Columns A & B (Task ID & Session ID) for fast lookup
  const values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (let i = 0; i < values.length; i++) {
    const taskId = normText_(values[i][0]);
    const sessionId = normText_(values[i][1]);
    if (taskId) {
      usedTaskIds[taskId] = true;
      taskRowMap[taskId] = i + 2; // 1-indexed sheet row
    }
    if (sessionId) sessionRowMap[sessionId] = i + 2; // 1-indexed sheet row
  }

  return { usedTaskIds: usedTaskIds, sessionRowMap: sessionRowMap, taskRowMap: taskRowMap };
}

function generateUniqueTaskId_(usedTaskIds) {
  const used = usedTaskIds || {};
  for (let attempt = 0; attempt < 250; attempt++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const candidate = 'MDT-' + num;
    if (!used[normText_(candidate)]) return candidate;
  }
  const ext = 10000 + Math.floor(Math.random() * 90000);
  return 'MDT-' + ext;
}

function findActiveSessionForUser_(sheet, username, tz) {
  if (!username) return null;
  const targetUser = normText_(username);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const values = sheet.getRange(2, 1, lastRow - 1, DAILY_TASK_COLUMNS.length).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    const r = values[i];
    const status = normText_(r[15]);
    const rowUser = normText_(r[14]);
    if (rowUser === targetUser && status === 'SIGNED IN') {
      const signInDate = parseTimestampToDate_(r[3]);
      return {
        taskId: (r[0] || '').toString().trim(),
        sessionId: (r[1] || '').toString().trim(),
        visitedAt: (r[2] || '').toString().trim(),
        signInTimeDisplay: signInDate ? formatDateTime_(signInDate, tz) : (r[3] || '').toString().trim(),
        signInEpochMs: signInDate ? signInDate.getTime() : 0,
        signInIso: signInDate ? signInDate.toISOString() : '',
        submittedBy: (r[14] || '').toString().trim(),
        status: 'Signed In'
      };
    }
  }
  return null;
}

function getOrCreateAttachmentFolder_(ss) {
  try {
    const props = PropertiesService.getScriptProperties();
    const cachedId = props.getProperty('MDT_ATTACHMENT_FOLDER_ID');
    if (cachedId) {
      const folder = DriveApp.getFolderById(cachedId);
      if (folder && !folder.isTrashed()) return folder;
    }
  } catch (e) {}

  let folder = null;
  let parentFolder = null;
  try {
    const ssFile = DriveApp.getFileById(ss.getId());
    const parents = ssFile.getParents();
    if (parents.hasNext()) parentFolder = parents.next();
  } catch (e) {}

  if (parentFolder) {
    const existing = parentFolder.getFoldersByName(ATTACHMENT_FOLDER_NAME);
    folder = existing.hasNext() ? existing.next() : parentFolder.createFolder(ATTACHMENT_FOLDER_NAME);
  } else {
    const existing = DriveApp.getFoldersByName(ATTACHMENT_FOLDER_NAME);
    folder = existing.hasNext() ? existing.next() : DriveApp.createFolder(ATTACHMENT_FOLDER_NAME);
  }

  try {
    PropertiesService.getScriptProperties().setProperty('MDT_ATTACHMENT_FOLDER_ID', folder.getId());
  } catch (e) {}

  return folder;
}

function saveAttachmentsToDrive_(ss, items, prefix, fallbackPrefix) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const folder = getOrCreateAttachmentFolder_(ss);
  const urls = [];

  for (let i = 0; i < items.length; i++) {
    const att = items[i];
    if (!att || !att.base64) continue;

    let rawBase64 = att.base64.toString();
    let detectedMime = (att.mimeType || 'application/octet-stream').toString();

    const dataUriMatch = rawBase64.match(/^data:([^;]+);base64,([\s\S]+)$/);
    if (dataUriMatch) {
      detectedMime = dataUriMatch[1] || detectedMime;
      rawBase64 = dataUriMatch[2];
    }

    const bytes = Utilities.base64Decode(rawBase64);
    const defaultName = (fallbackPrefix || 'file') + '_' + (i + 1);
    const origName = (att.name || defaultName).toString().replace(/[^a-zA-Z0-9._-]/g, '_');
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

function styleStatusCell_(cell, statusLabel) {
  const s = normText_(statusLabel);
  if (s === 'COMPLETED') {
    cell.setBackground('#dcfce7').setFontColor('#166534').setFontWeight('bold');
  } else if (s === 'SIGNED IN') {
    cell.setBackground('#fef3c7').setFontColor('#92400e').setFontWeight('bold');
  }
}

function stylePriorityCell_(cell, priorityLabel) {
  const p = normText_(priorityLabel);
  if (p === 'CRITICAL') {
    cell.setBackground('#fee2e2').setFontColor('#991b1b').setFontWeight('bold');
  } else if (p === 'HIGH') {
    cell.setBackground('#ffedd5').setFontColor('#9a3412').setFontWeight('bold');
  } else if (p === 'MEDIUM') {
    cell.setBackground('#fef9c3').setFontColor('#854d0e').setFontWeight('bold');
  } else if (p === 'LOW') {
    cell.setBackground('#dcfce7').setFontColor('#166534').setFontWeight('bold');
  }
}

// ------------------------------------------------------------------
// GET: Returns dropdown locations + active Sign In session for user
// ------------------------------------------------------------------
function doGet(e) {
  try {
    const ss = getSpreadsheet_();
    const tz = ss.getSpreadsheetTimeZone() || 'Asia/Kolkata';
    const userParam = (e && e.parameter && e.parameter.user) ? e.parameter.user.toString().trim() : '';
    const actionParam = (e && e.parameter && e.parameter.action) ? e.parameter.action.toString().trim().toLowerCase() : '';

    const sheet = ensureDailyTaskSheet_(ss);
    const locations = getVisitedAtLocations_(ss);
    const emails = getEmailRecipients_(ss);
    const activeSession = userParam ? findActiveSessionForUser_(sheet, userParam, tz) : null;

    if (actionParam === 'activesession') {
      return createJsonResponse_({
        success: true,
        activeSession: activeSession
      });
    }

    if (actionParam === 'dropdown') {
      return createJsonResponse_({
        success: true,
        locations: locations,
        emails: emails
      });
    }

    if (actionParam === 'emails') {
      return createJsonResponse_({
        success: true,
        emails: emails
      });
    }

    if (actionParam === 'tasks') {
      return createJsonResponse_({
        success: true,
        tasks: getAllDailyTasks_(ss, tz)
      });
    }

    return createJsonResponse_({
      success: true,
      locations: locations,
      emails: emails,
      activeSession: activeSession
    });
  } catch (error) {
    return createJsonResponse_({
      success: false,
      error: error.toString()
    });
  }
}

// ------------------------------------------------------------------
// POST: Handles Sign In (stopwatch start persisted immediately)
//       and Task Submission (updates Signed In row or inserts new)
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
        error: 'No data received'
      });
    }

    const payload = JSON.parse(e.postData.contents);
    const action = (payload.action || 'submitTask').toString().trim().toLowerCase();
    const ss = getSpreadsheet_();
    const tz = ss.getSpreadsheetTimeZone() || 'Asia/Kolkata';
    const sheet = ensureDailyTaskSheet_(ss);
    const meta = getExistingTaskMeta_(sheet);

    const visitedAt = (payload.visitedAt || '').toString().trim();
    const sessionId = (payload.sessionId || '').toString().trim();
    const submittedBy = (payload.submittedBy || '').toString().trim();

    // ---- ACTION 1: ULTRA-FAST SIGN IN (<1 sec) ----
    if (action === 'signin') {
      if (!visitedAt) {
        return createJsonResponse_({
          success: false,
          error: 'Visited At location is required for Sign In.'
        });
      }

      const finalSessionId = sessionId || ('MSN-' + new Date().getTime());
      const existingRowNum = meta.sessionRowMap[normText_(finalSessionId)];
      if (existingRowNum) {
        return createJsonResponse_({
          success: true,
          duplicate: true,
          sessionId: finalSessionId,
          message: 'Sign In already recorded.'
        });
      }

      const signInDate = parseTimestampToDate_(payload.signInIso || payload.signInTime) || new Date();
      const signInDisplay = formatDateTime_(signInDate, tz);
      const taskId = generateUniqueTaskId_(meta.usedTaskIds);

      // Single appendRow write (prefix "'" keeps Sign In Time as exact text without extra API calls)
      sheet.appendRow([
        taskId,
        finalSessionId,
        visitedAt,
        "'" + signInDisplay,
        '', '', '', '', '', '', '', '', '', '',
        submittedBy,
        'Signed In'
      ]);

      return createJsonResponse_({
        success: true,
        taskId: taskId,
        sessionId: finalSessionId,
        signInTime: signInDisplay,
        signInEpochMs: signInDate.getTime(),
        status: 'Signed In',
        message: 'Sign In recorded in Database.'
      });
    }

    // ---- ACTION 2: SEND MAIL ONLY (Keep task session active) ----
    if (action === 'sendmail') {
      const mailTo = Array.isArray(payload.mailTo) ? payload.mailTo : [];
      const mailCc = Array.isArray(payload.mailCc) ? payload.mailCc : [];
      const mailSubject = (payload.mailSubject || '').toString().trim();
      const mailBody = (payload.mailBody || '').toString();
      const attachedFiles = Array.isArray(payload.attachedFiles) ? payload.attachedFiles : [];
      const photos = Array.isArray(payload.photos) ? payload.photos : [];
      const fileUrls = Array.isArray(payload.fileUrls) ? payload.fileUrls : [];
      const photoUrls = Array.isArray(payload.photoUrls) ? payload.photoUrls : [];

      let mailBlobs = [].concat(
        buildMailBlobs_(attachedFiles, 'file'),
        buildMailBlobs_(photos, 'photo')
      );
      if (mailBlobs.length === 0 && (fileUrls.length > 0 || photoUrls.length > 0)) {
        mailBlobs = [].concat(
          fetchDriveBlobsFromUrls_(fileUrls),
          fetchDriveBlobsFromUrls_(photoUrls)
        );
      }

      const actionTakenParam = (payload.actionTaken || '').toString().trim();
      const actionByParam = (payload.actionBy || '').toString().trim();
      const actionTimestampParam = (payload.actionTimestamp || '').toString().trim();
      const hasActionMail = Boolean(actionTakenParam || actionByParam);

      const mailResult = sendMaintenanceEmail_({
        to: mailTo,
        cc: mailCc,
        subject: mailSubject || ((hasActionMail ? 'Action Taken — ' : '') + 'Maintenance-Daily Task — ' + (visitedAt || 'Update') + ' | ' + Utilities.formatDate(new Date(), tz, 'dd/MM/yyyy HH:mm')),
        body: mailBody,
        preDecodedBlobs: mailBlobs,
        htmlData: {
          taskId: payload.taskId || '',
          visitedAt: visitedAt,
          signInTime: payload.signInTime || '',
          submittedTime: payload.submittedTime || '',
          duration: payload.duration || '',
          priority: payload.priority || '',
          deadline: toDDMMYYYY_(payload.deadline || ''),
          observation: payload.observation || '',
          responsibleName: payload.responsibleName || '',
          responsibleContact: payload.responsibleContact || '',
          responsibleEmail: payload.responsibleEmail || '',
          submittedBy: submittedBy,
          actionTaken: actionTakenParam,
          actionBy: actionByParam,
          actionTimestamp: actionTimestampParam,
          customMessage: mailBody
        }
      });

      return createJsonResponse_({
        success: true,
        mailSent: true,
        sentTo: mailResult.sentTo,
        sentCc: mailResult.sentCc,
        message: 'Email sent successfully.'
      });
    }

    // ---- ACTION 2.5: SAVE ACTION TAKEN (from My Report Action Icon) ----
    if (action === 'submitaction') {
      const taskIdParam = (payload.taskId || '').toString().trim();
      const actionTaken = (payload.actionTaken || '').toString().trim();
      const actionBy = (payload.actionBy || '').toString().trim();

      if (!actionTaken) {
        return createJsonResponse_({
          success: false,
          error: 'Action Taken description is required.'
        });
      }
      if (!actionBy) {
        return createJsonResponse_({
          success: false,
          error: 'Action Taken By name is required.'
        });
      }

      let targetActionRow = 0;
      if (sessionId && meta.sessionRowMap[normText_(sessionId)]) {
        targetActionRow = meta.sessionRowMap[normText_(sessionId)];
      } else if (taskIdParam && meta.taskRowMap[normText_(taskIdParam)]) {
        targetActionRow = meta.taskRowMap[normText_(taskIdParam)];
      }

      if (!targetActionRow) {
        return createJsonResponse_({
          success: false,
          error: 'Matching task record not found in Database.'
        });
      }

      const actionDate = parseTimestampToDate_(payload.actionTimestampIso || payload.actionTimestamp) || new Date();
      const actionTimeDisplay = formatDateTime_(actionDate, tz);

      // Fast single-range write to columns Q–S (Action Taken / Action Taken By / Action Timestamp)
      const actionRange = sheet.getRange(targetActionRow, 17, 1, 3);
      sheet.getRange(targetActionRow, 19, 1, 1).setNumberFormat('@');
      actionRange.setValues([[actionTaken, actionBy, actionTimeDisplay]]);
      actionRange.setVerticalAlignment('middle');
      actionRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);

      return createJsonResponse_({
        success: true,
        taskId: taskIdParam,
        sessionId: sessionId,
        actionTaken: actionTaken,
        actionBy: actionBy,
        actionTimestamp: actionTimeDisplay,
        message: 'Action saved in Database.'
      });
    }

    // ---- ACTION 3: SUBMIT TASK (+ OPTIONAL SEND MAIL FOR 'submitandmail') ----
    const shouldSendMail = action === 'submitandmail';
    const observation = (payload.observation || '').toString().trim();
    const priority = (payload.priority || '').toString().trim();
    const responsibleName = (payload.responsibleName || '').toString().trim();
    const responsibleContact = (payload.responsibleContact || '').toString().trim();
    const responsibleEmail = (payload.responsibleEmail || '').toString().trim();
    const deadline = toDDMMYYYY_(payload.deadline || '');
    const attachedFiles = Array.isArray(payload.attachedFiles) ? payload.attachedFiles : [];
    const photos = Array.isArray(payload.photos) ? payload.photos : [];

    if (!visitedAt) {
      return createJsonResponse_({
        success: false,
        error: 'Visited At location is required.'
      });
    }
    if (!observation) {
      return createJsonResponse_({
        success: false,
        error: 'Observation is required.'
      });
    }
    if (!priority) {
      return createJsonResponse_({
        success: false,
        error: 'Priority is required.'
      });
    }

    const submitDate = parseTimestampToDate_(payload.submittedIso || payload.submittedTime) || new Date();
    const submitDisplay = formatDateTime_(submitDate, tz);
    const existingRowNum = sessionId ? meta.sessionRowMap[normText_(sessionId)] : null;

    let taskId = '';
    let signInDate = parseTimestampToDate_(payload.signInIso || payload.signInTime);
    let signInDisplay = '';
    let targetRow = 0;

    if (existingRowNum) {
      targetRow = existingRowNum;
      taskId = (sheet.getRange(targetRow, 1).getValue() || '').toString().trim() || generateUniqueTaskId_(meta.usedTaskIds);
      const savedSignInRaw = sheet.getRange(targetRow, 4).getValue();
      const savedSignInDate = parseTimestampToDate_(savedSignInRaw);
      if (savedSignInDate) {
        signInDate = savedSignInDate;
      }
      signInDisplay = signInDate ? formatDateTime_(signInDate, tz) : (savedSignInRaw || '').toString().trim();
    } else {
      targetRow = Math.max(2, sheet.getLastRow() + 1);
      taskId = generateUniqueTaskId_(meta.usedTaskIds);
      if (!signInDate) signInDate = submitDate;
      signInDisplay = formatDateTime_(signInDate, tz);
    }

    const durationStr = payload.duration
      ? payload.duration.toString().trim()
      : formatDuration_(signInDate, submitDate);

    // Decode files & photos ONCE and reuse blobs for both Drive storage & Email
    const fileBlobs = buildMailBlobs_(attachedFiles, 'attachment');
    const photoBlobs = buildMailBlobs_(photos, 'photo');
    const allPreDecodedBlobs = fileBlobs.concat(photoBlobs);

    let filesCell = '';
    let uploadedFileUrls = [];
    if (fileBlobs.length > 0) {
      try {
        const folder = getOrCreateAttachmentFolder_(ss);
        fileBlobs.forEach(function (blob, i) {
          const named = blob.copyBlob().setName(taskId + '_FILE_' + (i + 1) + '_' + blob.getName());
          const file = folder.createFile(named);
          try {
            file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          } catch (shareErr) {
            try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e2) {}
          }
          uploadedFileUrls.push(file.getUrl());
        });
        filesCell = uploadedFileUrls.join('\n');
      } catch (fileErr) {
        filesCell = 'File upload error: ' + fileErr.toString();
      }
    }

    let photosCell = '';
    let uploadedPhotoUrls = [];
    if (photoBlobs.length > 0) {
      try {
        const folder = getOrCreateAttachmentFolder_(ss);
        photoBlobs.forEach(function (blob, i) {
          const named = blob.copyBlob().setName(taskId + '_PHOTO_' + (i + 1) + '_' + blob.getName());
          const file = folder.createFile(named);
          try {
            file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          } catch (shareErr) {
            try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e2) {}
          }
          uploadedPhotoUrls.push(file.getUrl());
        });
        photosCell = uploadedPhotoUrls.join('\n');
      } catch (photoErr) {
        photosCell = 'Photo upload error: ' + photoErr.toString();
      }
    }

    const finalSessionId = sessionId || ('MSN-' + submitDate.getTime());
    const finalRowValues = [
      taskId,              // Col A: Task ID
      finalSessionId,      // Col B: Session ID
      visitedAt,           // Col C: Visited At
      signInDisplay,       // Col D: Sign In Time
      submitDisplay,       // Col E: Submitted / Sign Out
      durationStr,         // Col F: Duration
      observation,         // Col G: Observation
      priority,            // Col H: Priority
      responsibleName,     // Col I: Responsible Name
      responsibleContact,  // Col J: Responsible Contact
      responsibleEmail,    // Col K: Responsible Email
      deadline,            // Col L: Deadline (DD/MM/YYYY)
      filesCell,           // Col M: Attached Files
      photosCell,          // Col N: Photos
      submittedBy,         // Col O: Submitted By
      'Completed'          // Col P: Status
    ];

    sheet.getRange(targetRow, 4, 1, 2).setNumberFormat('@');
    sheet.getRange(targetRow, 6, 1, 1).setNumberFormat('@');
    sheet.getRange(targetRow, 10, 1, 1).setNumberFormat('@');
    sheet.getRange(targetRow, 12, 1, 1).setNumberFormat('@');
    const rng = sheet.getRange(targetRow, 1, 1, finalRowValues.length);
    rng.setValues([finalRowValues]);
    rng.setVerticalAlignment('middle');
    rng.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);

    stylePriorityCell_(sheet.getRange(targetRow, 8), priority);
    styleStatusCell_(sheet.getRange(targetRow, 16), 'Completed');

    let mailSent = false;
    let mailError = '';
    if (shouldSendMail) {
      try {
        const mailTo = Array.isArray(payload.mailTo) ? payload.mailTo : [];
        const mailCc = Array.isArray(payload.mailCc) ? payload.mailCc : [];
        sendMaintenanceEmail_({
          to: mailTo,
          cc: mailCc,
          subject: (payload.mailSubject || '').toString().trim() || ('Maintenance-Daily Task — ' + visitedAt + ' [' + priority + '] | ' + Utilities.formatDate(submitDate, tz, 'dd/MM/yyyy HH:mm')),
          body: (payload.mailBody || '').toString(),
          preDecodedBlobs: allPreDecodedBlobs,
          htmlData: {
            taskId: taskId,
            visitedAt: visitedAt,
            signInTime: signInDisplay,
            submittedTime: submitDisplay,
            duration: durationStr,
            priority: priority,
            deadline: deadline,
            observation: observation,
            responsibleName: responsibleName,
            responsibleContact: responsibleContact,
            responsibleEmail: responsibleEmail,
            submittedBy: submittedBy,
            fileUrls: uploadedFileUrls,
            photoUrls: uploadedPhotoUrls,
            customMessage: (payload.mailBody || '').toString()
          }
        });
        mailSent = true;
      } catch (mErr) {
        mailError = mErr.toString();
      }
    }

    return createJsonResponse_({
      success: true,
      taskId: taskId,
      sessionId: finalSessionId,
      duration: durationStr,
      submittedTime: submitDisplay,
      status: 'Completed',
      fileUrls: uploadedFileUrls,
      photoUrls: uploadedPhotoUrls,
      mailSent: mailSent,
      mailError: mailError,
      message: shouldSendMail
        ? (mailSent ? 'Email sent and Daily Task saved in Database.' : 'Daily Task saved in Database, but email failed: ' + mailError)
        : 'Daily Task saved in Database.'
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
// ONE-TIME SETUP: Run once from Apps Script editor to create headers
// on "Daily Task" and authorize Drive attachment folder creation.
// ------------------------------------------------------------------
function setupMaintenance() {
  const ss = getSpreadsheet_();
  const sheet = ensureDailyTaskSheet_(ss);
  const folder = getOrCreateAttachmentFolder_(ss);
  const locations = getVisitedAtLocations_(ss);
  const emails = getEmailRecipients_(ss);
  const quota = MailApp.getRemainingDailyQuota();
  Logger.log('Setup complete. Sheet: ' + sheet.getName() + ', Folder: ' + folder.getName() + ', Locations: ' + locations.length + ', Emails: ' + emails.length + ', Mail Quota: ' + quota);
}
