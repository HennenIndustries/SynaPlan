/* ============================================================
   GCA Planner — Calendar View
   ============================================================ */

window.GCA = window.GCA || {};
window.GCA.views = window.GCA.views || {};

window.GCA.views.calendar = (function () {

  const TYPE_LABELS = { fertilizer:'Fertilizer', herbicide:'Herbicide', fungicide:'Fungicide', insecticide:'Insecticide', pgr:'PGR', 'soil-amendment':'Soil Amendment', other:'Other' };
  const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAY_HEADERS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  let currentYear  = new Date().getFullYear();
  let currentMonth = new Date().getMonth();  // 0-indexed
  let activeZoneIds = null; // null = all

  function render(container) {
    const zones = window.GCA.data.getZones();
    if (activeZoneIds === null) activeZoneIds = zones.map(z => z.id);

    const yearOptions = buildYearOptions();

    container.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-title">Calendar</div>
          <div class="view-subtitle">Monthly view of scheduled applications</div>
        </div>
        <button id="cal-add-btn" class="btn btn-primary">+ Add Application</button>
      </div>

      <div class="calendar-controls">
        <div class="calendar-nav">
          <button id="cal-prev" class="btn btn-secondary btn-sm">&#8249; Prev</button>
          <span class="calendar-month-label" id="cal-month-label"></span>
          <button id="cal-next" class="btn btn-secondary btn-sm">Next &#8250;</button>
          <button id="cal-today" class="btn btn-ghost btn-sm">Today</button>
        </div>
        <select id="cal-year-select" class="form-control" style="width:auto;">
          ${yearOptions}
        </select>
        <div class="zone-toggles" id="zone-toggles">
          ${zones.map(z => `
            <button class="zone-toggle ${activeZoneIds.includes(z.id) ? 'active' : ''}"
                    data-zone-id="${z.id}"
                    style="color:${z.color};border-color:${z.color};${activeZoneIds.includes(z.id) ? 'background:' + hexToRgba(z.color, 0.15) + ';' : ''}">
              ${escHtml(z.shortCode || z.name)}
            </button>
          `).join('')}
          ${zones.length > 1 ? `<button id="toggle-all-zones" class="btn btn-ghost btn-xs">Toggle All</button>` : ''}
        </div>
      </div>

      <div class="calendar-grid" id="cal-grid"></div>

      <div id="cal-legend" style="display:flex;gap:16px;margin-top:8px;font-size:12px;color:var(--color-text-muted);">
        <span>&#9632; <span style="color:var(--color-success);">&#10003;</span> = Completed</span>
        <span>&#9632; <span style="opacity:0.45;">&#10007;</span> = Skipped</span>
      </div>
    `;

    updateMonthLabel();
    renderGrid();
    attachListeners();
  }

  function buildYearOptions() {
    const apps = window.GCA.data.getApplications();
    const years = new Set([new Date().getFullYear()]);
    apps.forEach(a => { if (a.scheduledDate) years.add(parseInt(a.scheduledDate.slice(0, 4))); });
    years.add(currentYear - 1);
    years.add(currentYear + 1);
    const sorted = Array.from(years).sort();
    return sorted.map(y => `<option value="${y}" ${y === currentYear ? 'selected' : ''}>${y}</option>`).join('');
  }

  function updateMonthLabel() {
    const el = document.getElementById('cal-month-label');
    if (el) el.textContent = MONTH_NAMES[currentMonth] + ' ' + currentYear;
    const sel = document.getElementById('cal-year-select');
    if (sel) sel.value = currentYear;
  }

  function renderGrid() {
    const grid = document.getElementById('cal-grid');
    if (!grid) return;

    const today = new Date();
    const todayStr = toDateStr(today);

    const firstDay = new Date(currentYear, currentMonth, 1).getDay(); // 0=Sun
    const lastDate = new Date(currentYear, currentMonth + 1, 0).getDate();

    // Get all apps for this month
    const monthApps = window.GCA.data.getApplicationsByMonth(currentYear, currentMonth);

    // Build a map: dateStr -> apps[]
    const dayMap = {};
    monthApps.forEach(app => {
      if (!activeZoneIds.includes(app.zoneId)) return;
      if (!dayMap[app.scheduledDate]) dayMap[app.scheduledDate] = [];
      dayMap[app.scheduledDate].push(app);
    });

let html = DAY_HEADERS.map(h => `<div class="cal-day-header">${h}</div>`).join('');

    // Empty offset cells
    for (let i = 0; i < firstDay; i++) {
      html += `<div class="cal-day other-month"></div>`;
    }

    // Day cells
    for (let d = 1; d <= lastDate; d++) {
      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isToday = dateStr === todayStr;

      let cls = 'cal-day';
      if (isToday) cls += ' today';

      const apps = dayMap[dateStr] || [];
      const pillsHtml = apps.map(app => {
        const prods   = app.products || [];
        const zone    = window.GCA.data.getZoneById(app.zoneId);
        const code    = zone ? zone.shortCode || zone.name.slice(0,3) : '?';
        const color   = zone ? zone.color : '#999';
        const statusCls = app.status === 'completed' ? 'completed' : app.status === 'skipped' ? 'skipped' : '';
        const check   = app.status === 'completed' ? '✓ ' : '';
        const firstProd = prods.length > 0 ? window.GCA.data.getProductById(prods[0].productId) : null;
        const rawLabel = app.name || (firstProd ? firstProd.name : (prods.length > 0 ? '?' : 'No product'));
        const label = rawLabel.slice(0, 20) + (rawLabel.length > 20 ? '…' : '');
        const costInfo = window.GCA.calcAppCost(app);
        const costStr = costInfo.hasAnyCost ? window.GCA.fmtCurrency(costInfo.totalMaterialCost) : '';
        const zoneName = zone ? zone.name : '?';
        const tooltip = prods.map(pr => {
          const p = window.GCA.data.getProductById(pr.productId);
          return (p ? p.name : '?') + (pr.plannedRate ? ' ' + pr.plannedRate + ' ' + (pr.plannedRateUnit||'') : '');
        }).join(' | ') + ` [${app.status}]`;
        return `<div class="cal-pill ${statusCls}" style="background:${color};" data-app-id="${app.id}" title="${escHtml(tooltip)}">
          <div style="font-weight:600;line-height:1.2;">${check}${escHtml(label)}</div>
          <div style="opacity:0.85;font-size:10px;display:flex;justify-content:space-between;gap:4px;margin-top:1px;">
            <span>${escHtml(zoneName)}</span>
            ${costStr ? `<span style="font-weight:600;">${escHtml(costStr)}</span>` : ''}
          </div>
        </div>`;
      }).join('');

      html += `<div class="${cls}" data-date="${dateStr}">${isToday ? '<div class="cal-day-num" style="color:var(--color-primary);">' + d + '</div>' : '<div class="cal-day-num">' + d + '</div>'}${pillsHtml}</div>`;
    }

    grid.innerHTML = html;

    // Attach pill click events
    grid.querySelectorAll('.cal-pill').forEach(pill => {
      pill.addEventListener('click', () => showAppDetail(pill.dataset.appId));
    });

    // Double-click a day cell to add an application on that date
    grid.querySelectorAll('.cal-day[data-date]').forEach(cell => {
      cell.addEventListener('dblclick', (e) => {
        if (e.target.closest('.cal-pill')) return;
        window.GCA.views.schedule.openAddForm(cell.dataset.date);
      });
    });
  }

  function showAppDetail(id) {
    const app  = window.GCA.data.getApplicationById(id);
    if (!app) return;
    const zone = window.GCA.data.getZoneById(app.zoneId);
    const prods = app.products || [];

    const d = new Date(app.scheduledDate + 'T00:00:00');
    const dateStr = d.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' });

    const costInfo = window.GCA.calcAppCost(app);

    const productsTable = prods.length === 0
      ? '<em class="text-muted">No products</em>'
      : `<table style="width:100%;font-size:13px;border-collapse:collapse;">
          <thead>
            <tr>
              <th style="text-align:left;padding:4px 8px;background:#EFF6FB;font-size:11px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;">Product</th>
              <th style="text-align:left;padding:4px 8px;background:#EFF6FB;font-size:11px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;">Planned Rate</th>
              ${app.status === 'completed' ? '<th style="text-align:left;padding:4px 8px;background:#EFF6FB;font-size:11px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;">Actual Rate</th>' : ''}
              <th style="text-align:right;padding:4px 8px;background:#EFF6FB;font-size:11px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;">Containers</th>
              <th style="text-align:right;padding:4px 8px;background:#EFF6FB;font-size:11px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;">Est. Cost</th>
            </tr>
          </thead>
          <tbody>
            ${prods.map(pr => {
              const p = window.GCA.data.getProductById(pr.productId);
              const costLine = costInfo.lines.find(l => l.product && l.product.id === (p && p.id));
              const costDisplay = costLine
                ? window.GCA.fmtCurrency(costLine.zoneCost != null ? costLine.zoneCost : costLine.unitCost)
                  + `<div style="font-size:10px;color:var(--color-text-muted);">${costLine.zoneCost != null ? 'zone total' : '/area unit'}</div>`
                : '—';
              const containersDisplay = costLine && costLine.containersNeeded != null
                ? costLine.containersNeeded.toFixed(2) + (p && p.containerSize ? `<div style="font-size:10px;color:var(--color-text-muted);">${escHtml(p.containerSize)}</div>` : '')
                : '—';
              return `<tr style="border-bottom:1px solid #eee;">
                <td style="padding:6px 8px;">
                  <div style="font-weight:600;">${p ? escHtml(p.name) : '<span class="text-danger">[Deleted]</span>'}</div>
                  ${p ? `<div style="margin-top:2px;">${badgeHtml(p.type)}</div>` : ''}
                </td>
                <td style="padding:6px 8px;">${pr.plannedRate || '—'} ${escHtml(pr.plannedRateUnit||'')}</td>
                ${app.status === 'completed' ? `<td style="padding:6px 8px;">${pr.actualRate || '—'} ${escHtml(pr.actualRateUnit||'')}</td>` : ''}
                <td style="padding:6px 8px;text-align:right;">${containersDisplay}</td>
                <td style="padding:6px 8px;text-align:right;font-weight:600;color:var(--color-primary);">${costDisplay}</td>
              </tr>`;
            }).join('')}
            ${costInfo.hasAnyCost && prods.length > 1 ? `
            <tr style="background:#EFF6FB;">
              <td colspan="${app.status === 'completed' ? 4 : 3}" style="padding:6px 8px;font-weight:700;text-align:right;">Total Application Cost</td>
              <td style="padding:6px 8px;text-align:right;font-weight:700;color:var(--color-primary);">${window.GCA.fmtCurrency(costInfo.totalMaterialCost)}</td>
            </tr>` : ''}
          </tbody>
        </table>`;

    const body = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        ${app.name ? `<div style="font-size:17px;font-weight:700;color:var(--color-text);">${escHtml(app.name)}</div>` : ''}
        <div class="form-row">
          <div>
            <div class="text-muted" style="font-size:11px;text-transform:uppercase;font-weight:700;">Date Scheduled</div>
            <div style="font-size:15px;font-weight:600;margin-top:4px;">${dateStr}</div>
          </div>
          <div>
            <div class="text-muted" style="font-size:11px;text-transform:uppercase;font-weight:700;">Status</div>
            <div style="margin-top:4px;"><span class="badge badge-${app.status}">${app.status}</span></div>
          </div>
        </div>
        <div>
          <div class="text-muted" style="font-size:11px;text-transform:uppercase;font-weight:700;">Zone</div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:4px;">
            ${zone ? `<span class="zone-dot" style="background:${zone.color};"></span>` : ''}
            <span style="font-weight:600;">${zone ? escHtml(zone.name) : '<em>Deleted Zone</em>'}</span>
          </div>
        </div>
        <div>
          <div class="text-muted" style="font-size:11px;text-transform:uppercase;font-weight:700;margin-bottom:6px;">Products (${prods.length})</div>
          ${productsTable}
        </div>
        ${app.status === 'completed' ? `
        <div>
          <div class="text-muted" style="font-size:11px;text-transform:uppercase;font-weight:700;">Completed</div>
          <div style="margin-top:4px;">${app.completedDate ? fmtDate(app.completedDate) : '—'}${app.applicatorName ? ' by ' + escHtml(app.applicatorName) : ''}</div>
          ${app.weatherConditions ? `<div class="text-muted" style="font-size:12px;margin-top:2px;">Weather: ${escHtml(app.weatherConditions)}</div>` : ''}
        </div>` : ''}
        ${app.notes ? `<div><div class="text-muted" style="font-size:11px;text-transform:uppercase;font-weight:700;">Notes</div><div style="margin-top:4px;font-size:13px;">${escHtml(app.notes)}</div></div>` : ''}
      </div>
    `;

    window.GCA.modal.show(
      'Application Detail',
      body,
      [
        { label: 'Close', cls: 'btn-secondary' },
        { label: '&#9998; Edit', cls: 'btn-primary', onClick: () => {
          window.GCA.views.schedule.render(document.getElementById('main-content'));
          // Bit of a hack but functional: re-route to schedule and open edit
          location.hash = '#schedule';
        }},
        { label: '&#128465; Delete', cls: 'btn-danger', onClick: () => {
          window.GCA.data.deleteApplication(id);
          renderGrid();
          window.GCA.toast('Application deleted.');
        }},
      ]
    );
  }

  function attachListeners() {
    document.getElementById('cal-prev').addEventListener('click', () => {
      currentMonth--;
      if (currentMonth < 0) { currentMonth = 11; currentYear--; }
      updateMonthLabel();
      renderGrid();
    });

    document.getElementById('cal-next').addEventListener('click', () => {
      currentMonth++;
      if (currentMonth > 11) { currentMonth = 0; currentYear++; }
      updateMonthLabel();
      renderGrid();
    });

    document.getElementById('cal-today').addEventListener('click', () => {
      const t = new Date();
      currentYear  = t.getFullYear();
      currentMonth = t.getMonth();
      updateMonthLabel();
      renderGrid();
    });

    document.getElementById('cal-year-select').addEventListener('change', function () {
      currentYear = parseInt(this.value);
      updateMonthLabel();
      renderGrid();
    });

    document.getElementById('zone-toggles').querySelectorAll('.zone-toggle').forEach(btn => {
      btn.addEventListener('click', function () {
        const zid = this.dataset.zoneId;
        const idx = activeZoneIds.indexOf(zid);
        if (idx >= 0) { activeZoneIds.splice(idx, 1); }
        else          { activeZoneIds.push(zid); }
        updateZoneToggleStyles();
        renderGrid();
      });
    });

    const toggleAll = document.getElementById('toggle-all-zones');
    if (toggleAll) {
      toggleAll.addEventListener('click', () => {
        const zones = window.GCA.data.getZones();
        if (activeZoneIds.length === zones.length) {
          activeZoneIds = [];
        } else {
          activeZoneIds = zones.map(z => z.id);
        }
        updateZoneToggleStyles();
        renderGrid();
      });
    }

    document.getElementById('cal-add-btn').addEventListener('click', () => {
      location.hash = '#schedule';
    });
  }

  function updateZoneToggleStyles() {
    const zones = window.GCA.data.getZones();
    document.querySelectorAll('.zone-toggle').forEach(btn => {
      const zid   = btn.dataset.zoneId;
      const zone  = zones.find(z => z.id === zid);
      const isOn  = activeZoneIds.includes(zid);
      btn.classList.toggle('active', isOn);
      btn.style.background = isOn && zone ? hexToRgba(zone.color, 0.15) : 'transparent';
    });
  }

  // ── Helpers ──
  function toDateStr(date) {
    return date.getFullYear() + '-' +
           String(date.getMonth() + 1).padStart(2, '0') + '-' +
           String(date.getDate()).padStart(2, '0');
  }

  function hexToRgba(hex, alpha) {
    if (!hex || !hex.startsWith('#')) return `rgba(41,181,232,${alpha})`;
    const r = parseInt(hex.slice(1,3), 16);
    const g = parseInt(hex.slice(3,5), 16);
    const b = parseInt(hex.slice(5,7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function badgeHtml(type) {
    const LABELS = { fertilizer:'Fertilizer', herbicide:'Herbicide', fungicide:'Fungicide', insecticide:'Insecticide', pgr:'PGR', 'soil-amendment':'Soil Amendment', other:'Other' };
    return `<span class="badge badge-${type}">${LABELS[type] || type}</span>`;
  }

  function fmtDate(dateStr) {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
  }

  function escHtml(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return { render, renderGrid };
})();
