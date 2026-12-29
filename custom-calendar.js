// ==========================================
// FMS WORKSPACE — CUSTOM FLAT CALENDAR PICKER
// Converts every <input type="date"> into a clean,
// flat custom date picker (zero gradients).
// ==========================================

(() => {
  'use strict';

  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Custom minimal calendar-with-clock icon matching uploaded design
  function getCalendarIconSvg(size = 18) {
    return `<svg class="fms-cal-clock-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12.9 18.8H3.4A0.9 0.9 0 0 1 2.5 17.9V5.4A0.9 0.9 0 0 1 3.4 4.5H18.1A0.9 0.9 0 0 1 19 5.4V13.0"/>
      <line x1="2.5" y1="8.7" x2="19" y2="8.7"/>
      <line x1="5.7" y1="2.4" x2="5.7" y2="6.1"/>
      <line x1="10.75" y1="2.4" x2="10.75" y2="6.1"/>
      <line x1="15.8" y1="2.4" x2="15.8" y2="6.1"/>
      <circle cx="17.2" cy="17.2" r="4.6"/>
      <polyline points="17.2 14.8 17.2 17.2 19.2 17.2"/>
    </svg>`;
  }

  window.FMS_CALENDAR_ICON_SVG = getCalendarIconSvg;

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function toIso(year, monthIdx, day) {
    return `${year}-${pad(monthIdx + 1)}-${pad(day)}`;
  }

  function parseIso(val) {
    const m = String(val || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    if (mo < 0 || mo > 11 || d < 1 || d > 31) return null;
    return { year: y, month: mo, day: d };
  }

  function formatDisplay(iso) {
    const p = parseIso(iso);
    if (!p) return 'DD/MM/YYYY';
    return `${pad(p.day)}/${pad(p.month + 1)}/${p.year}`;
  }

  function formatHeader(iso) {
    const p = parseIso(iso);
    if (!p) return 'Select Date';
    const dt = new Date(p.year, p.month, p.day);
    return `${WEEKDAYS[dt.getDay()]}, ${pad(p.day)} ${MONTHS_SHORT[p.month]} ${p.year}`;
  }

  function getTodayIso() {
    const now = new Date();
    return toIso(now.getFullYear(), now.getMonth(), now.getDate());
  }

  // ---------- Singleton Modal ----------
  let backdrop = null;
  let headValueEl = null;
  let headLabelEl = null;
  let monthSel = null;
  let yearSel = null;
  let gridEl = null;
  let clearBtn = null;
  let activeInput = null;
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth();

  const nativeValueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  function ensureModal() {
    if (backdrop) return;

    backdrop = document.createElement('div');
    backdrop.className = 'fms-cal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Select date');

    const yearOptions = [];
    for (let y = 2020; y <= 2035; y++) {
      yearOptions.push(`<option value="${y}">${y}</option>`);
    }

    backdrop.innerHTML = `
      <div class="fms-cal-dialog" role="document">
        <div class="fms-cal-head">
          <div class="fms-cal-head-meta">
            <span class="fms-cal-head-label" id="fmsCalHeadLabel">Choose Date</span>
            <span class="fms-cal-head-value" id="fmsCalHeadValue">Select Date</span>
          </div>
          <button type="button" class="fms-cal-close" id="fmsCalCloseBtn" aria-label="Close calendar">&times;</button>
        </div>

        <div class="fms-cal-nav">
          <button type="button" class="fms-cal-nav-btn" id="fmsCalPrevBtn" aria-label="Previous month">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <div class="fms-cal-selects">
            <select class="fms-cal-select" id="fmsCalMonthSel" aria-label="Month">
              ${MONTHS.map((m, i) => `<option value="${i}">${m}</option>`).join('')}
            </select>
            <select class="fms-cal-select" id="fmsCalYearSel" aria-label="Year">
              ${yearOptions.join('')}
            </select>
          </div>
          <button type="button" class="fms-cal-nav-btn" id="fmsCalNextBtn" aria-label="Next month">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>

        <div class="fms-cal-weekdays">
          ${WEEKDAYS.map(w => `<span>${w}</span>`).join('')}
        </div>
        <div class="fms-cal-grid" id="fmsCalGrid"></div>

        <div class="fms-cal-footer">
          <button type="button" class="fms-cal-btn fms-cal-btn-clear" id="fmsCalClearBtn">Clear</button>
          <button type="button" class="fms-cal-btn fms-cal-btn-today" id="fmsCalTodayBtn">Today</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    headLabelEl = backdrop.querySelector('#fmsCalHeadLabel');
    headValueEl = backdrop.querySelector('#fmsCalHeadValue');
    monthSel = backdrop.querySelector('#fmsCalMonthSel');
    yearSel = backdrop.querySelector('#fmsCalYearSel');
    gridEl = backdrop.querySelector('#fmsCalGrid');
    clearBtn = backdrop.querySelector('#fmsCalClearBtn');

    backdrop.querySelector('#fmsCalCloseBtn').addEventListener('click', closeCalendar);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeCalendar();
    });

    backdrop.querySelector('#fmsCalPrevBtn').addEventListener('click', () => {
      viewMonth--;
      if (viewMonth < 0) {
        viewMonth = 11;
        viewYear--;
      }
      renderCalendar();
    });

    backdrop.querySelector('#fmsCalNextBtn').addEventListener('click', () => {
      viewMonth++;
      if (viewMonth > 11) {
        viewMonth = 0;
        viewYear++;
      }
      renderCalendar();
    });

    monthSel.addEventListener('change', () => {
      viewMonth = Number(monthSel.value);
      renderCalendar();
    });

    yearSel.addEventListener('change', () => {
      viewYear = Number(yearSel.value);
      renderCalendar();
    });

    clearBtn.addEventListener('click', () => {
      if (!activeInput) return;
      commitValue(activeInput, '');
      closeCalendar();
    });

    backdrop.querySelector('#fmsCalTodayBtn').addEventListener('click', () => {
      if (!activeInput) return;
      commitValue(activeInput, getTodayIso());
      closeCalendar();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop.classList.contains('open')) {
        closeCalendar();
      }
    });
  }

  function commitValue(input, isoVal) {
    if (nativeValueDesc && nativeValueDesc.set) {
      nativeValueDesc.set.call(input, isoVal);
    } else {
      input.value = isoVal;
    }
    syncTrigger(input);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function renderCalendar() {
    if (!gridEl || !monthSel || !yearSel) return;

    if (!Array.from(yearSel.options).some(o => Number(o.value) === viewYear)) {
      const opt = document.createElement('option');
      opt.value = String(viewYear);
      opt.textContent = String(viewYear);
      yearSel.appendChild(opt);
    }
    monthSel.value = String(viewMonth);
    yearSel.value = String(viewYear);

    const selectedIso = activeInput ? (nativeValueDesc ? nativeValueDesc.get.call(activeInput) : activeInput.value) : '';
    const todayIso = getTodayIso();
    const minIso = activeInput && activeInput.min ? String(activeInput.min).trim() : '';
    const maxIso = activeInput && activeInput.max ? String(activeInput.max).trim() : '';

    if (headValueEl) {
      headValueEl.textContent = formatHeader(selectedIso);
    }

    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const frag = document.createDocumentFragment();
    for (let i = 0; i < 42; i++) {
      let y = viewYear;
      let m = viewMonth;
      let d = 0;
      let outside = false;

      if (i < firstDay) {
        d = prevMonthDays - firstDay + 1 + i;
        m = viewMonth - 1;
        if (m < 0) { m = 11; y--; }
        outside = true;
      } else if (i >= firstDay + daysInMonth) {
        d = i - (firstDay + daysInMonth) + 1;
        m = viewMonth + 1;
        if (m > 11) { m = 0; y++; }
        outside = true;
      } else {
        d = i - firstDay + 1;
      }

      const iso = toIso(y, m, d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fms-cal-day';
      btn.textContent = String(d);
      btn.dataset.iso = iso;

      if (outside) btn.classList.add('is-outside');
      if (iso === todayIso) btn.classList.add('is-today');
      if (iso === selectedIso) btn.classList.add('is-selected');
      if ((minIso && iso < minIso) || (maxIso && iso > maxIso)) {
        btn.disabled = true;
      }

      btn.addEventListener('click', () => {
        if (!activeInput) return;
        commitValue(activeInput, iso);
        closeCalendar();
      });

      frag.appendChild(btn);
    }

    gridEl.innerHTML = '';
    gridEl.appendChild(frag);
  }

  function getFieldLabel(input) {
    if (input.id) {
      const lbl = document.querySelector(`label[for="${input.id}"]`);
      if (lbl) return lbl.textContent.replace(/\*|\(optional\)/gi, '').replace(/\s+/g, ' ').trim();
    }
    const parentGrp = input.closest('.form-group, .date-input-group, .uc-date-field, .brand-date-field');
    const lbl2 = parentGrp ? parentGrp.querySelector('label, .uc-date-lbl, .brand-date-lbl') : null;
    if (lbl2) return lbl2.textContent.replace(/\*|\(optional\)/gi, '').replace(/\s+/g, ' ').trim();
    return input.getAttribute('aria-label') || 'Choose Date';
  }

  function openCalendar(input) {
    if (!input || input.disabled || input.readOnly) return;
    ensureModal();
    activeInput = input;

    const current = nativeValueDesc ? nativeValueDesc.get.call(input) : input.value;
    const parsed = parseIso(current) || parseIso(getTodayIso());
    viewYear = parsed.year;
    viewMonth = parsed.month;

    if (headLabelEl) headLabelEl.textContent = getFieldLabel(input);
    renderCalendar();
    backdrop.classList.add('open');
  }

  function closeCalendar() {
    if (!backdrop) return;
    backdrop.classList.remove('open');
    activeInput = null;
  }

  function syncTrigger(input) {
    const trigger = input._fmsCalTrigger;
    if (!trigger) return;
    const val = nativeValueDesc ? nativeValueDesc.get.call(input) : input.value;
    const textEl = trigger.querySelector('.fms-cal-trigger-text');
    const formatted = formatDisplay(val);
    if (textEl) textEl.textContent = formatted;
    trigger.classList.toggle('has-value', Boolean(parseIso(val)));
    trigger.classList.toggle('is-missing-field', input.classList.contains('is-missing-field'));

    // Also keep any hidden legacy display span in sync
    if (input.id) {
      const legacy = document.getElementById(input.id + '_display');
      if (legacy) {
        legacy.textContent = formatted;
        legacy.classList.toggle('has-value', Boolean(parseIso(val)));
      }
    }
  }

  function enhanceDateInput(input) {
    if (!input || input.dataset.fmsCalReady === '1') return;
    input.dataset.fmsCalReady = '1';

    let wrap = input.closest('.date-field-wrap');
    let isStandalone = false;
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'fms-cal-wrap';
      if (input.classList.contains('date-field')) wrap.classList.add('is-report-field');
      if (input.classList.contains('uc-date-input') || input.classList.contains('brand-date-input')) {
        wrap.classList.add('is-eol-filter');
      }
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);
      isStandalone = true;
    }

    const legacyDisplay = wrap.querySelector('.date-display');
    if (legacyDisplay) legacyDisplay.classList.add('fms-cal-replaced');

    input.classList.add('fms-cal-native');
    input.tabIndex = -1;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'fms-cal-trigger';
    trigger.setAttribute('aria-haspopup', 'dialog');
    const labelText = getFieldLabel(input);
    trigger.setAttribute('aria-label', `${labelText} — Open calendar`);

    const iconSize = isStandalone ? 14 : 18;
    trigger.innerHTML = `<span class="fms-cal-trigger-text">DD/MM/YYYY</span><span class="fms-cal-trigger-icon">${getCalendarIconSvg(iconSize)}</span>`;

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openCalendar(input);
    });

    wrap.appendChild(trigger);
    input._fmsCalTrigger = trigger;

    // Intercept programmatic input.value assignments so trigger always stays synced
    if (nativeValueDesc && nativeValueDesc.configurable !== false) {
      try {
        Object.defineProperty(input, 'value', {
          configurable: true,
          get() {
            return nativeValueDesc.get.call(this);
          },
          set(v) {
            nativeValueDesc.set.call(this, v);
            syncTrigger(this);
          }
        });
      } catch (e) {}
    }

    // Mirror class changes (like .is-missing-field) onto the visible trigger
    if (typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(() => syncTrigger(input));
      mo.observe(input, { attributes: true, attributeFilter: ['class'] });
    }

    input.addEventListener('change', () => syncTrigger(input));
    input.addEventListener('input', () => syncTrigger(input));

    if (input.form) {
      input.form.addEventListener('reset', () => {
        setTimeout(() => syncTrigger(input), 0);
      });
    }

    syncTrigger(input);
  }

  function initAllDateInputs(root = document) {
    root.querySelectorAll('input[type="date"]').forEach(enhanceDateInput);
  }

  window.FMSCustomCalendar = {
    init: initAllDateInputs,
    enhance: enhanceDateInput,
    sync: syncTrigger,
    open: openCalendar,
    close: closeCalendar,
    iconSvg: getCalendarIconSvg
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initAllDateInputs());
  } else {
    initAllDateInputs();
  }
})();
