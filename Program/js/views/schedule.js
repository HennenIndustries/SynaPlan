/* ============================================================
   GCA Planner — Schedule View
   ============================================================ */

window.GCA = window.GCA || {};
window.GCA.views = window.GCA.views || {};

window.GCA.views.schedule = (function () {

  const RATE_UNITS = ['oz/1000sqft','lbs/1000sqft','lbs/acre','oz/acre','gal/acre','fl.oz/acre','pts/acre','qt/acre','lbs/bag','other'];
  const TYPE_LABELS = { fertilizer:'Fertilizer', herbicide:'Herbicide', fungicide:'Fungicide', insecticide:'Insecticide', pgr:'PGR', 'soil-amendment':'Soil Amendment', other:'Other' };

  let filterZone   = '';
  let filterType   = '';
  let filterStatus = '';
  let filterDateFrom = '';
  let filterDateTo   = '';
  let expandedCompleteId = null;

  // Tracks product rows in the add/edit slide panel
  let formProductRows = [];
  let formRowCounter  = 0;

  function render(container) {
    const zones = window.GCA.data.getZones();

    container.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-title">Schedule</div>
          <div class="view-subtitle">Plan and track applications throughout the year</div>
        </div>
        <button id="add-app-btn" class="btn btn-primary">+ Add Application</button>
      </div>

      <div class="filter-bar">
        <span class="filter-bar-label">Filter:</span>
        <input id="sched-date-from" class="form-control" type="date" value="${filterDateFrom}" title="From date" style="min-width:140px;">
        <span class="text-muted">to</span>
        <input id="sched-date-to" class="form-control" type="date" value="${filterDateTo}" title="To date" style="min-width:140px;">
        <select id="sched-zone-filter" class="form-control">
          <option value="">All Zones</option>
          ${zones.map(z => `<option value="${z.id}" ${filterZone===z.id?'selected':''}>${escHtml(z.name)}</option>`).join('')}
        </select>
        <select id="sched-type-filter" class="form-control">
          <option value="">All Types</option>
          ${Object.entries(TYPE_LABELS).map(([k,v]) => `<option value="${k}" ${filterType===k?'selected':''}>${v}</option>`).join('')}
        </select>
        <select id="sched-status-filter" class="form-control">
          <option value="">All Statuses</option>
          <option value="planned"   ${filterStatus==='planned'  ?'selected':''}>Planned</option>
          <option value="completed" ${filterStatus==='completed'?'selected':''}>Completed</option>
          <option value="skipped"   ${filterStatus==='skipped'  ?'selected':''}>Skipped</option>
        </select>
        <button id="sched-clear-btn" class="btn btn-ghost btn-sm">Clear</button>
        <span id="sched-count" class="text-muted"></span>
      </div>

      <div id="app-list" class="app-list"></div>
    `;

    renderList();
    attachListeners();
  }

  function getFilteredApps() {
    let apps = window.GCA.data.getApplications();
    if (filterZone)   apps = apps.filter(a => a.zoneId === filterZone);
    if (filterStatus) apps = apps.filter(a => a.status === filterStatus);
    if (filterDateFrom) apps = apps.filter(a => a.scheduledDate >= filterDateFrom);
    if (filterDateTo)   apps = apps.filter(a => a.scheduledDate <= filterDateTo);
    if (filterType) {
      apps = apps.filter(a => {
        const prods = a.products || [];
        return prods.some(pr => {
          const p = window.GCA.data.getProductById(pr.productId);
          return p && p.type === filterType;
        });
      });
    }
    apps.sort((a, b) => (a.scheduledDate || '').localeCompare(b.scheduledDate || ''));
    return apps;
  }

  function renderList() {
    const list = document.getElementById('app-list');
    if (!list) return;
    const apps = getFilteredApps();

    const countEl = document.getElementById('sched-count');
    if (countEl) countEl.textContent = apps.length + ' application' + (apps.length !== 1 ? 's' : '');

    if (apps.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">&#128203;</div>
          <div class="empty-state-title">No Applications Found</div>
          <div class="empty-state-desc">Schedule a fertilizer or chemical application to get started.</div>
          <button class="btn btn-primary" id="empty-add-app-btn">+ Add Application</button>
        </div>`;
      const btn = document.getElementById('empty-add-app-btn');
      if (btn) btn.addEventListener('click', openAddForm);
      return;
    }

    list.innerHTML = apps.map(app => {
      const products = app.products || [];
      const zone     = window.GCA.data.getZoneById(app.zoneId);
      const d = new Date(app.scheduledDate + 'T00:00:00');
      const dateStr = d.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric', year:'numeric' });
      const isExpanded = expandedCompleteId === app.id;

      // Build product summary lines
      const productLines = products.map(pr => {
        const p = window.GCA.data.getProductById(pr.productId);
        return `<div style="display:flex;align-items:center;gap:6px;margin-bottom:2px;">
          ${p ? badgeHtml(p.type) : ''}
          <span class="app-item-product-name">${p ? escHtml(p.name) : '<span class="text-danger">[Deleted]</span>'}</span>
          <span class="text-muted" style="font-size:12px;">${pr.plannedRate ? pr.plannedRate + ' ' + escHtml(pr.plannedRateUnit||'') : ''}</span>
        </div>`;
      }).join('');

      const costInfo = window.GCA.calcAppCost(app);
      const costTag = costInfo.hasAnyCost
        ? `<div style="font-size:12px;font-weight:700;color:var(--color-primary);white-space:nowrap;">
             ${window.GCA.fmtCurrency(costInfo.totalMaterialCost)}
             <span style="font-weight:400;color:var(--color-text-muted);">${costInfo.hasZoneArea ? 'total' : '/area unit'}</span>
           </div>`
        : '';

      return `
        <div class="app-item-wrap" data-id="${app.id}">
          <div class="app-item">
            <div class="app-item-date">${dateStr}</div>
            <div class="app-item-zone">
              <span class="zone-dot" style="background:${zone ? zone.color : '#ccc'};"></span>
              <span>${zone ? escHtml(zone.name) : '<span class="text-danger">[Deleted Zone]</span>'}</span>
            </div>
            <div class="app-item-product" style="flex:2;">
              ${app.name ? `<div style="font-weight:700;font-size:14px;margin-bottom:4px;">${escHtml(app.name)}</div>` : ''}
              ${productLines || '<span class="text-muted">No products</span>'}
            </div>
            ${costTag}
            <div><span class="badge badge-${app.status}">${app.status}</span></div>
            <div class="app-item-actions">
              ${app.status === 'planned' ? `<button class="btn btn-success btn-xs complete-btn" data-id="${app.id}">&#10003; Complete</button>` : ''}
              ${app.status === 'planned' ? `<button class="btn btn-ghost btn-xs skip-btn" data-id="${app.id}">&#9940; Skip</button>` : ''}
              ${app.status === 'completed' ? `<button class="btn btn-ghost btn-xs reopen-btn" data-id="${app.id}">&#8635; Reopen</button>` : ''}
              <button class="btn btn-ghost btn-xs mix-sheet-btn" data-id="${app.id}" title="Print Mixing Sheet">&#129514; Mix</button>
              <button class="btn btn-ghost btn-xs edit-app-btn" data-id="${app.id}">&#9998;</button>
              <button class="btn btn-ghost btn-xs delete-app-btn" data-id="${app.id}" style="color:var(--color-danger);">&#128465;</button>
            </div>
          </div>
          ${isExpanded ? renderCompleteForm(app) : ''}
          ${app.status === 'completed' ? renderCompletionDetail(app) : ''}
        </div>
      `;
    }).join('');

    list.querySelectorAll('.complete-btn').forEach(btn =>
      btn.addEventListener('click', () => { expandedCompleteId = btn.dataset.id; renderList(); }));
    list.querySelectorAll('.skip-btn').forEach(btn =>
      btn.addEventListener('click', () => skipApp(btn.dataset.id)));
    list.querySelectorAll('.reopen-btn').forEach(btn =>
      btn.addEventListener('click', () => reopenApp(btn.dataset.id)));
    list.querySelectorAll('.edit-app-btn').forEach(btn =>
      btn.addEventListener('click', () => openEditForm(btn.dataset.id)));
    list.querySelectorAll('.delete-app-btn').forEach(btn =>
      btn.addEventListener('click', () => confirmDeleteApp(btn.dataset.id)));
    list.querySelectorAll('.mix-sheet-btn').forEach(btn =>
      btn.addEventListener('click', () => window.GCA.openMixingSheet(btn.dataset.id)));
    list.querySelectorAll('.save-complete-btn').forEach(btn =>
      btn.addEventListener('click', () => submitComplete(btn.dataset.id)));
    list.querySelectorAll('.cancel-complete-btn').forEach(btn =>
      btn.addEventListener('click', () => { expandedCompleteId = null; renderList(); }));
  }

  function renderCompleteForm(app) {
    const today = new Date().toISOString().split('T')[0];
    const products = app.products || [];

    const productActualRows = products.map((pr, idx) => {
      const p = window.GCA.data.getProductById(pr.productId);
      return `
        <div style="background:#fff;border:1px solid var(--color-border);border-radius:4px;padding:10px;margin-bottom:8px;">
          <div style="font-weight:600;font-size:13px;margin-bottom:8px;">${p ? escHtml(p.name) : '[Deleted Product]'}</div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Actual Rate</label>
              <input id="cf-rate-${app.id}-${idx}" class="form-control" type="number" step="any" min="0" value="${pr.plannedRate || ''}">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Actual Unit</label>
              <select id="cf-rateunit-${app.id}-${idx}" class="form-control">
                ${RATE_UNITS.map(u => `<option value="${u}" ${(pr.plannedRateUnit||RATE_UNITS[0])===u?'selected':''}>${u}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="app-item-complete-form">
        <strong>Mark as Completed</strong>
        <div class="form-row mt-12">
          <div class="form-group">
            <label class="form-label">Date Applied <span class="required">*</span></label>
            <input id="cf-date-${app.id}" class="form-control" type="date" value="${today}">
          </div>
          <div class="form-group">
            <label class="form-label">Applicator Name</label>
            <input id="cf-applicator-${app.id}" class="form-control" type="text" placeholder="e.g. J. Smith">
          </div>
        </div>
        ${products.length > 0 ? `<div style="font-size:12px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;margin-bottom:8px;letter-spacing:0.05em;">Actual Rates per Product</div>${productActualRows}` : ''}
        <div class="form-group">
          <label class="form-label">Weather Conditions</label>
          <input id="cf-weather-${app.id}" class="form-control" type="text" placeholder="e.g. Calm, 72°F, low humidity">
        </div>
        <div class="form-group">
          <label class="form-label">Completion Notes</label>
          <textarea id="cf-notes-${app.id}" class="form-control" rows="2" placeholder="Any observations..."></textarea>
        </div>
        <div style="display:flex;gap:8px;margin-top:4px;">
          <button class="btn btn-success btn-sm save-complete-btn" data-id="${app.id}">&#10003; Save Completion</button>
          <button class="btn btn-secondary btn-sm cancel-complete-btn" data-id="${app.id}">Cancel</button>
        </div>
      </div>
    `;
  }

  function renderCompletionDetail(app) {
    if (app.status !== 'completed') return '';
    const products = app.products || [];
    const completedRates = products.map(pr => {
      const p = window.GCA.data.getProductById(pr.productId);
      const name = p ? p.name : '[Deleted]';
      return pr.actualRate ? `${name}: ${pr.actualRate} ${pr.actualRateUnit||''}` : null;
    }).filter(Boolean).join(' &bull; ');

    return `
      <div style="font-size:12px;color:var(--color-text-muted);padding:6px 16px;background:#E6F5FD;border-top:1px solid var(--color-border);">
        &#10003; Completed ${app.completedDate ? fmtDateShort(app.completedDate) : ''}
        ${app.applicatorName ? ' by ' + escHtml(app.applicatorName) : ''}
        ${completedRates ? ' &bull; ' + completedRates : ''}
        ${app.weatherConditions ? ' &bull; ' + escHtml(app.weatherConditions) : ''}
      </div>
    `;
  }

  function submitComplete(id) {
    const app = window.GCA.data.getApplicationById(id);
    if (!app) return;

    const completedDate = document.getElementById('cf-date-' + id).value;
    if (!completedDate) { window.GCA.toast('Please enter the date applied.', 'error'); return; }

    const products = (app.products || []).map((pr, idx) => {
      const rateEl     = document.getElementById('cf-rate-' + id + '-' + idx);
      const rateUnitEl = document.getElementById('cf-rateunit-' + id + '-' + idx);
      return {
        ...pr,
        actualRate:    rateEl     ? (parseFloat(rateEl.value) || null) : pr.actualRate,
        actualRateUnit: rateUnitEl ? rateUnitEl.value                  : pr.actualRateUnit,
      };
    });

    window.GCA.data.markComplete(id, {
      completedDate,
      products,
      applicatorName:    document.getElementById('cf-applicator-' + id).value.trim(),
      weatherConditions: document.getElementById('cf-weather-' + id).value.trim(),
      completionNotes:   document.getElementById('cf-notes-' + id).value.trim(),
    });

    expandedCompleteId = null;
    renderList();
    window.GCA.toast('Application marked as completed.');
  }

  function skipApp(id) {
    window.GCA.modal.confirm(
      'Skip Application',
      '<p>Mark this application as <strong>skipped</strong>?</p>',
      () => {
        const app = window.GCA.data.getApplicationById(id);
        if (app) { app.status = 'skipped'; window.GCA.data.saveApplication(app); renderList(); window.GCA.toast('Application skipped.'); }
      },
      'Skip', 'btn-warning'
    );
  }

  function reopenApp(id) {
    const app = window.GCA.data.getApplicationById(id);
    if (app) {
      app.status = 'planned';
      app.completedDate = null;
      app.applicatorName = null;
      app.weatherConditions = null;
      app.completionNotes = null;
      app.products = (app.products || []).map(pr => ({ ...pr, actualRate: null, actualRateUnit: null }));
      window.GCA.data.saveApplication(app);
      renderList();
      window.GCA.toast('Application reopened as planned.');
    }
  }

  // ── Product Row Helpers for the Form ──

  function createProductRow(pr) {
    const id = ++formRowCounter;
    formProductRows.push({ rowId: id, productId: pr ? pr.productId : '', plannedRate: pr ? pr.plannedRate : '', plannedRateUnit: pr ? pr.plannedRateUnit : RATE_UNITS[0] });
    return id;
  }

  function renderProductRows() {
    const container = document.getElementById('product-rows-container');
    if (!container) return;
    const allProducts = window.GCA.data.getProducts();

    container.innerHTML = formProductRows.map((row, i) => {
      const selectedProduct = row.productId ? window.GCA.data.getProductById(row.productId) : null;
      return `
        <div class="product-form-row" data-row-id="${row.rowId}" style="background:#F4F9FC;border:1px solid var(--color-border);border-radius:6px;padding:12px;margin-bottom:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <span style="font-size:12px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;">Product ${i+1}</span>
            ${formProductRows.length > 1 ? `<button type="button" class="btn btn-ghost btn-xs remove-product-row-btn" data-row-id="${row.rowId}" style="color:var(--color-danger);">&#10005; Remove</button>` : ''}
          </div>
          <div class="form-group" style="margin-bottom:10px;">
            <label class="form-label">Product <span class="required">*</span></label>
            <div class="searchable-dropdown">
              <input class="form-control prod-row-search" type="text" placeholder="Search product..." autocomplete="off"
                data-row-id="${row.rowId}"
                value="${escHtml(selectedProduct ? selectedProduct.name : '')}">
              <input type="hidden" class="prod-row-id-hidden" data-row-id="${row.rowId}" value="${escHtml(row.productId || '')}">
              <ul class="searchable-dropdown-list prod-row-list" data-row-id="${row.rowId}">
                ${allProducts.map(p => `
                  <li class="searchable-dropdown-item" data-id="${p.id}" data-rate="${p.applicationRate}" data-rateunit="${escHtml(p.rateUnit||'')}">
                    <span>${escHtml(p.name)}</span>
                    <span class="badge badge-${p.type}">${TYPE_LABELS[p.type]||p.type}</span>
                  </li>`).join('')}
              </ul>
            </div>
          </div>
          <div class="form-row" style="margin-bottom:0;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Planned Rate</label>
              <input class="form-control prod-row-rate" type="number" step="any" min="0"
                data-row-id="${row.rowId}" value="${escHtml(String(row.plannedRate || ''))}" placeholder="e.g. 0.4">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Rate Unit</label>
              <select class="form-control prod-row-rateunit" data-row-id="${row.rowId}">
                ${RATE_UNITS.map(u => `<option value="${u}" ${(row.plannedRateUnit||RATE_UNITS[0])===u?'selected':''}>${u}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Attach searchable dropdown + row removal listeners
    container.querySelectorAll('.prod-row-search').forEach(input => {
      const rowId   = parseInt(input.dataset.rowId);
      const list    = container.querySelector(`.prod-row-list[data-row-id="${rowId}"]`);
      const hidden  = container.querySelector(`.prod-row-id-hidden[data-row-id="${rowId}"]`);

      input.addEventListener('focus', () => list.classList.add('open'));
      input.addEventListener('input', function () {
        const q = this.value.toLowerCase();
        list.querySelectorAll('.searchable-dropdown-item').forEach(item => {
          item.style.display = item.textContent.toLowerCase().includes(q) ? '' : 'none';
        });
        hidden.value = '';
        updateFormRow(rowId, { productId: '' });
      });
      input.addEventListener('blur', () => setTimeout(() => list.classList.remove('open'), 150));

      list.querySelectorAll('.searchable-dropdown-item').forEach(item => {
        item.addEventListener('mousedown', function (e) {
          e.preventDefault();
          input.value  = this.querySelector('span').textContent;
          hidden.value = this.dataset.id;
          list.classList.remove('open');
          updateFormRow(rowId, { productId: this.dataset.id });
          // Pre-fill rate if empty
          const rateEl     = container.querySelector(`.prod-row-rate[data-row-id="${rowId}"]`);
          const rateUnitEl = container.querySelector(`.prod-row-rateunit[data-row-id="${rowId}"]`);
          if (rateEl && !rateEl.value) {
            const baseRate = parseFloat(this.dataset.rate) || 0;
            const rate = window.GCA.albertMode ? +(baseRate * 0.5).toFixed(4) : baseRate;
            rateEl.value = rate;
            updateFormRow(rowId, { plannedRate: rate || null });
          }
          if (rateUnitEl) {
            const unit = this.dataset.rateunit;
            Array.from(rateUnitEl.options).forEach(o => { o.selected = o.value === unit; });
            updateFormRow(rowId, { plannedRateUnit: unit });
          }
        });
      });
    });

    container.querySelectorAll('.prod-row-rate').forEach(input => {
      input.addEventListener('input', function () {
        updateFormRow(parseInt(this.dataset.rowId), { plannedRate: parseFloat(this.value) || null });
      });
    });

    container.querySelectorAll('.prod-row-rateunit').forEach(sel => {
      sel.addEventListener('change', function () {
        updateFormRow(parseInt(this.dataset.rowId), { plannedRateUnit: this.value });
      });
    });

    container.querySelectorAll('.remove-product-row-btn').forEach(btn => {
      btn.addEventListener('click', function () {
        formProductRows = formProductRows.filter(r => r.rowId !== parseInt(this.dataset.rowId));
        renderProductRows();
      });
    });
  }

  function updateFormRow(rowId, patch) {
    const row = formProductRows.find(r => r.rowId === rowId);
    if (row) Object.assign(row, patch);
  }

  function buildAppForm(existingApp, prefilledDate) {
    return `
      <form id="app-form" autocomplete="off">
        <div class="form-group">
          <label class="form-label">Application Name</label>
          <input id="af-name" class="form-control" type="text" value="${escHtml(existingApp ? existingApp.name || '' : '')}" placeholder="e.g. Spring Fungicide Program">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Zone <span class="required">*</span></label>
            <select id="af-zone" class="form-control">
              <option value="">— Select Zone —</option>
              ${window.GCA.data.getZones().map(z => `<option value="${z.id}" ${existingApp && existingApp.zoneId === z.id ? 'selected' : ''}>${escHtml(z.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Scheduled Date <span class="required">*</span></label>
            <input id="af-date" class="form-control" type="date" value="${existingApp ? existingApp.scheduledDate || '' : (prefilledDate || new Date().toISOString().split('T')[0])}">
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <label class="form-label" style="margin-bottom:0;">Products <span class="required">*</span></label>
          <button type="button" id="add-product-row-btn" class="btn btn-secondary btn-sm">+ Add Product</button>
        </div>
        <div id="product-rows-container"></div>

        <div class="form-group mt-8">
          <label class="form-label">Notes</label>
          <textarea id="af-notes" class="form-control" rows="3">${existingApp ? escHtml(existingApp.notes || '') : ''}</textarea>
        </div>
        <div style="display:flex;gap:8px;margin-top:8px;">
          <button type="submit" class="btn btn-primary">${existingApp ? 'Save Changes' : 'Add Application'}</button>
          <button type="button" id="af-cancel" class="btn btn-secondary">Cancel</button>
        </div>
      </form>
    `;
  }

  function openAddForm(prefilledDate) {
    const zones    = window.GCA.data.getZones();
    const products = window.GCA.data.getProducts();
    if (zones.length === 0)    { window.GCA.toast('Add at least one zone in Settings first.', 'error'); return; }
    if (products.length === 0) { window.GCA.toast('Add at least one product first.', 'error'); return; }

    formProductRows = [];
    formRowCounter  = 0;
    createProductRow(null);

    window.GCA.slidePanel.open('Add Application', buildAppForm(null, prefilledDate));
    renderProductRows();
    initFormListeners(null);
  }

  function openEditForm(id) {
    const app = window.GCA.data.getApplicationById(id);
    if (!app) return;

    formProductRows = [];
    formRowCounter  = 0;
    (app.products || []).forEach(pr => createProductRow(pr));
    if (formProductRows.length === 0) createProductRow(null);

    window.GCA.slidePanel.open('Edit Application', buildAppForm(app));
    renderProductRows();
    initFormListeners(id);
  }

  function initFormListeners(editId) {
    document.getElementById('add-product-row-btn').addEventListener('click', () => {
      createProductRow(null);
      renderProductRows();
    });

    document.getElementById('af-cancel').addEventListener('click', () => window.GCA.slidePanel.close());
    document.getElementById('app-form').addEventListener('submit', function (e) {
      e.preventDefault();
      submitAppForm(editId);
    });
  }

  function submitAppForm(editId) {
    const zoneId = document.getElementById('af-zone').value;
    const date   = document.getElementById('af-date').value;

    if (!zoneId || !date) {
      window.GCA.toast('Zone and date are required.', 'error'); return;
    }

    // Gather products from formProductRows (cross-check with hidden inputs for final values)
    const container = document.getElementById('product-rows-container');
    const products = formProductRows.map(row => {
      const hiddenEl   = container ? container.querySelector(`.prod-row-id-hidden[data-row-id="${row.rowId}"]`) : null;
      const rateEl     = container ? container.querySelector(`.prod-row-rate[data-row-id="${row.rowId}"]`)      : null;
      const rateUnitEl = container ? container.querySelector(`.prod-row-rateunit[data-row-id="${row.rowId}"]`) : null;
      return {
        productId:    hiddenEl   ? hiddenEl.value   : row.productId,
        plannedRate:  rateEl     ? parseFloat(rateEl.value) || null : row.plannedRate,
        plannedRateUnit: rateUnitEl ? rateUnitEl.value : row.plannedRateUnit,
        actualRate:   null,
        actualRateUnit: null,
      };
    }).filter(pr => pr.productId);

    if (products.length === 0) {
      window.GCA.toast('Add at least one product.', 'error'); return;
    }

    const app = {
      name:          document.getElementById('af-name').value.trim(),
      zoneId,
      scheduledDate: date,
      products,
      notes: document.getElementById('af-notes').value.trim(),
    };

    if (editId) app.id = editId;
    window.GCA.data.saveApplication(app);
    window.GCA.slidePanel.close();
    if (document.getElementById('app-list')) {
      renderList();
    } else if (window.GCA.views.calendar && window.GCA.views.calendar.renderGrid) {
      window.GCA.views.calendar.renderGrid();
    }
    window.GCA.toast(editId ? 'Application updated.' : 'Application scheduled.');
  }

  function confirmDeleteApp(id) {
    window.GCA.modal.confirm(
      'Delete Application',
      '<p>Permanently delete this application?</p>',
      () => { window.GCA.data.deleteApplication(id); renderList(); window.GCA.toast('Application deleted.'); },
      'Delete'
    );
  }

  function attachListeners() {
    document.getElementById('add-app-btn').addEventListener('click', openAddForm);
    document.getElementById('sched-date-from').addEventListener('change', function () { filterDateFrom = this.value; renderList(); });
    document.getElementById('sched-date-to').addEventListener('change', function () { filterDateTo = this.value; renderList(); });
    document.getElementById('sched-zone-filter').addEventListener('change', function () { filterZone = this.value; renderList(); });
    document.getElementById('sched-type-filter').addEventListener('change', function () { filterType = this.value; renderList(); });
    document.getElementById('sched-status-filter').addEventListener('change', function () { filterStatus = this.value; renderList(); });
    document.getElementById('sched-clear-btn').addEventListener('click', () => {
      filterZone = filterType = filterStatus = filterDateFrom = filterDateTo = '';
      ['sched-date-from','sched-date-to','sched-zone-filter','sched-type-filter','sched-status-filter']
        .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      renderList();
    });
  }

  function badgeHtml(type) {
    return `<span class="badge badge-${type}">${TYPE_LABELS[type] || type}</span>`;
  }

  function fmtDateShort(dateStr) {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
  }

  function escHtml(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return { render, openAddForm };
})();
