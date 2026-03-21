/* ============================================================
   SynaPlan — Report View (inline yearly report + early order)
   ============================================================ */

window.GCA = window.GCA || {};
window.GCA.views = window.GCA.views || {};

window.GCA.views.report = (function () {

  const PER_1000SQFT_UNITS = ['oz/1000sqft', 'lbs/1000sqft'];
  const PER_ACRE_UNITS     = ['lbs/acre', 'oz/acre', 'gal/acre', 'fl.oz/acre', 'pts/acre', 'qt/acre'];

  const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const TYPE_LABEL_MAP = { fertilizer:'Fertilizer', herbicide:'Herbicide', fungicide:'Fungicide', insecticide:'Insecticide', pgr:'PGR', 'soil-amendment':'Soil Amendment', other:'Other' };
  // Two alternating shades per status — even/odd app index within a month
  const STATUS_COLORS = {
    completed: ['#d6eedc', '#b8dfc5'],
    planned:   ['#fef3d6', '#fde4a0'],
    skipped:   ['#f0f0f0', '#e0e0e0'],
  };

  let selectedYear    = new Date().getFullYear();
  let activeTab       = 'schedule'; // 'schedule' | 'early-order'
  let filterZone      = '';
  let filterMonthFrom = 0;  // 0-based index, 0 = January
  let filterMonthTo   = 11; // 0-based index, 11 = December

  function escHtml(s) {
    if (!s) return '';
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function buildData(year) {
    const yearStr  = String(year);
    const allApps  = window.GCA.data.getApplications();
    const yearApps = allApps.filter(a => a.scheduledDate && a.scheduledDate.startsWith(yearStr));

    // Per-product totals
    const productTotals = {};
    const typeTotals    = {};
    const zoneTotals    = {};

    yearApps.forEach(app => {
      const zone  = window.GCA.data.getZoneById(app.zoneId);
      const prods = app.products || [];

      prods.forEach(pr => {
        const p = window.GCA.data.getProductById(pr.productId);
        if (!p || !pr.plannedRate) return;

        let areaUnits = null;
        if (zone && zone.areaAcres) {
          if (PER_1000SQFT_UNITS.includes(pr.plannedRateUnit))      areaUnits = zone.areaAcres * 43.56;
          else if (PER_ACRE_UNITS.includes(pr.plannedRateUnit))     areaUnits = zone.areaAcres;
        }

        const totalQty    = areaUnits != null ? pr.plannedRate * areaUnits : null;
        const costPerUnit = (p.containerCost != null && p.containerAmount)
          ? p.containerCost / p.containerAmount
          : (p.costPerUnit || null);
        const appCost   = (totalQty != null && costPerUnit) ? totalQty * costPerUnit : null;
        const containers = (totalQty != null && p.containerAmount) ? totalQty / p.containerAmount : null;

        if (!productTotals[p.id]) {
          productTotals[p.id] = { product: p, rateUnit: pr.plannedRateUnit, totalQty: 0, totalContainers: 0, totalCost: 0, hasArea: false };
        }
        const pt = productTotals[p.id];
        if (totalQty   != null) { pt.totalQty += totalQty; pt.hasArea = true; }
        if (containers != null)   pt.totalContainers += containers;
        if (appCost    != null)   pt.totalCost += appCost;

        if (appCost != null) typeTotals[p.type] = (typeTotals[p.type] || 0) + appCost;
      });

      // Zone totals from full app cost
      const ci = window.GCA.calcAppCost(app);
      if (ci.hasAnyCost && ci.totalMaterialCost > 0) {
        const zid = app.zoneId;
        const zone2 = window.GCA.data.getZoneById(zid);
        if (!zoneTotals[zid]) zoneTotals[zid] = { zone: zone2, totalCost: 0 };
        zoneTotals[zid].totalCost += ci.totalMaterialCost;
      }
    });

    const orderRows  = Object.values(productTotals).sort((a, b) => a.product.name.localeCompare(b.product.name));
    const grandTotal = orderRows.reduce((s, r) => s + (r.totalCost || 0), 0);

    return { yearApps, orderRows, grandTotal, typeTotals, zoneTotals };
  }

  function render(container) {
    container.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-title">&#128196; Yearly Report</div>
          <div class="view-subtitle">Annual application schedule and early order summary</div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <select id="report-year-select" class="form-control" style="width:100px;"></select>
          <button id="report-print-btn" class="btn btn-primary">&#128438; Print Report</button>
        </div>
      </div>

      <div class="report-tabs" id="report-tabs">
        <button class="report-tab ${activeTab==='schedule'?'active':''}" data-tab="schedule">&#128203; Annual Schedule</button>
        <button class="report-tab ${activeTab==='early-order'?'active':''}" data-tab="early-order">&#128722; Early Order Summary</button>
      </div>

      <div id="report-content" class="report-content"></div>
    `;

    // Populate year selector
    const yearSelect = container.querySelector('#report-year-select');
    const currentYear = new Date().getFullYear();
    for (let y = currentYear + 1; y >= currentYear - 4; y--) {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      if (y === selectedYear) opt.selected = true;
      yearSelect.appendChild(opt);
    }

    yearSelect.addEventListener('change', () => {
      selectedYear = parseInt(yearSelect.value);
      filterZone = '';
      filterMonthFrom = 0;
      filterMonthTo = 11;
      renderContent();
    });

    container.querySelector('#report-print-btn').addEventListener('click', () => {
      window.GCA.data; // ensure loaded
      preparePrintView();
    });

    container.querySelectorAll('.report-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        container.querySelectorAll('.report-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === activeTab));
        renderContent();
      });
    });

    renderContent();
  }

  function renderContent() {
    const contentEl = document.getElementById('report-content');
    if (!contentEl) return;
    const data = buildData(selectedYear);
    if (activeTab === 'schedule') {
      contentEl.innerHTML = renderScheduleTab(data, selectedYear);
      const zoneSelect = document.getElementById('report-zone-select');
      if (zoneSelect) {
        zoneSelect.addEventListener('change', () => {
          filterZone = zoneSelect.value;
          renderContent();
        });
      }
      const monthFrom = document.getElementById('report-month-from');
      if (monthFrom) {
        monthFrom.addEventListener('change', () => {
          filterMonthFrom = parseInt(monthFrom.value);
          if (filterMonthFrom > filterMonthTo) filterMonthTo = filterMonthFrom;
          renderContent();
        });
      }
      const monthTo = document.getElementById('report-month-to');
      if (monthTo) {
        monthTo.addEventListener('change', () => {
          filterMonthTo = parseInt(monthTo.value);
          if (filterMonthTo < filterMonthFrom) filterMonthFrom = filterMonthTo;
          renderContent();
        });
      }
      const clearBtn = document.getElementById('report-filter-clear');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          filterZone = '';
          filterMonthFrom = 0;
          filterMonthTo = 11;
          renderContent();
        });
      }
    } else {
      contentEl.innerHTML = renderEarlyOrderTab(data, selectedYear);
    }
  }

  // ── Annual Schedule Tab ──
  function renderScheduleTab(data, year) {
    const { yearApps, grandTotal } = data;

    const zones = window.GCA.data.getZones();
    const filteredApps = filterZone ? yearApps.filter(a => a.zoneId === filterZone) : yearApps;
    const hasCostData = filteredApps.reduce((s, a) => {
      const ci = window.GCA.calcAppCost(a);
      return s + (ci.hasAnyCost ? ci.totalMaterialCost : 0);
    }, 0) > 0;
    const filteredTotal = filteredApps.reduce((s, a) => {
      const ci = window.GCA.calcAppCost(a);
      return s + (ci.hasAnyCost ? ci.totalMaterialCost : 0);
    }, 0);

    const zoneOpts = zones.map(z =>
      `<option value="${z.id}" ${filterZone===z.id?'selected':''}>${escHtml(z.name)}</option>`
    ).join('');

    const monthOpts = MONTH_NAMES.map((m, i) => `<option value="${i}">${m}</option>`).join('');

    let html = `
      <div class="report-filter-bar">
        <label class="report-filter-label">Zone:</label>
        <select id="report-zone-select" class="form-control" style="min-width:160px;">
          <option value="">All Zones</option>
          ${zoneOpts}
        </select>
        <label class="report-filter-label" style="margin-left:12px;">Months:</label>
        <select id="report-month-from" class="form-control" style="min-width:120px;">
          ${MONTH_NAMES.map((m, i) => `<option value="${i}" ${filterMonthFrom===i?'selected':''}>${m}</option>`).join('')}
        </select>
        <span class="report-filter-label">to</span>
        <select id="report-month-to" class="form-control" style="min-width:120px;">
          ${MONTH_NAMES.map((m, i) => `<option value="${i}" ${filterMonthTo===i?'selected':''}>${m}</option>`).join('')}
        </select>
        ${filterZone || filterMonthFrom !== 0 || filterMonthTo !== 11 ? `<button id="report-filter-clear" class="btn btn-ghost btn-sm">&#10005; Reset</button>` : ''}
      </div>
    `;

    if (filteredApps.length === 0) {
      return html + `<div class="empty-state">
        <div class="empty-state-icon">&#128196;</div>
        <div class="empty-state-title">No Applications for ${year}${filterZone ? ' in this zone' : ''}</div>
        <div class="empty-state-desc">Schedule applications in the Schedule or Calendar view.</div>
      </div>`;
    }

    html += `<div class="report-summary-bar">
      <div class="report-summary-stat"><span class="report-summary-label">Total Applications</span><span class="report-summary-value">${filteredApps.length}</span></div>
      ${filteredTotal > 0 ? `<div class="report-summary-stat"><span class="report-summary-label">Estimated${filterZone?' Zone':' Year'} Cost</span><span class="report-summary-value">${window.GCA.fmtCurrency(filteredTotal)}</span></div>` : ''}
      <div class="report-summary-stat"><span class="report-summary-label">Completed</span><span class="report-summary-value" style="color:var(--color-success);">${filteredApps.filter(a=>a.status==='completed').length}</span></div>
      <div class="report-summary-stat"><span class="report-summary-label">Planned</span><span class="report-summary-value" style="color:var(--color-warning);">${filteredApps.filter(a=>a.status==='planned').length}</span></div>
      <div class="report-summary-stat"><span class="report-summary-label">Skipped</span><span class="report-summary-value" style="color:var(--color-danger);">${filteredApps.filter(a=>a.status==='skipped').length}</span></div>
    </div>`;

    MONTH_NAMES.forEach((monthName, i) => {
      if (i < filterMonthFrom || i > filterMonthTo) return;
      const mPrefix = `${year}-${String(i+1).padStart(2,'0')}`;
      const mApps   = filteredApps.filter(a => a.scheduledDate.startsWith(mPrefix))
                              .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

      if (mApps.length === 0) return;

      const monthCost = mApps.reduce((sum, app) => {
        const ci = window.GCA.calcAppCost(app);
        return sum + (ci.hasAnyCost ? ci.totalMaterialCost : 0);
      }, 0);

      html += `<div class="report-month-section">
        <div class="report-month-header">
          <span>${monthName} ${year}</span>
          ${monthCost > 0 ? `<span class="report-month-cost">${window.GCA.fmtCurrency(monthCost)}</span>` : ''}
        </div>
        <div class="report-table-wrap">
        <table class="report-table">
          <thead><tr>
            <th>Date</th>
            <th>Name</th>
            <th>Zone</th>
            <th>Product</th>
            <th>Type</th>
            <th>Planned Rate</th>
            <th style="text-align:right;">Total Product Used</th>
            <th>Status</th>
            <th style="text-align:right;">Est. Cost</th>
          </tr></thead>
          <tbody>
      `;

      mApps.forEach((app, appIdx) => {
        const zone    = window.GCA.data.getZoneById(app.zoneId);
        const prods   = app.products || [];
        const d       = new Date(app.scheduledDate + 'T00:00:00');
        const dateStr = d.toLocaleDateString('en-US', { month:'short', day:'numeric' });
        const ci      = window.GCA.calcAppCost(app);
        const palette = STATUS_COLORS[app.status] || ['#fff', '#f5f5f5'];
        const rowBg   = palette[appIdx % 2];

        if (prods.length === 0) {
          html += `<tr style="background:${rowBg};">
            <td>${dateStr}</td>
            <td>${escHtml(app.name||'')}</td>
            <td>${zone ? escHtml(zone.name) : '<span class="text-danger">[Deleted]</span>'}</td>
            <td colspan="2">—</td><td>—</td><td>—</td>
            <td><span class="badge badge-${app.status}">${app.status}</span></td>
            <td>—</td>
          </tr>`;
        } else {
          prods.forEach((pr, idx) => {
            const product  = window.GCA.data.getProductById(pr.productId);
            const costLine = ci.lines.find(l => l.product && product && l.product.id === product.id);
            const costVal  = costLine ? (costLine.zoneCost != null ? costLine.zoneCost : costLine.unitCost) : null;

            // Total product used = rate × zone area (use actual if completed, else planned)
            const useRate     = (app.status === 'completed' && pr.actualRate) ? pr.actualRate : pr.plannedRate;
            const useRateUnit = (app.status === 'completed' && pr.actualRate) ? (pr.actualRateUnit||pr.plannedRateUnit) : pr.plannedRateUnit;
            let totalUsed = '—';
            if (useRate && zone && zone.areaAcres) {
              let areaUnits = null;
              if (PER_1000SQFT_UNITS.includes(useRateUnit))      areaUnits = zone.areaAcres * 43.56;
              else if (PER_ACRE_UNITS.includes(useRateUnit))     areaUnits = zone.areaAcres;
              if (areaUnits != null) totalUsed = (useRate * areaUnits).toFixed(2) + ' ' + escHtml(useRateUnit||'');
            }

            html += `<tr style="background:${rowBg};">
              <td>${idx===0 ? dateStr : ''}</td>
              <td>${idx===0 ? escHtml(app.name||'') : ''}</td>
              <td>${idx===0 ? (zone ? escHtml(zone.name) : '<span class="text-danger">[Deleted]</span>') : ''}</td>
              <td>${product ? escHtml(product.name) : '<span class="text-danger">[Deleted]</span>'}</td>
              <td>${product ? (TYPE_LABEL_MAP[product.type]||product.type) : ''}</td>
              <td>${pr.plannedRate||'—'} ${escHtml(pr.plannedRateUnit||'')}</td>
              <td style="text-align:right;">${totalUsed}</td>
              <td>${idx===0 ? `<span class="badge badge-${app.status}">${app.status}</span>` : ''}</td>
              <td style="text-align:right;font-weight:600;">${costVal!=null ? window.GCA.fmtCurrency(costVal) : '—'}</td>
            </tr>`;
          });
        }
      });

      if (monthCost > 0) {
        html += `<tr class="report-subtotal-row">
          <td colspan="8" style="text-align:right;">Month Total</td>
          <td style="text-align:right;">${window.GCA.fmtCurrency(monthCost)}</td>
        </tr>`;
      }

      html += `</tbody></table></div></div>`;
    });

    return html;
  }

  // ── Early Order Tab ──
  function renderEarlyOrderTab(data, year) {
    const { orderRows, grandTotal, typeTotals, zoneTotals } = data;
    const hasCostData = grandTotal > 0;

    if (orderRows.length === 0) {
      return `<div class="empty-state">
        <div class="empty-state-icon">&#128722;</div>
        <div class="empty-state-title">No Products for ${year}</div>
        <div class="empty-state-desc">Add applications with products to generate an early order summary.</div>
      </div>`;
    }

    let html = `
      <p class="report-intro-text">
        Estimated product quantities and costs based on all applications for ${year}. Container counts are rounded up to whole containers.
      </p>

      <div class="report-section-title">Product Order List</div>
      <div class="report-table-wrap">
      <table class="report-table">
        <thead><tr>
          <th>Product</th>
          <th>Type</th>
          <th style="text-align:right;">Total Qty Needed</th>
          <th>Container Size</th>
          <th style="text-align:right;">Containers to Order</th>
          <th style="text-align:right;">Cost / Container</th>
          <th style="text-align:right;">Total Cost</th>
        </tr></thead>
        <tbody>
    `;

    orderRows.forEach(r => {
      const p             = r.product;
      const containersUp  = r.totalContainers > 0 ? Math.ceil(r.totalContainers) : null;
      const totalQtyStr   = r.hasArea && r.totalQty > 0 ? r.totalQty.toFixed(2) + ' ' + r.rateUnit : '—';
      const containersStr = containersUp != null ? containersUp + (p.containerSize ? ' × ' + escHtml(p.containerSize) : '') : '—';
      const costStr       = r.totalCost > 0 ? window.GCA.fmtCurrency(r.totalCost) : '—';
      const costPerCtn    = p.containerCost != null ? window.GCA.fmtCurrency(p.containerCost) : '—';

      html += `<tr>
        <td style="font-weight:600;">${escHtml(p.name)}</td>
        <td>${TYPE_LABEL_MAP[p.type]||p.type}</td>
        <td style="text-align:right;">${totalQtyStr}</td>
        <td>${escHtml(p.containerSize||'—')}</td>
        <td style="text-align:right;font-weight:600;">${containersStr}</td>
        <td style="text-align:right;">${costPerCtn}</td>
        <td style="text-align:right;font-weight:700;color:var(--color-primary-dark);">${costStr}</td>
      </tr>`;
    });

    if (hasCostData) {
      html += `<tr class="report-grand-total-row">
        <td colspan="6" style="text-align:right;">Estimated Total Year Cost</td>
        <td style="text-align:right;font-size:15px;">${window.GCA.fmtCurrency(grandTotal)}</td>
      </tr>`;
    }

    html += `</tbody></table></div>`;

    // ── Cost by Product Type ──
    const typeEntries = Object.entries(typeTotals).sort((a, b) => b[1] - a[1]);
    if (typeEntries.length > 0) {
      html += `
        <div class="report-breakdown-grid">
          <div class="report-breakdown-card">
            <div class="report-section-title">Cost by Product Type</div>
            <div class="report-table-wrap">
            <table class="report-table">
              <thead><tr>
                <th>Product Type</th>
                <th style="text-align:right;">Estimated Cost</th>
                <th style="text-align:right;">% of Total</th>
              </tr></thead>
              <tbody>
                ${typeEntries.map(([type, cost]) => `
                  <tr>
                    <td style="font-weight:600;">${TYPE_LABEL_MAP[type]||type}</td>
                    <td style="text-align:right;">${window.GCA.fmtCurrency(cost)}</td>
                    <td style="text-align:right;color:var(--color-text-muted);">${grandTotal>0?(cost/grandTotal*100).toFixed(1)+'%':'—'}</td>
                  </tr>`).join('')}
                <tr class="report-grand-total-row">
                  <td>Total</td>
                  <td style="text-align:right;">${window.GCA.fmtCurrency(grandTotal)}</td>
                  <td style="text-align:right;">100%</td>
                </tr>
              </tbody>
            </table>
            </div>
          </div>
      `;
    }

    // ── Cost by Zone ──
    const zoneEntries = Object.values(zoneTotals).sort((a, b) => b.totalCost - a.totalCost);
    if (zoneEntries.length > 0) {
      const zoneTotal = zoneEntries.reduce((s, r) => s + r.totalCost, 0);
      html += `
          <div class="report-breakdown-card">
            <div class="report-section-title">Cost by Zone</div>
            <div class="report-table-wrap">
            <table class="report-table">
              <thead><tr>
                <th>Zone</th>
                <th style="text-align:right;">Estimated Cost</th>
                <th style="text-align:right;">% of Total</th>
              </tr></thead>
              <tbody>
                ${zoneEntries.map(r => `
                  <tr>
                    <td style="font-weight:600;display:flex;align-items:center;gap:6px;">
                      ${r.zone ? `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${r.zone.color};flex-shrink:0;"></span>` : ''}
                      ${r.zone ? escHtml(r.zone.name) : '[Deleted Zone]'}
                    </td>
                    <td style="text-align:right;">${window.GCA.fmtCurrency(r.totalCost)}</td>
                    <td style="text-align:right;color:var(--color-text-muted);">${zoneTotal>0?(r.totalCost/zoneTotal*100).toFixed(1)+'%':'—'}</td>
                  </tr>`).join('')}
                <tr class="report-grand-total-row">
                  <td>Total</td>
                  <td style="text-align:right;">${window.GCA.fmtCurrency(zoneTotal)}</td>
                  <td style="text-align:right;">100%</td>
                </tr>
              </tbody>
            </table>
            </div>
          </div>
        </div>
      `;
    }

    return html;
  }

  // Calls app.js preparePrintView — must be in scope there
  function preparePrintView() {
    if (typeof window.GCA.preparePrintView === 'function') {
      window.GCA.preparePrintView();
    }
  }

  return { render };

})();
