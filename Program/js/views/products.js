/* ============================================================
   GCA Planner — Products View
   ============================================================ */

window.GCA = window.GCA || {};
window.GCA.views = window.GCA.views || {};

window.GCA.views.products = (function () {

  const TYPES = ['fertilizer', 'herbicide', 'fungicide', 'insecticide', 'pgr', 'soil-amendment', 'other'];
  const TYPE_LABELS = {
    fertilizer: 'Fertilizer', herbicide: 'Herbicide', fungicide: 'Fungicide',
    insecticide: 'Insecticide', pgr: 'PGR', 'soil-amendment': 'Soil Amendment', other: 'Other',
  };
  const RATE_UNITS = ['oz/1000sqft','lbs/1000sqft','lbs/acre','oz/acre','gal/acre','fl.oz/acre','pts/acre','qt/acre','lbs/bag','other'];

  let filterText = '';
  let filterType = '';
  let sortBy = 'name-asc';

  function render(container) {
    container.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-title">Product Library</div>
          <div class="view-subtitle">Fertilizers, chemicals, and other inputs</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button id="import-product-btn" class="btn btn-secondary">&#8679; Import</button>
          <button id="add-product-btn" class="btn btn-primary">+ Add Product</button>
        </div>
      </div>

      <div class="filter-bar">
        <span class="filter-bar-label">Filter:</span>
        <input id="prod-search" class="form-control" type="text" placeholder="Search name or ingredient..." value="${escHtml(filterText)}" style="min-width:220px;">
        <select id="prod-type-filter" class="form-control">
          <option value="">All Types</option>
          ${TYPES.map(t => `<option value="${t}" ${filterType === t ? 'selected' : ''}>${TYPE_LABELS[t]}</option>`).join('')}
        </select>
        <select id="prod-sort" class="form-control">
          <option value="name-asc"  ${sortBy==='name-asc'  ? 'selected':''}>Name A–Z</option>
          <option value="name-desc" ${sortBy==='name-desc' ? 'selected':''}>Name Z–A</option>
          <option value="type"      ${sortBy==='type'      ? 'selected':''}>By Type</option>
          <option value="recent"    ${sortBy==='recent'    ? 'selected':''}>Recently Added</option>
        </select>
        <span id="prod-count" class="text-muted"></span>
      </div>

      <div id="product-grid" class="product-grid"></div>
    `;

    renderCards();
    attachListeners();
  }

  function getFilteredProducts() {
    let products = window.GCA.data.getProducts();
    if (filterType) products = products.filter(p => p.type === filterType);
    if (filterText) {
      const q = filterText.toLowerCase();
      products = products.filter(p =>
        p.name.toLowerCase().includes(q) || (p.activeIngredient || '').toLowerCase().includes(q)
      );
    }
    if (sortBy === 'name-asc')  products.sort((a,b) => a.name.localeCompare(b.name));
    if (sortBy === 'name-desc') products.sort((a,b) => b.name.localeCompare(a.name));
    if (sortBy === 'type')      products.sort((a,b) => (a.type || '').localeCompare(b.type || ''));
    if (sortBy === 'recent')    products.sort((a,b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return products;
  }

  function renderCards() {
    const grid = document.getElementById('product-grid');
    if (!grid) return;
    const products = getFilteredProducts();

    const countEl = document.getElementById('prod-count');
    if (countEl) countEl.textContent = products.length + ' product' + (products.length !== 1 ? 's' : '');

    if (products.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <div class="empty-state-icon">&#9879;</div>
          <div class="empty-state-title">No Products Found</div>
          <div class="empty-state-desc">Add fertilizers, chemicals, and other inputs to your product library.</div>
          <button class="btn btn-primary" id="empty-add-btn">+ Add Product</button>
        </div>`;
      const emptyBtn = document.getElementById('empty-add-btn');
      if (emptyBtn) emptyBtn.addEventListener('click', () => openProductForm(null));
      return;
    }

    grid.innerHTML = products.map(p => `
      <div class="product-card" data-id="${p.id}">
        <div class="product-card-header">
          <div>
            <div class="product-card-name">${escHtml(p.name)}</div>
            <div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap;">
              <span class="badge badge-${p.type}">${TYPE_LABELS[p.type] || p.type}</span>
            </div>
          </div>
        </div>
        <div class="product-card-meta">
          ${p.activeIngredient ? `<span>&#128200; ${escHtml(p.activeIngredient)}</span>` : ''}
          ${p.manufacturer ? `<span>&#127981; ${escHtml(p.manufacturer)}</span>` : ''}
          ${p.epaRegNumber ? `<span>EPA: ${escHtml(p.epaRegNumber)}</span>` : ''}
        </div>
        <div style="font-size:13px;color:var(--color-text);display:flex;gap:16px;flex-wrap:wrap;">
          <span><strong>Rate:</strong> ${p.applicationRate} ${escHtml(p.rateUnit || '')}</span>
          ${p.containerSize ? `<span><strong>Container:</strong> ${escHtml(p.containerSize)}${p.containerAmount ? ' (' + p.containerAmount + ' ' + escHtml(p.rateUnit || '') + ')' : ''}</span>` : ''}
          ${p.containerCost != null ? `<span><strong>Cost:</strong> $${p.containerCost.toFixed(2)}/container${p.containerAmount ? ' ($' + (p.containerCost / p.containerAmount).toFixed(4) + '/' + escHtml(p.rateUnit || 'unit') + ')' : ''}</span>` : ''}
        </div>
        ${p.notes ? `<div class="text-muted" style="font-size:12px;line-height:1.4;">${escHtml(p.notes)}</div>` : ''}
        <div class="product-card-footer">
          <span class="text-muted" style="font-size:11px;">${p.createdAt ? 'Added ' + fmtDate(p.createdAt) : ''}</span>
          <div class="table-actions">
            <button class="btn btn-secondary btn-sm edit-prod-btn" data-id="${p.id}">&#9998; Edit</button>
            <button class="btn btn-ghost btn-sm delete-prod-btn" data-id="${p.id}" style="color:var(--color-danger);">&#128465;</button>
          </div>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('.edit-prod-btn').forEach(btn =>
      btn.addEventListener('click', () => openProductForm(btn.dataset.id)));
    grid.querySelectorAll('.delete-prod-btn').forEach(btn =>
      btn.addEventListener('click', () => confirmDeleteProduct(btn.dataset.id)));
  }

  function attachListeners() {
    document.getElementById('add-product-btn').addEventListener('click', () => openProductForm(null));
    document.getElementById('import-product-btn').addEventListener('click', openImportPanel);
    document.getElementById('prod-search').addEventListener('input', function () {
      filterText = this.value; renderCards();
    });
    document.getElementById('prod-type-filter').addEventListener('change', function () {
      filterType = this.value; renderCards();
    });
    document.getElementById('prod-sort').addEventListener('change', function () {
      sortBy = this.value; renderCards();
    });
  }

  function openProductForm(editId) {
    const p = editId ? window.GCA.data.getProductById(editId) : null;
    const title = p ? 'Edit Product' : 'Add Product';

    const html = `
      <form id="prod-form" autocomplete="off">
        <div class="form-group">
          <label class="form-label">Product Name <span class="required">*</span></label>
          <input id="pf-name" class="form-control" type="text" value="${escHtml(p ? p.name : '')}" placeholder="e.g. Heritage G Fungicide">
          <div class="form-error hidden" id="pf-name-err">Name is required.</div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Type <span class="required">*</span></label>
            <select id="pf-type" class="form-control">
              ${TYPES.map(t => `<option value="${t}" ${p && p.type === t ? 'selected' : ''}>${TYPE_LABELS[t]}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Active Ingredient</label>
            <input id="pf-ai" class="form-control" type="text" value="${escHtml(p ? p.activeIngredient || '' : '')}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Application Rate <span class="required">*</span></label>
            <input id="pf-rate" class="form-control" type="number" step="any" min="0" value="${p ? p.applicationRate || '' : ''}">
            <div class="form-error hidden" id="pf-rate-err">Valid rate required.</div>
          </div>
          <div class="form-group">
            <label class="form-label">Rate Unit</label>
            <select id="pf-rateunit" class="form-control">
              ${RATE_UNITS.map(u => `<option value="${u}" ${p && p.rateUnit === u ? 'selected' : ''}>${u}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Container Size</label>
            <input id="pf-container" class="form-control" type="text" list="container-size-list" value="${escHtml(p ? p.containerSize || '' : '')}" placeholder="e.g. 2.5 Gal">
            <datalist id="container-size-list">
              <option value="1 Qt">
              <option value="1 Gal">
              <option value="2.5 Gal">
              <option value="2 x 2.5 Gal">
              <option value="5 Gal">
              <option value="30 Lb Bag">
              <option value="40 Lb Bag">
              <option value="50 Lb Bag">
              <option value="1 Lb">
              <option value="10 Lb Bag">
            </datalist>
          </div>
          <div class="form-group">
            <label class="form-label">Cost per Container ($)</label>
            <input id="pf-container-cost" class="form-control" type="number" step="0.01" min="0"
              value="${p && p.containerCost != null ? p.containerCost : ''}"
              placeholder="e.g. 45.00">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Amount per Container</label>
            <input id="pf-container-amount" class="form-control" type="number" step="any" min="0"
              value="${p && p.containerAmount != null ? p.containerAmount : ''}"
              placeholder="e.g. 320">
            <div class="form-hint">Quantity in the same units as your application rate (e.g. fl.oz, lbs)</div>
          </div>
          <div class="form-group">
            <label class="form-label">Manufacturer</label>
            <input id="pf-mfr" class="form-control" type="text" value="${escHtml(p ? p.manufacturer || '' : '')}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">EPA Reg. Number</label>
            <input id="pf-epa" class="form-control" type="text" value="${escHtml(p ? p.epaRegNumber || '' : '')}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Notes</label>
          <textarea id="pf-notes" class="form-control">${escHtml(p ? p.notes || '' : '')}</textarea>
        </div>
        <div style="display:flex;gap:8px;margin-top:8px;">
          <button type="submit" class="btn btn-primary">${p ? 'Save Changes' : 'Add Product'}</button>
          <button type="button" id="pf-cancel" class="btn btn-secondary">Cancel</button>
        </div>
      </form>
    `;

    window.GCA.slidePanel.open(title, html);

    document.getElementById('pf-cancel').addEventListener('click', () => window.GCA.slidePanel.close());
    document.getElementById('prod-form').addEventListener('submit', function (e) {
      e.preventDefault();
      submitProductForm(editId);
    });
  }

  function submitProductForm(editId) {
    const name = document.getElementById('pf-name').value.trim();
    const rate = parseFloat(document.getElementById('pf-rate').value);
    let valid = true;

    document.getElementById('pf-name-err').classList.toggle('hidden', !!name);
    document.getElementById('pf-rate-err').classList.toggle('hidden', !isNaN(rate) && rate >= 0);

    if (!name || isNaN(rate) || rate < 0) return;

    const product = {
      name,
      type:             document.getElementById('pf-type').value,
      activeIngredient: document.getElementById('pf-ai').value.trim(),
      applicationRate:  rate,
      rateUnit:         document.getElementById('pf-rateunit').value,
      containerCost:    parseFloat(document.getElementById('pf-container-cost').value) || null,
      containerAmount:  parseFloat(document.getElementById('pf-container-amount').value) || null,
      manufacturer:     document.getElementById('pf-mfr').value.trim(),
      epaRegNumber:     document.getElementById('pf-epa').value.trim(),
      containerSize:    document.getElementById('pf-container').value.trim(),
      notes:            document.getElementById('pf-notes').value.trim(),
    };

    if (editId) product.id = editId;
    window.GCA.data.saveProduct(product);
    window.GCA.slidePanel.close();
    renderCards();
    window.GCA.toast(editId ? 'Product updated.' : 'Product added.');
  }

  function confirmDeleteProduct(id) {
    const p = window.GCA.data.getProductById(id);
    if (!p) return;
    const count = window.GCA.data.getApplicationsByProduct(id).length;

    if (count === 0) {
      window.GCA.modal.confirm(
        'Delete Product',
        `<p>Delete <strong>${escHtml(p.name)}</strong>?</p>`,
        () => { window.GCA.data.deleteProduct(id, false); renderCards(); window.GCA.toast('Product deleted.'); },
        'Delete'
      );
    } else {
      window.GCA.modal.show(
        'Delete Product',
        `<p><strong>${escHtml(p.name)}</strong> is referenced in <strong>${count}</strong> application(s).</p>
         <p class="mt-8">Choose how to handle this:</p>`,
        [
          { label: 'Cancel', cls: 'btn-secondary' },
          { label: 'Delete Product Only', cls: 'btn-warning', onClick: () => { window.GCA.data.deleteProduct(id, false); renderCards(); window.GCA.toast('Product deleted.'); } },
          { label: 'Delete Product + Applications', cls: 'btn-danger', onClick: () => { window.GCA.data.deleteProduct(id, true); renderCards(); window.GCA.toast('Product and applications deleted.'); } },
        ]
      );
    }
  }

  // ── Import ──

  const IMPORT_COL_MAP = {
    'name': 'name', 'product name': 'name', 'product': 'name',
    'type': 'type',
    'active ingredient': 'activeIngredient', 'ai': 'activeIngredient', 'active': 'activeIngredient',
    'application rate': 'applicationRate', 'rate': 'applicationRate', 'app rate': 'applicationRate',
    'rate unit': 'rateUnit', 'unit': 'rateUnit', 'rate units': 'rateUnit',
    'container size': 'containerSize', 'container': 'containerSize', 'package size': 'containerSize', 'package': 'containerSize',
    'amount per container': 'containerAmount', 'container amount': 'containerAmount', 'container qty': 'containerAmount', 'qty per container': 'containerAmount', 'units per container': 'containerAmount',
    'cost per container': 'containerCost', 'container cost': 'containerCost', 'cost': 'containerCost', 'price': 'containerCost', 'container price': 'containerCost',
    'manufacturer': 'manufacturer', 'mfr': 'manufacturer', 'brand': 'manufacturer',
    'epa reg number': 'epaRegNumber', 'epa': 'epaRegNumber', 'epa reg': 'epaRegNumber', 'epa number': 'epaRegNumber',
    'notes': 'notes', 'note': 'notes', 'comments': 'notes',
  };

  const VALID_TYPES = ['fertilizer', 'herbicide', 'fungicide', 'insecticide', 'pgr', 'soil-amendment', 'other'];

  function normalizeType(raw) {
    if (!raw) return 'other';
    const s = String(raw).toLowerCase().trim().replace(/\s+/g, '-');
    if (VALID_TYPES.includes(s)) return s;
    if (s.includes('fert')) return 'fertilizer';
    if (s.includes('herb')) return 'herbicide';
    if (s.includes('fung')) return 'fungicide';
    if (s.includes('insect')) return 'insecticide';
    if (s.includes('pgr') || s.includes('growth')) return 'pgr';
    if (s.includes('soil') || s.includes('amend')) return 'soil-amendment';
    return 'other';
  }

  function normalizeRow(rawRow) {
    const mapped = {};
    Object.entries(rawRow).forEach(([key, val]) => {
      const field = IMPORT_COL_MAP[String(key).toLowerCase().trim()];
      if (field) mapped[field] = val;
    });
    return {
      name:             String(mapped.name || '').trim(),
      type:             normalizeType(mapped.type),
      activeIngredient: String(mapped.activeIngredient || '').trim(),
      applicationRate:  parseFloat(mapped.applicationRate) || null,
      rateUnit:         String(mapped.rateUnit || '').trim() || 'oz/1000sqft',
      containerSize:    String(mapped.containerSize || '').trim(),
      containerAmount:  parseFloat(mapped.containerAmount) || null,
      containerCost:    parseFloat(mapped.containerCost) || null,
      manufacturer:     String(mapped.manufacturer || '').trim(),
      epaRegNumber:     String(mapped.epaRegNumber || '').trim(),
      notes:            String(mapped.notes || '').trim(),
    };
  }

  function parseCSVtoRows(text) {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim());
    if (lines.length < 2) return [];
    const parseRow = line => {
      const cells = [];
      let cur = '', inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { inQ = !inQ; }
        else if (ch === ',' && !inQ) { cells.push(cur); cur = ''; }
        else { cur += ch; }
      }
      cells.push(cur);
      return cells.map(c => c.trim());
    };
    const headers = parseRow(lines[0]);
    return lines.slice(1).map(line => {
      const vals = parseRow(line);
      const obj = {};
      headers.forEach((h, i) => { obj[h] = vals[i] || ''; });
      return obj;
    });
  }

  let pendingImportRows = [];

  function openImportPanel() {
    const templateCols = 'Name,Type,Active Ingredient,Application Rate,Rate Unit,Container Size,Amount per Container,Cost per Container,Manufacturer,EPA Reg Number,Notes';
    const templateRow  = 'Heritage G Fungicide,fungicide,Azoxystrobin,0.4,oz/1000sqft,1 Lb,16,142.00,Syngenta,100-1098,"Preventative fungicide"';
    const templateUri  = 'data:text/csv;charset=utf-8,' + encodeURIComponent(templateCols + '\n' + templateRow);

    const html = `
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div style="background:#EFF6FB;border:1px solid var(--color-border);border-radius:6px;padding:12px;font-size:13px;">
          <strong>Supported formats:</strong> Excel (.xlsx, .xls) and CSV (.csv)<br>
          <strong>Required column:</strong> Name &nbsp;|&nbsp;
          <strong>Optional:</strong> Type, Active Ingredient, Application Rate, Rate Unit, Container Size, Amount per Container, Cost per Container, Manufacturer, EPA Reg Number, Notes<br><br>
          <a href="${templateUri}" download="product_import_template.csv" style="color:var(--color-primary);font-weight:600;">&#8681; Download CSV Template</a>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label">Select File</label>
          <input type="file" id="import-file-input" accept=".xlsx,.xls,.csv" class="form-control" style="padding:6px;">
        </div>
        <div id="import-preview-area"></div>
      </div>
    `;
    window.GCA.slidePanel.open('Import Products', html);
    document.getElementById('import-file-input').addEventListener('change', handleImportFile);
  }

  function handleImportFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const preview = document.getElementById('import-preview-area');
    preview.innerHTML = '<div class="text-muted" style="font-size:13px;">Reading file…</div>';

    const isCSV = file.name.toLowerCase().endsWith('.csv');

    if (isCSV) {
      const reader = new FileReader();
      reader.onload = ev => {
        const rows = parseCSVtoRows(ev.target.result).map(normalizeRow).filter(r => r.name);
        pendingImportRows = rows;
        showImportPreview(rows);
      };
      reader.readAsText(file);
    } else {
      if (!window.XLSX) {
        preview.innerHTML = '<div style="color:var(--color-danger);font-size:13px;">Excel parsing requires an internet connection to load the XLSX library. Save your file as CSV and try again.</div>';
        return;
      }
      const reader = new FileReader();
      reader.onload = ev => {
        try {
          const wb   = window.XLSX.read(ev.target.result, { type: 'array' });
          const ws   = wb.Sheets[wb.SheetNames[0]];
          const raw  = window.XLSX.utils.sheet_to_json(ws, { defval: '' });
          const rows = raw.map(normalizeRow).filter(r => r.name);
          pendingImportRows = rows;
          showImportPreview(rows);
        } catch (err) {
          document.getElementById('import-preview-area').innerHTML =
            `<div style="color:var(--color-danger);font-size:13px;">Could not read file: ${escHtml(err.message)}</div>`;
        }
      };
      reader.readAsArrayBuffer(file);
    }
  }

  function showImportPreview(rows) {
    const preview = document.getElementById('import-preview-area');
    if (!preview) return;
    if (rows.length === 0) {
      preview.innerHTML = '<div style="color:var(--color-danger);font-size:13px;">No valid rows found. Make sure your file has a "Name" column.</div>';
      return;
    }
    preview.innerHTML = `
      <div style="font-size:13px;font-weight:700;margin-bottom:8px;">${rows.length} product${rows.length !== 1 ? 's' : ''} ready to import:</div>
      <div style="overflow-x:auto;max-height:320px;overflow-y:auto;border:1px solid var(--color-border);border-radius:6px;">
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#EFF6FB;position:sticky;top:0;">
              <th style="padding:6px 8px;text-align:left;font-weight:700;white-space:nowrap;">Name</th>
              <th style="padding:6px 8px;text-align:left;font-weight:700;">Type</th>
              <th style="padding:6px 8px;text-align:left;font-weight:700;white-space:nowrap;">Rate</th>
              <th style="padding:6px 8px;text-align:left;font-weight:700;">Container</th>
              <th style="padding:6px 8px;text-align:right;font-weight:700;">Cost/Container</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, i) => `
              <tr style="border-top:1px solid var(--color-border);background:${i%2===0?'#fff':'#F9FBFD'};">
                <td style="padding:5px 8px;font-weight:600;">${escHtml(r.name)}</td>
                <td style="padding:5px 8px;"><span class="badge badge-${r.type}">${TYPE_LABELS[r.type]||r.type}</span></td>
                <td style="padding:5px 8px;white-space:nowrap;">${r.applicationRate != null ? r.applicationRate + ' ' + escHtml(r.rateUnit) : '—'}</td>
                <td style="padding:5px 8px;white-space:nowrap;">${escHtml(r.containerSize || '—')}</td>
                <td style="padding:5px 8px;text-align:right;">${r.containerCost != null ? '$' + r.containerCost.toFixed(2) : '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button id="confirm-import-btn" class="btn btn-primary">&#8679; Import ${rows.length} Product${rows.length !== 1 ? 's' : ''}</button>
        <button id="cancel-import-btn" class="btn btn-secondary">Cancel</button>
      </div>
    `;
    document.getElementById('confirm-import-btn').addEventListener('click', confirmImport);
    document.getElementById('cancel-import-btn').addEventListener('click', () => window.GCA.slidePanel.close());
  }

  function confirmImport() {
    let added = 0;
    pendingImportRows.forEach(row => {
      window.GCA.data.saveProduct(row);
      added++;
    });
    pendingImportRows = [];
    window.GCA.slidePanel.close();
    renderCards();
    window.GCA.toast(`${added} product${added !== 1 ? 's' : ''} imported successfully.`);
  }

  function fmtDate(iso) {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function escHtml(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return { render };
})();
