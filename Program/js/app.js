/* ============================================================
   GCA Planner — App Shell: Router, Sidebar, Events, Print
   ============================================================ */

window.GCA = window.GCA || {};

// ── Event Bus ──
window.GCA.events = (function () {
  const listeners = {};
  return {
    on(event, fn) {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(fn);
    },
    emit(event, data) {
      (listeners[event] || []).forEach(fn => fn(data));
    },
  };
})();

// ── Cost Calculations ──
// Rate units that are per-1000sqft (zone area in acres × 43.56 = number of 1000sqft units)
const PER_1000SQFT_UNITS = ['oz/1000sqft', 'lbs/1000sqft'];
// Rate units that are per-acre (zone area in acres directly)
const PER_ACRE_UNITS     = ['lbs/acre', 'oz/acre', 'gal/acre', 'fl.oz/acre', 'pts/acre', 'qt/acre'];

window.GCA.calcAppCost = function (app) {
  const prods = app.products || [];
  const zone  = window.GCA.data.getZoneById(app.zoneId);

  let totalMaterialCost = 0;
  let hasAnyCost = false;
  const lines = [];

  prods.forEach(pr => {
    const p    = window.GCA.data.getProductById(pr.productId);
    const rate = pr.plannedRate;
    if (!p || !rate) return;

    // Derive cost per rate unit: prefer container-based pricing, fall back to legacy costPerUnit
    let costPerRateUnit = null;
    if (p.containerCost != null && p.containerAmount) {
      costPerRateUnit = p.containerCost / p.containerAmount;
    } else if (p.costPerUnit != null) {
      costPerRateUnit = p.costPerUnit;
    }
    if (costPerRateUnit == null) return;

    const unitCost = rate * costPerRateUnit;  // cost per rate-area unit (e.g. per 1000sqft or per acre)
    hasAnyCost = true;

    // Try to calculate total zone cost and containers needed using zone area
    let zoneCost = null;
    let areaUnits = null;
    if (zone && zone.areaAcres) {
      if (PER_1000SQFT_UNITS.includes(pr.plannedRateUnit)) {
        areaUnits = zone.areaAcres * 43.56;
      } else if (PER_ACRE_UNITS.includes(pr.plannedRateUnit)) {
        areaUnits = zone.areaAcres;
      }
      if (areaUnits != null) zoneCost = unitCost * areaUnits;
    }

    const totalProductUsed = areaUnits != null ? rate * areaUnits : null;
    const containersNeeded = (totalProductUsed != null && p.containerAmount)
      ? totalProductUsed / p.containerAmount
      : null;

    totalMaterialCost += zoneCost != null ? zoneCost : unitCost;
    lines.push({ product: p, rate, unitCost, zoneCost, containersNeeded, costPerRateUnit });
  });

  return { hasAnyCost, lines, totalMaterialCost, hasZoneArea: !!(zone && zone.areaAcres) };
};

window.GCA.fmtCurrency = v => '$' + v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// ── Albert Mode ──
window.GCA.albertMode = localStorage.getItem('gca_albert_mode') === '1';

window.GCA.setAlbertMode = function (on) {
  window.GCA.albertMode = on;
  localStorage.setItem('gca_albert_mode', on ? '1' : '0');
  const btn   = document.getElementById('albert-mode-btn');
  const label = document.getElementById('albert-mode-label');
  if (label) label.textContent = on ? 'ON' : 'OFF';
  if (btn)   btn.style.borderColor = on ? '#F7A21B' : '';
  if (btn)   btn.style.color       = on ? '#F7A21B' : '';
};

// ── Toast ──
window.GCA.toast = function (message, type) {
  const el = document.createElement('div');
  el.className = 'toast toast-' + (type || 'success');
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 2800);
};

// ── Modal ──
window.GCA.modal = (function () {
  let _onConfirm = null;

  function show(title, bodyHTML, footerButtons) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHTML;
    const footer = document.getElementById('modal-footer');
    footer.innerHTML = '';
    (footerButtons || []).forEach(btn => {
      const el = document.createElement('button');
      el.className = 'btn ' + (btn.cls || 'btn-secondary');
      el.textContent = btn.label;
      el.addEventListener('click', () => {
        hide();
        if (btn.onClick) btn.onClick();
      });
      footer.appendChild(el);
    });
    document.getElementById('modal-overlay').classList.remove('hidden');
  }

  function confirm(title, bodyHTML, onConfirm, confirmLabel, confirmCls) {
    show(title, bodyHTML, [
      { label: 'Cancel', cls: 'btn-secondary' },
      { label: confirmLabel || 'Confirm', cls: confirmCls || 'btn-danger', onClick: onConfirm },
    ]);
  }

  function hide() {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
    document.getElementById('modal-footer').innerHTML = '';
  }

  return { show, confirm, hide };
})();

// ── Slide Panel ──
window.GCA.slidePanel = (function () {
  function open(title, bodyHTML) {
    document.getElementById('slide-panel-title').textContent = title;
    document.getElementById('slide-panel-body').innerHTML = bodyHTML;
    document.getElementById('slide-panel').classList.add('open');
    document.getElementById('slide-overlay').classList.remove('hidden');
  }

  function close() {
    document.getElementById('slide-panel').classList.remove('open');
    document.getElementById('slide-overlay').classList.add('hidden');
    document.getElementById('slide-panel-body').innerHTML = '';
  }

  function setBody(html) {
    document.getElementById('slide-panel-body').innerHTML = html;
  }

  return { open, close, setBody };
})();

// ── Router ──
const VIEWS = {
  calendar: () => window.GCA.views.calendar.render(document.getElementById('main-content')),
  schedule: () => window.GCA.views.schedule.render(document.getElementById('main-content')),
  products: () => window.GCA.views.products.render(document.getElementById('main-content')),
  history:  () => window.GCA.views.history.render(document.getElementById('main-content')),
  report:   () => window.GCA.views.report.render(document.getElementById('main-content')),
  settings: () => window.GCA.views.settings.render(document.getElementById('main-content')),
};

function getHash() {
  return (location.hash || '#calendar').replace('#', '');
}

function route(hash) {
  const view = hash || getHash();
  const fn = VIEWS[view] || VIEWS.calendar;
  fn();
  updateNav(view);
  // Calendar gets a special class so CSS can make it fill the full viewport
  document.getElementById('main-content').classList.toggle('calendar-view', view === 'calendar');
}

function updateNav(view) {
  document.querySelectorAll('.nav-link').forEach(el => {
    el.classList.toggle('active', el.dataset.view === view);
  });
}

// ── Sidebar / Course Selector ──
function updateSidebarNames() {
  const settings = window.GCA.data.getSettings();
  const superEl  = document.getElementById('sidebar-super-name');
  if (superEl) superEl.textContent = settings.superintendentName ? 'Supt: ' + settings.superintendentName : '';
  document.title = 'SynaPlan — ' + (settings.courseName || 'Golf Course');
  populateCourseSelect();
}

function populateCourseSelect() {
  const sel = document.getElementById('course-select');
  if (!sel) return;
  const courses = window.GCA.data.getCourses();
  const activeId = window.GCA.data.getActiveCourseId();
  sel.innerHTML = courses.map(c =>
    `<option value="${c.id}" ${c.id === activeId ? 'selected' : ''}>${c.name}</option>`
  ).join('');
  // Show/hide delete button (can't delete last course)
  const del = document.getElementById('delete-course-btn');
  if (del) del.style.display = courses.length > 1 ? '' : 'none';
}

async function switchCourse(courseId) {
  await window.GCA.data.setActiveCourseId(courseId);
  updateSidebarNames();
  route(getHash());
}

function promptAddCourse() {
  let capturedName = '';
  window.GCA.modal.show(
    'Add Course',
    `<div class="form-group">
       <label class="form-label">Course Name <span class="required">*</span></label>
       <input id="new-course-name" class="form-control" type="text" placeholder="e.g. Pebble Ridge Golf Club" style="margin-top:4px;">
     </div>`,
    [
      { label: 'Cancel', cls: 'btn-secondary' },
      { label: 'Add Course', cls: 'btn-primary', onClick: async () => {
        if (!capturedName) { window.GCA.toast('Please enter a course name.', 'error'); return; }
        const course = window.GCA.data.saveCourse({ name: capturedName });
        await switchCourse(course.id);
        window.GCA.data.markSeeded();
        window.GCA.toast('Course "' + capturedName + '" created.');
      }},
    ]
  );
  const input = document.getElementById('new-course-name');
  if (input) {
    input.focus();
    input.addEventListener('input', () => { capturedName = input.value.trim(); });
  }
}

function promptRenameCourse() {
  const courses = window.GCA.data.getCourses();
  const active  = courses.find(c => c.id === window.GCA.data.getActiveCourseId());
  if (!active) return;
  let capturedName = active.name;
  window.GCA.modal.show(
    'Rename Course',
    `<div class="form-group">
       <label class="form-label">Course Name</label>
       <input id="rename-course-name" class="form-control" type="text" value="${active.name}" style="margin-top:4px;">
     </div>`,
    [
      { label: 'Cancel', cls: 'btn-secondary' },
      { label: 'Save', cls: 'btn-primary', onClick: () => {
        if (!capturedName) return;
        window.GCA.data.saveCourse({ ...active, name: capturedName });
        const s = window.GCA.data.getSettings();
        window.GCA.data.saveSettings({ ...s, courseName: capturedName });
        updateSidebarNames();
        window.GCA.toast('Course renamed.');
      }},
    ]
  );
  const input = document.getElementById('rename-course-name');
  if (input) {
    input.focus();
    input.select();
    input.addEventListener('input', () => { capturedName = input.value.trim(); });
  }
}

function promptDeleteCourse() {
  const courses = window.GCA.data.getCourses();
  if (courses.length <= 1) return;
  const active = courses.find(c => c.id === window.GCA.data.getActiveCourseId());
  if (!active) return;
  window.GCA.modal.confirm(
    'Delete Course',
    `<p>Permanently delete <strong>${active.name}</strong> and all its zones, products, and applications?</p><p style="margin-top:8px;color:var(--color-danger);">This cannot be undone.</p>`,
    async () => {
      const remaining = courses.filter(c => c.id !== active.id);
      await window.GCA.data.deleteCourse(active.id);
      await switchCourse(remaining[0].id);
      window.GCA.toast('Course deleted.');
    },
    'Delete Course', 'btn-danger'
  );
}

// ── Mixing Sheet ──
window.GCA.openMixingSheet = function (appId) {
  const app = window.GCA.data.getApplicationById(appId);
  if (!app) return;

  const sprayers = window.GCA.data.getSprayers();
  const zone     = window.GCA.data.getZoneById(app.zoneId);
  const d        = new Date((app.scheduledDate || '') + 'T00:00:00');
  const dateStr  = app.scheduledDate ? d.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' }) : '—';

  const sprayerOpts = sprayers.map(s =>
    `<option value="${s.id}">${s.name} — ${s.tankSize} gal @ ${s.sprayRate} ${s.sprayRateUnit}</option>`
  ).join('');

  const html = `
    <div style="display:flex;flex-direction:column;gap:16px;">
      <div style="background:#EFF6FB;border:1px solid var(--color-border);border-radius:6px;padding:12px;">
        <div style="font-weight:700;font-size:15px;">${app.name ? app.name + ' — ' : ''}${dateStr}</div>
        <div style="color:var(--color-text-muted);font-size:13px;margin-top:4px;">
          Zone: ${zone ? zone.name + (zone.areaAcres ? ' (' + zone.areaAcres + ' acres)' : '') : '[Deleted Zone]'}
        </div>
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <label class="form-label">Select Sprayer</label>
        <select id="ms-sprayer-select" class="form-control">
          <option value="">— Rates only (no tank calc) —</option>
          ${sprayerOpts}
        </select>
      </div>
      <div id="ms-table-wrap"></div>
      <div style="display:flex;gap:8px;">
        <button id="ms-print-btn" class="btn btn-primary">&#128438; Print Mixing Sheet</button>
        <button id="ms-close-btn" class="btn btn-secondary">Close</button>
      </div>
    </div>
  `;

  window.GCA.slidePanel.open('Mixing Sheet', html);

  function renderMixingTable(sprayer) {
    const wrap = document.getElementById('ms-table-wrap');
    if (!wrap) return;

    const prods     = app.products || [];
    const areaAcres = zone && zone.areaAcres ? zone.areaAcres : null;

    let areaPerTankAcres = null;
    let tanksNeeded      = null;

    if (sprayer && areaAcres) {
      if (sprayer.sprayRateUnit === 'gal/1000sqft') {
        areaPerTankAcres = sprayer.tankSize / (sprayer.sprayRate * 43.56);
      } else {
        areaPerTankAcres = sprayer.tankSize / sprayer.sprayRate;
      }
      tanksNeeded = Math.ceil(areaAcres / areaPerTankAcres);
    }

    const rows = prods.map(pr => {
      const p = window.GCA.data.getProductById(pr.productId);
      const rate = pr.plannedRate;
      const rateUnit = pr.plannedRateUnit;
      if (!p || !rate) return null;

      let totalQty = null;
      let perTankQty = null;

      if (areaAcres) {
        if (PER_1000SQFT_UNITS.includes(rateUnit))      totalQty = rate * (areaAcres * 43.56);
        else if (PER_ACRE_UNITS.includes(rateUnit))     totalQty = rate * areaAcres;
      }
      if (areaPerTankAcres != null) {
        if (PER_1000SQFT_UNITS.includes(rateUnit))      perTankQty = rate * (areaPerTankAcres * 43.56);
        else if (PER_ACRE_UNITS.includes(rateUnit))     perTankQty = rate * areaPerTankAcres;
      }

      const containersNeeded = (totalQty != null && p.containerAmount)
        ? Math.ceil(totalQty / p.containerAmount * 10) / 10
        : null;

      return { p, rate, rateUnit, totalQty, perTankQty, containersNeeded };
    }).filter(Boolean);

    let tableHtml = `
      ${sprayer ? `
        <div style="display:flex;gap:24px;flex-wrap:wrap;background:#fff;border:1px solid var(--color-border);border-radius:6px;padding:12px;font-size:13px;">
          <div><span class="text-muted">Sprayer:</span> <strong>${sprayer.name}</strong></div>
          <div><span class="text-muted">Tank:</span> <strong>${sprayer.tankSize} gal</strong></div>
          <div><span class="text-muted">Spray Rate:</span> <strong>${sprayer.sprayRate} ${sprayer.sprayRateUnit}</strong></div>
          ${areaPerTankAcres ? `<div><span class="text-muted">Coverage/Tank:</span> <strong>${areaPerTankAcres.toFixed(2)} acres</strong></div>` : ''}
          ${tanksNeeded     ? `<div><span class="text-muted">Tanks Needed:</span> <strong style="color:var(--color-primary);font-size:15px;">${tanksNeeded}</strong></div>` : ''}
        </div>` : ''}
      <div style="overflow-x:auto;border:1px solid var(--color-border);border-radius:6px;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#EFF6FB;">
              <th style="padding:8px;text-align:left;font-weight:700;">Product</th>
              <th style="padding:8px;text-align:right;font-weight:700;">Rate</th>
              ${sprayer ? `<th style="padding:8px;text-align:right;font-weight:700;background:#FFF3DC;">Per Tank</th>` : ''}
              <th style="padding:8px;text-align:right;font-weight:700;">Total (Zone)</th>
              ${rows.some(r => r.containersNeeded) ? `<th style="padding:8px;text-align:right;font-weight:700;">Containers</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr style="border-top:1px solid var(--color-border);">
                <td style="padding:8px;">
                  <div style="font-weight:600;">${r.p.name}</div>
                  <div style="font-size:11px;color:var(--color-text-muted);">${r.p.containerSize || ''}</div>
                </td>
                <td style="padding:8px;text-align:right;white-space:nowrap;">${r.rate} ${r.rateUnit}</td>
                ${sprayer ? `<td style="padding:8px;text-align:right;font-weight:700;background:#FFFBF0;white-space:nowrap;">${r.perTankQty != null ? r.perTankQty.toFixed(2) + ' ' + r.rateUnit.split('/')[0] : '—'}</td>` : ''}
                <td style="padding:8px;text-align:right;white-space:nowrap;">${r.totalQty != null ? r.totalQty.toFixed(2) + ' ' + r.rateUnit.split('/')[0] : '—'}</td>
                ${rows.some(rr => rr.containersNeeded) ? `<td style="padding:8px;text-align:right;white-space:nowrap;">${r.containersNeeded != null ? r.containersNeeded + (r.p.containerSize ? ' × ' + r.p.containerSize : '') : '—'}</td>` : ''}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${!areaAcres ? `<div style="font-size:12px;color:var(--color-text-muted);margin-top:4px;">&#9432; Zone area not set — add acres in Settings to enable total quantity calculations.</div>` : ''}
    `;
    wrap.innerHTML = tableHtml;
  }

  renderMixingTable(null);

  document.getElementById('ms-sprayer-select').addEventListener('change', function () {
    const sprayer = this.value ? window.GCA.data.getSprayerById(this.value) : null;
    renderMixingTable(sprayer);
  });

  document.getElementById('ms-close-btn').addEventListener('click', () => window.GCA.slidePanel.close());

  document.getElementById('ms-print-btn').addEventListener('click', () => {
    const sprayerId = document.getElementById('ms-sprayer-select').value;
    const sprayer   = sprayerId ? window.GCA.data.getSprayerById(sprayerId) : null;
    printMixingSheet(app, sprayer);
  });
};

function printMixingSheet(app, sprayer) {
  const settings  = window.GCA.data.getSettings();
  const zone      = window.GCA.data.getZoneById(app.zoneId);
  const prods     = app.products || [];
  const areaAcres = zone && zone.areaAcres ? zone.areaAcres : null;
  const d         = new Date((app.scheduledDate || '') + 'T00:00:00');
  const dateStr   = app.scheduledDate ? d.toLocaleDateString('en-US', { month:'long', day:'numeric', year:'numeric' }) : '—';

  let areaPerTankAcres = null;
  let tanksNeeded      = null;

  if (sprayer && areaAcres) {
    areaPerTankAcres = sprayer.sprayRateUnit === 'gal/1000sqft'
      ? sprayer.tankSize / (sprayer.sprayRate * 43.56)
      : sprayer.tankSize / sprayer.sprayRate;
    tanksNeeded = Math.ceil(areaAcres / areaPerTankAcres);
  }

  const productRows = prods.map(pr => {
    const p = window.GCA.data.getProductById(pr.productId);
    if (!p || !pr.plannedRate) return null;
    const rate     = pr.plannedRate;
    const rateUnit = pr.plannedRateUnit;
    const unit     = rateUnit.split('/')[0];

    let totalQty   = null;
    let perTankQty = null;
    if (areaAcres) {
      if (PER_1000SQFT_UNITS.includes(rateUnit))  totalQty = rate * (areaAcres * 43.56);
      else if (PER_ACRE_UNITS.includes(rateUnit)) totalQty = rate * areaAcres;
    }
    if (areaPerTankAcres != null) {
      if (PER_1000SQFT_UNITS.includes(rateUnit))  perTankQty = rate * (areaPerTankAcres * 43.56);
      else if (PER_ACRE_UNITS.includes(rateUnit)) perTankQty = rate * areaPerTankAcres;
    }
    const containers = (totalQty != null && p.containerAmount)
      ? Math.ceil((totalQty / p.containerAmount) * 10) / 10 : null;

    return { p, rate, rateUnit, unit, totalQty, perTankQty, containers };
  }).filter(Boolean);

  const html = `
    <div class="mixing-sheet">
      <div class="mixing-sheet-header">
        <div class="mixing-sheet-title">MIXING SHEET</div>
        <div class="mixing-sheet-course">${settings.courseName || ''}</div>
      </div>

      <div class="mixing-sheet-meta">
        <table class="mixing-meta-table">
          <tr><td>Date:</td><td><strong>${dateStr}</strong></td><td>Application:</td><td><strong>${app.name || '—'}</strong></td></tr>
          <tr><td>Zone:</td><td><strong>${zone ? zone.name : '[Deleted]'}${areaAcres ? ' (' + areaAcres + ' acres)' : ''}</strong></td>
              <td>Status:</td><td><strong>${app.status}</strong></td></tr>
          ${sprayer ? `
          <tr><td>Sprayer:</td><td><strong>${sprayer.name}</strong></td>
              <td>Tank Size:</td><td><strong>${sprayer.tankSize} gallons</strong></td></tr>
          <tr><td>Spray Rate:</td><td><strong>${sprayer.sprayRate} ${sprayer.sprayRateUnit}</strong></td>
              ${areaPerTankAcres ? `<td>Coverage/Tank:</td><td><strong>${areaPerTankAcres.toFixed(2)} acres</strong></td>` : '<td></td><td></td>'}
          </tr>
          ${tanksNeeded ? `<tr><td colspan="4" style="padding-top:4px;"><strong style="font-size:16px;">TANKS REQUIRED: ${tanksNeeded}</strong></td></tr>` : ''}
          ` : ''}
        </table>
      </div>

      <div class="mixing-sheet-section-title">${sprayer ? 'PRODUCT MIX — PER TANK' : 'PRODUCT RATES'}</div>
      <table class="mixing-product-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Rate</th>
            ${sprayer ? `<th>Per Tank</th>` : ''}
            <th>Total (Zone)</th>
            <th>Containers</th>
          </tr>
        </thead>
        <tbody>
          ${productRows.map(r => `
            <tr>
              <td>
                <strong>${r.p.name}</strong><br>
                <span style="font-size:10px;color:#666;">${r.p.activeIngredient || ''}</span>
              </td>
              <td>${r.rate} ${r.rateUnit}</td>
              ${sprayer ? `<td class="mixing-highlight">${r.perTankQty != null ? '<strong>' + r.perTankQty.toFixed(2) + ' ' + r.unit + '</strong>' : '—'}</td>` : ''}
              <td>${r.totalQty != null ? r.totalQty.toFixed(2) + ' ' + r.unit : '—'}</td>
              <td>${r.containers != null ? r.containers + (r.p.containerSize ? ' × ' + r.p.containerSize : '') : '—'}</td>
            </tr>`).join('')}
        </tbody>
      </table>

      ${sprayer && tanksNeeded ? `
      <div class="mixing-sheet-section-title" style="margin-top:16px;">FILL INSTRUCTIONS</div>
      <ol class="mixing-instructions">
        ${productRows.map(r => r.perTankQty != null
          ? `<li>Add <strong>${r.perTankQty.toFixed(2)} ${r.unit}</strong> of <strong>${r.p.name}</strong> per tank</li>`
          : '').join('')}
        <li>Fill tank to <strong>${sprayer.tankSize} gallons</strong> with water and agitate</li>
        <li>Apply to cover <strong>${areaPerTankAcres.toFixed(2)} acres</strong> per tank</li>
        <li>Repeat for all <strong>${tanksNeeded} tanks</strong></li>
      </ol>` : ''}

      ${app.notes ? `<div class="mixing-notes"><strong>Notes:</strong> ${app.notes}</div>` : ''}

      <div class="mixing-sheet-signatures">
        <div class="mixing-sig-block">
          <div class="mixing-sig-line"></div>
          <div class="mixing-sig-label">Applicator Signature</div>
        </div>
        <div class="mixing-sig-block">
          <div class="mixing-sig-line"></div>
          <div class="mixing-sig-label">Date Applied</div>
        </div>
        <div class="mixing-sig-block">
          <div class="mixing-sig-line"></div>
          <div class="mixing-sig-label">Supervisor</div>
        </div>
      </div>

      <div class="mixing-sheet-footer">${settings.courseName} — Generated ${new Date().toLocaleDateString()} — Keep with spray records</div>
    </div>
  `;

  const container = document.getElementById('print-container');
  container.innerHTML = html;
  window.print();
  window.addEventListener('afterprint', function handler() {
    container.innerHTML = '';
    window.removeEventListener('afterprint', handler);
  }, { once: true });
}

// ── Print Report ──
window.GCA.preparePrintView = preparePrintView;
function preparePrintView() {
  const settings = window.GCA.data.getSettings();
  const allApps  = window.GCA.data.getApplications();
  const year     = new Date().getFullYear();
  const yearStr  = String(year);

  const yearApps = allApps.filter(a => a.scheduledDate && a.scheduledDate.startsWith(yearStr));

  const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  // ── Per-app cost helper ──
  function appCostInfo(app) { return window.GCA.calcAppCost(app); }

  // ── Build product order summary ──
  // Accumulate total quantity, containers, and cost per product across the entire year
  const productTotals = {}; // productId → { product, rateUnit, totalQty, totalContainers, totalCost }
  const typeTotals    = {}; // type string → totalCost
  const zoneTotals    = {}; // zoneId → { zone, totalCost }

  yearApps.forEach(app => {
    const zone  = window.GCA.data.getZoneById(app.zoneId);
    const prods = app.products || [];
    prods.forEach(pr => {
      const p = window.GCA.data.getProductById(pr.productId);
      if (!p || !pr.plannedRate) return;

      let areaUnits = null;
      if (zone && zone.areaAcres) {
        if (PER_1000SQFT_UNITS.includes(pr.plannedRateUnit)) areaUnits = zone.areaAcres * 43.56;
        else if (PER_ACRE_UNITS.includes(pr.plannedRateUnit))  areaUnits = zone.areaAcres;
      }

      const totalQty = areaUnits != null ? pr.plannedRate * areaUnits : null;
      const costPerUnit = (p.containerCost != null && p.containerAmount)
        ? p.containerCost / p.containerAmount
        : (p.costPerUnit || null);
      const appCost      = (totalQty != null && costPerUnit) ? totalQty * costPerUnit : null;
      const containers   = (totalQty != null && p.containerAmount) ? totalQty / p.containerAmount : null;

      if (!productTotals[p.id]) {
        productTotals[p.id] = { product: p, rateUnit: pr.plannedRateUnit, totalQty: 0, totalContainers: 0, totalCost: 0, hasArea: false };
      }
      const pt = productTotals[p.id];
      if (totalQty    != null) { pt.totalQty        += totalQty;    pt.hasArea = true; }
      if (containers  != null)   pt.totalContainers += containers;
      if (appCost     != null)   pt.totalCost       += appCost;

      // Accumulate by product type
      if (appCost != null) {
        typeTotals[p.type] = (typeTotals[p.type] || 0) + appCost;
      }
    });

    // Accumulate by zone (use full app cost to avoid per-product double-counting)
    const ci = appCostInfo(app);
    if (ci.hasAnyCost && ci.totalMaterialCost > 0) {
      const zid = app.zoneId;
      if (!zoneTotals[zid]) zoneTotals[zid] = { zone, totalCost: 0 };
      zoneTotals[zid].totalCost += ci.totalMaterialCost;
    }
  });

  const orderRows = Object.values(productTotals).sort((a, b) => a.product.name.localeCompare(b.product.name));
  const grandTotal = orderRows.reduce((sum, r) => sum + (r.totalCost || 0), 0);
  const hasCostData = orderRows.some(r => r.totalCost > 0);

  // ── Cover page ──
  let html = `
    <div class="print-cover">
      <div class="print-cover-logo">&#9968;</div>
      <div class="print-cover-title">${settings.courseName || 'Golf Course'}</div>
      <div class="print-cover-subtitle">Fertilizer &amp; Chemical Application Plan</div>
      <div class="print-cover-meta">
        <div><strong>Year:</strong> ${year}</div>
        <div><strong>Superintendent:</strong> ${settings.superintendentName || ''}</div>
        <div><strong>Generated:</strong> ${new Date().toLocaleDateString()}</div>
        <div><strong>Total Applications:</strong> ${yearApps.length}</div>
        ${hasCostData ? `<div><strong>Estimated Year Cost:</strong> ${window.GCA.fmtCurrency(grandTotal)}</div>` : ''}
      </div>
    </div>
  `;

  // ── Monthly application tables ──
  MONTH_NAMES.forEach((monthName, i) => {
    const mPrefix = `${year}-${String(i+1).padStart(2,'0')}`;
    const mApps   = yearApps.filter(a => a.scheduledDate.startsWith(mPrefix))
                            .sort((a,b) => a.scheduledDate.localeCompare(b.scheduledDate));

    html += `<div class="print-month">`;
    html += `<div class="print-month-header">${monthName} ${year}</div>`;

    if (mApps.length === 0) {
      html += `<div class="print-empty-month">No applications scheduled this month.</div>`;
    } else {
      // Calculate month subtotal
      const monthCost = mApps.reduce((sum, app) => {
        const ci = appCostInfo(app);
        return sum + (ci.hasAnyCost ? ci.totalMaterialCost : 0);
      }, 0);

      html += `
        <table class="print-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Name</th>
              <th>Zone</th>
              <th>Product</th>
              <th>Type</th>
              <th>Planned Rate</th>
              <th>Actual Rate</th>
              <th>Status</th>
              <th>Applicator</th>
              <th style="text-align:right;">Est. Cost</th>
            </tr>
          </thead>
          <tbody>
      `;

      mApps.forEach(app => {
        const zone    = window.GCA.data.getZoneById(app.zoneId);
        const prods   = app.products || [];
        const d       = new Date(app.scheduledDate + 'T00:00:00');
        const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const rowCls  = `print-row-${app.status}`;
        const ci      = appCostInfo(app);

        if (prods.length === 0) {
          html += `<tr class="${rowCls}">
            <td>${dateStr}</td>
            <td>${app.name || ''}</td>
            <td>${zone ? zone.name : '[Deleted]'}</td>
            <td colspan="2">—</td><td>—</td><td>—</td>
            <td>${app.status}</td><td>${app.applicatorName || '-'}</td><td>—</td>
          </tr>`;
        } else {
          prods.forEach((pr, idx) => {
            const product  = window.GCA.data.getProductById(pr.productId);
            const costLine = ci.lines.find(l => l.product && l.product.id === (product && product.id));
            const costStr  = costLine
              ? window.GCA.fmtCurrency(costLine.zoneCost != null ? costLine.zoneCost : costLine.unitCost)
              : '—';
            html += `<tr class="${rowCls}">
              <td>${idx === 0 ? dateStr : ''}</td>
              <td>${idx === 0 ? (app.name || '') : ''}</td>
              <td>${idx === 0 ? (zone ? zone.name : '[Deleted]') : ''}</td>
              <td>${product ? product.name : '[Deleted]'}</td>
              <td>${product ? product.type : ''}</td>
              <td>${pr.plannedRate || '—'} ${pr.plannedRateUnit || ''}</td>
              <td>${pr.actualRate  ? pr.actualRate + ' ' + (pr.actualRateUnit || '') : '—'}</td>
              <td>${idx === 0 ? app.status : ''}</td>
              <td>${idx === 0 ? (app.applicatorName || '—') : ''}</td>
              <td style="text-align:right;font-weight:600;">${costStr}</td>
            </tr>`;
          });
        }
      });

      if (monthCost > 0) {
        html += `<tr style="background:#E8F4F8;font-weight:700;">
          <td colspan="9" style="text-align:right;">Month Total</td>
          <td style="text-align:right;">${window.GCA.fmtCurrency(monthCost)}</td>
        </tr>`;
      }

      html += `</tbody></table>`;
    }
    html += `</div>`;
  });

  // ── Early Order Summary page ──
  if (orderRows.length > 0) {
    html += `<div class="print-month" style="page-break-before:always;">`;
    html += `<div class="print-month-header">Early Order Summary — ${year}</div>`;
    html += `<p style="font-size:12px;color:#555;margin-bottom:12px;">
      Estimated product quantities and costs based on all planned applications for ${year}.
      Container counts are rounded up to whole containers.
    </p>`;
    html += `
      <table class="print-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Type</th>
            <th style="text-align:right;">Total Qty Needed</th>
            <th>Container Size</th>
            <th style="text-align:right;">Containers to Order</th>
            <th style="text-align:right;">Cost / Container</th>
            <th style="text-align:right;">Total Cost</th>
          </tr>
        </thead>
        <tbody>
    `;

    orderRows.forEach(r => {
      const p             = r.product;
      const containersRaw = r.totalContainers;
      const containersUp  = containersRaw > 0 ? Math.ceil(containersRaw) : null;
      const totalQtyStr   = r.hasArea && r.totalQty > 0
        ? r.totalQty.toFixed(2) + ' ' + r.rateUnit
        : '—';
      const containersStr = containersUp != null ? containersUp + (p.containerSize ? ' × ' + p.containerSize : '') : '—';
      const costStr       = r.totalCost > 0 ? window.GCA.fmtCurrency(r.totalCost) : '—';
      const costPerCtn    = p.containerCost != null ? window.GCA.fmtCurrency(p.containerCost) : '—';

      html += `<tr>
        <td style="font-weight:600;">${p.name}</td>
        <td>${p.type}</td>
        <td style="text-align:right;">${totalQtyStr}</td>
        <td>${p.containerSize || '—'}</td>
        <td style="text-align:right;font-weight:600;">${containersStr}</td>
        <td style="text-align:right;">${costPerCtn}</td>
        <td style="text-align:right;font-weight:700;color:#0A3050;">${costStr}</td>
      </tr>`;
    });

    if (hasCostData) {
      html += `<tr style="background:#0A3050;color:#fff;font-weight:700;">
        <td colspan="6" style="text-align:right;padding:8px;">Estimated Total Year Cost</td>
        <td style="text-align:right;padding:8px;font-size:14px;">${window.GCA.fmtCurrency(grandTotal)}</td>
      </tr>`;
    }

    html += `</tbody></table>`;

    // ── Cost by Product Type breakdown ──
    const typeEntries = Object.entries(typeTotals).sort((a, b) => b[1] - a[1]);
    if (typeEntries.length > 0) {
      const TYPE_LABEL_MAP = { fertilizer:'Fertilizer', herbicide:'Herbicide', fungicide:'Fungicide', insecticide:'Insecticide', pgr:'PGR', 'soil-amendment':'Soil Amendment', other:'Other' };
      html += `
        <div style="margin-top:24px;">
          <div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#333;border-bottom:2px solid #ccc;padding-bottom:4px;margin-bottom:8px;">Cost by Product Type</div>
          <table class="print-table" style="max-width:420px;">
            <thead><tr>
              <th>Product Type</th>
              <th style="text-align:right;">Estimated Cost</th>
              <th style="text-align:right;">% of Total</th>
            </tr></thead>
            <tbody>
              ${typeEntries.map(([type, cost]) => `
                <tr>
                  <td style="font-weight:600;">${TYPE_LABEL_MAP[type] || type}</td>
                  <td style="text-align:right;">${window.GCA.fmtCurrency(cost)}</td>
                  <td style="text-align:right;color:#555;">${grandTotal > 0 ? (cost / grandTotal * 100).toFixed(1) + '%' : '—'}</td>
                </tr>
              `).join('')}
              <tr style="background:#0A3050;color:#fff;font-weight:700;">
                <td>Total</td>
                <td style="text-align:right;">${window.GCA.fmtCurrency(grandTotal)}</td>
                <td style="text-align:right;">100%</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }

    // ── Cost by Zone breakdown ──
    const zoneEntries = Object.values(zoneTotals).sort((a, b) => b.totalCost - a.totalCost);
    if (zoneEntries.length > 0) {
      const zoneGrandTotal = zoneEntries.reduce((s, r) => s + r.totalCost, 0);
      html += `
        <div style="margin-top:24px;">
          <div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#333;border-bottom:2px solid #ccc;padding-bottom:4px;margin-bottom:8px;">Cost by Zone</div>
          <table class="print-table" style="max-width:420px;">
            <thead><tr>
              <th>Zone</th>
              <th style="text-align:right;">Estimated Cost</th>
              <th style="text-align:right;">% of Total</th>
            </tr></thead>
            <tbody>
              ${zoneEntries.map(r => `
                <tr>
                  <td style="font-weight:600;">${r.zone ? r.zone.name : '[Deleted Zone]'}</td>
                  <td style="text-align:right;">${window.GCA.fmtCurrency(r.totalCost)}</td>
                  <td style="text-align:right;color:#555;">${zoneGrandTotal > 0 ? (r.totalCost / zoneGrandTotal * 100).toFixed(1) + '%' : '—'}</td>
                </tr>
              `).join('')}
              <tr style="background:#0A3050;color:#fff;font-weight:700;">
                <td>Total</td>
                <td style="text-align:right;">${window.GCA.fmtCurrency(zoneGrandTotal)}</td>
                <td style="text-align:right;">100%</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }

    html += `</div>`;
  }

  html += `<div class="print-footer">Confidential — ${settings.courseName} — ${year} Spray Log — Superintendent: ${settings.superintendentName}</div>`;

  const container = document.getElementById('print-container');
  container.innerHTML = html;

  window.print();

  window.addEventListener('afterprint', function handler() {
    container.innerHTML = '';
    window.removeEventListener('afterprint', handler);
  }, { once: true });
}

// ── Init ──
document.addEventListener('DOMContentLoaded', async function () {
  // Show loading state while connecting to Supabase
  function showLoading(msg) {
    document.getElementById('main-content').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;height:100%;flex-direction:column;gap:16px;">
        <div style="font-size:36px;animation:spin 1s linear infinite;">&#9696;</div>
        <div style="font-size:15px;color:var(--color-text-muted);">${msg}</div>
      </div>`;
  }
  function showError(msg) {
    document.getElementById('main-content').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;height:100%;flex-direction:column;gap:16px;padding:32px;text-align:center;">
        <div style="font-size:40px;">⚠️</div>
        <div style="font-size:16px;font-weight:700;color:var(--color-danger);">Could not connect to database</div>
        <div style="font-size:13px;color:var(--color-text-muted);max-width:380px;">${msg}</div>
        <button class="btn btn-primary" onclick="location.reload()">Retry</button>
      </div>`;
  }

  showLoading('Connecting to database…');

  try {
    // Timeout after 15 seconds
    const initWithTimeout = Promise.race([
      window.GCA.data.init(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 15000))
    ]);
    await initWithTimeout;
  } catch (err) {
    const msg = err.message === 'timeout'
      ? 'Connection timed out. Check your internet connection and try again.'
      : 'Database error: ' + err.message + '. Check your internet connection and try again.';
    showError(msg);
    return;
  }

  // Populate course selector
  populateCourseSelect();

  // Course selector events
  document.getElementById('course-select').addEventListener('change', function () {
    switchCourse(this.value);
  });
  document.getElementById('add-course-btn').addEventListener('click', promptAddCourse);
  document.getElementById('rename-course-btn').addEventListener('click', promptRenameCourse);
  document.getElementById('delete-course-btn').addEventListener('click', promptDeleteCourse);

  // Update sidebar names
  updateSidebarNames();

  // Listen for course name changes
  window.GCA.events.on('course-name-changed', updateSidebarNames);

  // Modal close button
  document.getElementById('modal-close-btn').addEventListener('click', () => window.GCA.modal.hide());
  document.getElementById('modal-overlay').addEventListener('click', function (e) {
    if (e.target === this) window.GCA.modal.hide();
  });

  // Slide panel close
  document.getElementById('slide-panel-close-btn').addEventListener('click', () => window.GCA.slidePanel.close());
  document.getElementById('slide-overlay').addEventListener('click', () => window.GCA.slidePanel.close());

  // Albert Mode toggle
  window.GCA.setAlbertMode(window.GCA.albertMode); // apply saved state on load
  document.getElementById('albert-mode-btn').addEventListener('click', () => {
    window.GCA.setAlbertMode(!window.GCA.albertMode);
    window.GCA.toast('Albert Mode ' + (window.GCA.albertMode ? 'ON — rates reduced to 0.5x' : 'OFF — rates back to normal'));
  });

  // Print button
  document.getElementById('print-report-btn').addEventListener('click', preparePrintView);

  // Hash-based routing
  window.addEventListener('hashchange', () => route(getHash()));

  // Initial route
  route(getHash());
});
