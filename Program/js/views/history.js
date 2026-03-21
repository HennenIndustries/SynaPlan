/* ============================================================
   GCA Planner — History View
   ============================================================ */

window.GCA = window.GCA || {};
window.GCA.views = window.GCA.views || {};

window.GCA.views.history = (function () {

  const TYPE_LABELS = { fertilizer:'Fertilizer', herbicide:'Herbicide', fungicide:'Fungicide', insecticide:'Insecticide', pgr:'PGR', 'soil-amendment':'Soil Amendment', other:'Other' };

  let filterYear   = String(new Date().getFullYear());
  let filterMonth  = '';
  let filterZone   = '';
  let filterStatus = '';
  let filterType   = '';
  let searchText   = '';
  let sortCol      = 'scheduledDate';
  let sortDir      = 'asc';

  function render(container) {
    const zones = window.GCA.data.getZones();
    const years = getAvailableYears();

    container.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-title">Application History</div>
          <div class="view-subtitle">Complete record of planned and completed applications</div>
        </div>
        <button id="export-csv-btn" class="btn btn-secondary">&#128438; Export CSV</button>
      </div>

      <div class="filter-bar">
        <span class="filter-bar-label">Filter:</span>
        <select id="hist-year" class="form-control" style="width:auto;">
          <option value="">All Years</option>
          ${years.map(y => `<option value="${y}" ${filterYear===y?'selected':''}>${y}</option>`).join('')}
        </select>
        <select id="hist-month" class="form-control" style="width:auto;">
          <option value="">All Months</option>
          ${['January','February','March','April','May','June','July','August','September','October','November','December']
            .map((m, i) => `<option value="${String(i+1).padStart(2,'0')}" ${filterMonth===String(i+1).padStart(2,'0')?'selected':''}>${m}</option>`).join('')}
        </select>
        <select id="hist-zone" class="form-control">
          <option value="">All Zones</option>
          ${zones.map(z => `<option value="${z.id}" ${filterZone===z.id?'selected':''}>${escHtml(z.name)}</option>`).join('')}
        </select>
        <select id="hist-status" class="form-control">
          <option value="">All Statuses</option>
          <option value="planned"   ${filterStatus==='planned'  ?'selected':''}>Planned</option>
          <option value="completed" ${filterStatus==='completed'?'selected':''}>Completed</option>
          <option value="skipped"   ${filterStatus==='skipped'  ?'selected':''}>Skipped</option>
        </select>
        <select id="hist-type" class="form-control">
          <option value="">All Types</option>
          ${Object.entries(TYPE_LABELS).map(([k,v]) => `<option value="${k}" ${filterType===k?'selected':''}>${v}</option>`).join('')}
        </select>
        <input id="hist-search" class="form-control" type="text" placeholder="Search product..." value="${escHtml(searchText)}" style="min-width:150px;">
        <button id="hist-clear-btn" class="btn btn-ghost btn-sm">Clear</button>
        <span id="hist-count" class="text-muted"></span>
      </div>

      <div class="table-wrap">
        <table class="table" id="history-table">
          <thead>
            <tr>
              <th data-col="status"        title="Sort">Status</th>
              <th data-col="scheduledDate" title="Sort" class="sort-asc">Scheduled</th>
              <th data-col="completedDate" title="Sort">Completed</th>
              <th data-col="zone"          title="Sort">Zone</th>
              <th data-col="name"          title="Sort">Name</th>
              <th data-col="product"       title="Sort">Products</th>
              <th>Planned Rate</th>
              <th>Actual Rate</th>
              <th>Est. Cost</th>
              <th>Applicator</th>
              <th>Notes</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="history-tbody"></tbody>
        </table>
      </div>
    `;

    renderTable();
    attachListeners();
  }

  function getFilteredApps() {
    let apps = window.GCA.data.getApplications();

    if (filterYear)   apps = apps.filter(a => a.scheduledDate && a.scheduledDate.startsWith(filterYear));
    if (filterMonth)  apps = apps.filter(a => a.scheduledDate && a.scheduledDate.slice(5, 7) === filterMonth);
    if (filterZone)   apps = apps.filter(a => a.zoneId === filterZone);
    if (filterStatus) apps = apps.filter(a => a.status === filterStatus);
    if (filterType) {
      apps = apps.filter(a => {
        const prods = a.products || [];
        return prods.some(pr => {
          const p = window.GCA.data.getProductById(pr.productId);
          return p && p.type === filterType;
        });
      });
    }
    if (searchText) {
      const q = searchText.toLowerCase();
      apps = apps.filter(a => {
        const prods = a.products || [];
        return prods.some(pr => {
          const p = window.GCA.data.getProductById(pr.productId);
          return p && p.name.toLowerCase().includes(q);
        });
      });
    }

    // Sort
    apps.sort((a, b) => {
      let va, vb;
      if (sortCol === 'scheduledDate') { va = a.scheduledDate || ''; vb = b.scheduledDate || ''; }
      else if (sortCol === 'completedDate') { va = a.completedDate || ''; vb = b.completedDate || ''; }
      else if (sortCol === 'status') { va = a.status || ''; vb = b.status || ''; }
      else if (sortCol === 'name') { va = a.name || ''; vb = b.name || ''; }
      else if (sortCol === 'zone') {
        const za = window.GCA.data.getZoneById(a.zoneId); va = za ? za.name : '';
        const zb = window.GCA.data.getZoneById(b.zoneId); vb = zb ? zb.name : '';
      } else if (sortCol === 'product') {
        const pa = (a.products||[])[0]; const prod_a = pa ? window.GCA.data.getProductById(pa.productId) : null; va = prod_a ? prod_a.name : '';
        const pb = (b.products||[])[0]; const prod_b = pb ? window.GCA.data.getProductById(pb.productId) : null; vb = prod_b ? prod_b.name : '';
      } else if (sortCol === 'type') {
        const pa = (a.products||[])[0]; const prod_a = pa ? window.GCA.data.getProductById(pa.productId) : null; va = prod_a ? prod_a.type : '';
        const pb = (b.products||[])[0]; const prod_b = pb ? window.GCA.data.getProductById(pb.productId) : null; vb = prod_b ? prod_b.type : '';
      } else { va = a[sortCol] || ''; vb = b[sortCol] || ''; }

      const cmp = va.localeCompare(vb);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return apps;
  }

  function renderTable() {
    const tbody = document.getElementById('history-tbody');
    if (!tbody) return;

    const apps = getFilteredApps();
    const countEl = document.getElementById('hist-count');
    if (countEl) countEl.textContent = apps.length + ' record' + (apps.length !== 1 ? 's' : '');

    // Update sort indicators
    document.querySelectorAll('#history-table th[data-col]').forEach(th => {
      th.classList.remove('sort-asc', 'sort-desc');
      if (th.dataset.col === sortCol) th.classList.add(sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
    });

    if (apps.length === 0) {
      tbody.innerHTML = `<tr><td colspan="12" style="text-align:center;color:#aaa;padding:40px;">No records match your filters.</td></tr>`;
      return;
    }

    tbody.innerHTML = apps.map(app => {
      const zone       = window.GCA.data.getZoneById(app.zoneId);
      const statusIcon = app.status === 'completed' ? '&#10003;' : app.status === 'skipped' ? '&#10007;' : '&#9675;';

      const prods    = app.products || [];
      const costInfo = window.GCA.calcAppCost(app);
      const costCell = costInfo.hasAnyCost
        ? `<span style="font-weight:700;color:var(--color-primary);">${window.GCA.fmtCurrency(costInfo.totalMaterialCost)}</span>
           <div style="font-size:10px;color:var(--color-text-muted);">${costInfo.hasZoneArea ? 'zone total' : '/area unit'}</div>`
        : '—';
      const productCell = prods.length === 0
        ? '—'
        : prods.map(pr => {
            const p = window.GCA.data.getProductById(pr.productId);
            return `<div style="margin-bottom:2px;">
              <span style="font-weight:600;">${p ? escHtml(p.name) : '<span class="text-danger">[Deleted]</span>'}</span>
              ${p ? `<span class="badge badge-${p.type}" style="margin-left:4px;">${TYPE_LABELS[p.type]||p.type}</span>` : ''}
            </div>`;
          }).join('');

      const plannedRateCell = prods.length === 0
        ? '—'
        : prods.map(pr => {
            const p = window.GCA.data.getProductById(pr.productId);
            const name = p ? p.name.split(' ')[0] : '?'; // abbreviated name
            return pr.plannedRate ? `<div style="white-space:nowrap;font-size:12px;">${pr.plannedRate} ${escHtml(pr.plannedRateUnit||'')}</div>` : '';
          }).join('');

      const actualRateCell = prods.length === 0
        ? '—'
        : prods.map(pr => {
            return pr.actualRate ? `<div style="white-space:nowrap;font-size:12px;">${pr.actualRate} ${escHtml(pr.actualRateUnit||'')}</div>` : '';
          }).join('') || '—';

      return `
        <tr class="status-${app.status}" data-id="${app.id}">
          <td>
            <span class="status-icon" title="${app.status}">${statusIcon}</span>
            <span class="badge badge-${app.status}">${app.status}</span>
          </td>
          <td style="white-space:nowrap;">${app.scheduledDate ? fmtDate(app.scheduledDate) : '—'}</td>
          <td style="white-space:nowrap;">${app.completedDate ? fmtDate(app.completedDate) : '—'}</td>
          <td>
            <div style="display:flex;align-items:center;gap:6px;">
              ${zone ? `<span class="zone-dot" style="background:${zone.color};"></span>` : ''}
              ${zone ? escHtml(zone.name) : '<span class="text-danger">[Deleted]</span>'}
            </div>
          </td>
          <td style="font-weight:${app.name ? '600' : '400'};color:${app.name ? 'var(--color-text)' : 'var(--color-text-muted)'};">${escHtml(app.name || '—')}</td>
          <td>${productCell}</td>
          <td>${plannedRateCell || '—'}</td>
          <td>${actualRateCell}</td>
          <td>${costCell}</td>
          <td>${escHtml(app.applicatorName || '—')}</td>
          <td class="text-muted" style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escHtml(app.notes||'')}">${escHtml(app.notes || '—')}</td>
          <td>
            <div class="table-actions">
              <button class="btn btn-ghost btn-xs delete-hist-btn" data-id="${app.id}" title="Delete" style="color:var(--color-danger);">&#128465;</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.delete-hist-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        window.GCA.modal.confirm(
          'Delete Record',
          '<p>Permanently delete this application record?</p>',
          () => { window.GCA.data.deleteApplication(btn.dataset.id); renderTable(); window.GCA.toast('Record deleted.'); },
          'Delete'
        );
      });
    });
  }

  function exportCSV() {
    const apps = getFilteredApps();
    const csv  = window.GCA.data.exportCSV(apps);
    const a    = document.createElement('a');
    const year = filterYear || new Date().getFullYear();
    a.href     = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download = `spray-log-${year}.csv`;
    a.click();
    window.GCA.toast('CSV exported.');
  }

  function getAvailableYears() {
    const apps = window.GCA.data.getApplications();
    const years = new Set([String(new Date().getFullYear())]);
    apps.forEach(a => { if (a.scheduledDate) years.add(a.scheduledDate.slice(0, 4)); });
    return Array.from(years).sort().reverse();
  }

  function attachListeners() {
    document.getElementById('hist-year').addEventListener('change', function () { filterYear = this.value; renderTable(); });
    document.getElementById('hist-month').addEventListener('change', function () { filterMonth = this.value; renderTable(); });
    document.getElementById('hist-zone').addEventListener('change', function () { filterZone = this.value; renderTable(); });
    document.getElementById('hist-status').addEventListener('change', function () { filterStatus = this.value; renderTable(); });
    document.getElementById('hist-type').addEventListener('change', function () { filterType = this.value; renderTable(); });
    document.getElementById('hist-search').addEventListener('input', function () { searchText = this.value; renderTable(); });
    document.getElementById('export-csv-btn').addEventListener('click', exportCSV);

    document.getElementById('hist-clear-btn').addEventListener('click', () => {
      filterYear = filterMonth = filterZone = filterStatus = filterType = searchText = '';
      document.getElementById('hist-year').value   = '';
      document.getElementById('hist-month').value  = '';
      document.getElementById('hist-zone').value   = '';
      document.getElementById('hist-status').value = '';
      document.getElementById('hist-type').value   = '';
      document.getElementById('hist-search').value = '';
      renderTable();
    });

    // Column sort
    document.querySelectorAll('#history-table th[data-col]').forEach(th => {
      th.addEventListener('click', function () {
        const col = this.dataset.col;
        if (sortCol === col) { sortDir = sortDir === 'asc' ? 'desc' : 'asc'; }
        else { sortCol = col; sortDir = 'asc'; }
        renderTable();
      });
    });
  }

  function fmtDate(dateStr) {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
  }

  function escHtml(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return { render };
})();
