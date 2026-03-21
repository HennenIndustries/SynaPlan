/* ============================================================
   GCA Planner — Settings View
   ============================================================ */

window.GCA = window.GCA || {};
window.GCA.views = window.GCA.views || {};

window.GCA.views.settings = (function () {

  const ZONE_COLORS = [
    '#2d6a4f', '#52b788', '#f4a261', '#e76f51',
    '#457b9d', '#8338ec', '#fb8500', '#e63946',
  ];

  function render(container) {
    const settings = window.GCA.data.getSettings();
    container.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-title">Settings</div>
          <div class="view-subtitle">Manage course info and application zones</div>
        </div>
      </div>

      <!-- Course Info -->
      <div class="card" style="max-width:520px; margin-bottom:24px;">
        <div class="card-header"><div class="card-title">Course Information</div></div>
        <div class="form-group">
          <label class="form-label">Golf Course Name <span class="required">*</span></label>
          <input id="course-name-input" class="form-control" type="text" value="${escHtml(settings.courseName || '')}" placeholder="e.g. Pebble Ridge Golf Club">
        </div>
        <div class="form-group">
          <label class="form-label">Superintendent Name</label>
          <input id="super-name-input" class="form-control" type="text" value="${escHtml(settings.superintendentName || '')}" placeholder="e.g. John Smith">
        </div>
        <button id="save-settings-btn" class="btn btn-primary">&#10003; Save Settings</button>
      </div>

      <!-- Sprayers -->
      <div class="card" style="margin-bottom:24px;">
        <div class="card-header">
          <div class="card-title">Sprayers</div>
          <button id="add-sprayer-btn" class="btn btn-primary btn-sm">+ Add Sprayer</button>
        </div>
        <div class="table-wrap">
          <table class="table" id="sprayers-table">
            <thead>
              <tr>
                <th>Sprayer Name</th>
                <th>Tank Size</th>
                <th>Spray Rate</th>
                <th>Notes</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="sprayers-tbody"></tbody>
          </table>
        </div>
        <div id="inline-sprayer-form"></div>
      </div>

      <!-- Zones -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">Application Zones</div>
          <button id="add-zone-btn" class="btn btn-primary btn-sm">+ Add Zone</button>
        </div>
        <div class="table-wrap">
          <table class="table" id="zones-table">
            <thead>
              <tr>
                <th>Color</th>
                <th>Zone Name</th>
                <th>Short Code</th>
                <th>Area (acres)</th>
                <th>Notes</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="zones-tbody"></tbody>
          </table>
        </div>
        <div id="inline-zone-form"></div>
      </div>
    `;

    renderSprayers();
    renderZones();
    attachSettingsListeners();
  }

  function renderZones() {
    const zones = window.GCA.data.getZones();
    const tbody = document.getElementById('zones-tbody');
    if (!tbody) return;

    if (zones.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#aaa;padding:24px;">No zones yet. Click "Add Zone" to get started.</td></tr>`;
      return;
    }

    tbody.innerHTML = zones.map(z => `
      <tr data-zone-id="${z.id}">
        <td>
          <div class="zone-color-cell">
            <div class="zone-color-block" style="background:${z.color || '#ccc'};"></div>
          </div>
        </td>
        <td><strong>${escHtml(z.name)}</strong></td>
        <td><code>${escHtml(z.shortCode || '')}</code></td>
        <td>${z.areaAcres ? z.areaAcres + ' ac' : '-'}</td>
        <td class="text-muted">${escHtml(z.notes || '')}</td>
        <td>
          <div class="table-actions">
            <button class="btn btn-ghost btn-xs edit-zone-btn" data-id="${z.id}" title="Edit">&#9998;</button>
            <button class="btn btn-ghost btn-xs delete-zone-btn" data-id="${z.id}" title="Delete" style="color:var(--color-danger)">&#128465;</button>
          </div>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.edit-zone-btn').forEach(btn => {
      btn.addEventListener('click', () => showZoneForm(btn.dataset.id));
    });

    tbody.querySelectorAll('.delete-zone-btn').forEach(btn => {
      btn.addEventListener('click', () => confirmDeleteZone(btn.dataset.id));
    });
  }

  function showZoneForm(editId) {
    const zone = editId ? window.GCA.data.getZoneById(editId) : null;
    const formEl = document.getElementById('inline-zone-form');
    if (!formEl) return;

    const selectedColor = zone ? zone.color : ZONE_COLORS[0];

    formEl.innerHTML = `
      <div class="inline-add-form mt-12">
        <strong style="font-size:14px;">${zone ? 'Edit Zone' : 'New Zone'}</strong>
        <div class="form-row mt-12">
          <div class="form-group">
            <label class="form-label">Zone Name <span class="required">*</span></label>
            <input id="zf-name" class="form-control" type="text" value="${escHtml(zone ? zone.name : '')}" placeholder="e.g. Championship Greens">
          </div>
          <div class="form-group">
            <label class="form-label">Short Code (max 4)</label>
            <input id="zf-code" class="form-control" type="text" maxlength="4" value="${escHtml(zone ? zone.shortCode : '')}" placeholder="GRN">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Area (acres)</label>
            <input id="zf-acres" class="form-control" type="number" step="0.1" min="0" value="${zone ? zone.areaAcres || '' : ''}">
          </div>
          <div class="form-group">
            <label class="form-label">Color</label>
            <div class="color-swatches" id="zf-colors">
              ${ZONE_COLORS.map(c => `
                <span class="color-swatch ${c === selectedColor ? 'selected' : ''}"
                      style="background:${c}" data-color="${c}" title="${c}"></span>
              `).join('')}
            </div>
            <input type="hidden" id="zf-color" value="${selectedColor}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Notes</label>
          <input id="zf-notes" class="form-control" type="text" value="${escHtml(zone ? zone.notes || '' : '')}" placeholder="Optional description">
        </div>
        <div style="display:flex;gap:8px;margin-top:4px;">
          <button id="zf-save-btn" class="btn btn-primary btn-sm">${zone ? 'Save Changes' : 'Add Zone'}</button>
          <button id="zf-cancel-btn" class="btn btn-secondary btn-sm">Cancel</button>
        </div>
      </div>
    `;

    // Auto-generate short code from name
    document.getElementById('zf-name').addEventListener('input', function () {
      const codeEl = document.getElementById('zf-code');
      if (!codeEl.dataset.manuallyEdited) {
        codeEl.value = this.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4);
      }
    });

    document.getElementById('zf-code').addEventListener('input', function () {
      this.dataset.manuallyEdited = '1';
      this.value = this.value.toUpperCase();
    });

    // Color swatch clicks
    formEl.querySelectorAll('.color-swatch').forEach(swatch => {
      swatch.addEventListener('click', function () {
        formEl.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
        this.classList.add('selected');
        document.getElementById('zf-color').value = this.dataset.color;
      });
    });

    document.getElementById('zf-save-btn').addEventListener('click', () => saveZone(editId));
    document.getElementById('zf-cancel-btn').addEventListener('click', () => {
      formEl.innerHTML = '';
    });

    formEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function saveZone(editId) {
    const name  = document.getElementById('zf-name').value.trim();
    const code  = document.getElementById('zf-code').value.trim();
    const acres = parseFloat(document.getElementById('zf-acres').value) || null;
    const color = document.getElementById('zf-color').value;
    const notes = document.getElementById('zf-notes').value.trim();

    if (!name) { window.GCA.toast('Zone name is required.', 'error'); return; }

    const zone = { name, shortCode: code || name.slice(0, 4).toUpperCase(), areaAcres: acres, color, notes };
    if (editId) zone.id = editId;

    window.GCA.data.saveZone(zone);
    document.getElementById('inline-zone-form').innerHTML = '';
    renderZones();
    window.GCA.toast(editId ? 'Zone updated.' : 'Zone added.');
  }

  function confirmDeleteZone(id) {
    const zone = window.GCA.data.getZoneById(id);
    if (!zone) return;
    const count = window.GCA.data.getApplicationsByZone(id).length;

    if (count === 0) {
      window.GCA.modal.confirm(
        'Delete Zone',
        `<p>Are you sure you want to delete <strong>${escHtml(zone.name)}</strong>?</p>`,
        () => { window.GCA.data.deleteZone(id, false); renderZones(); window.GCA.toast('Zone deleted.'); },
        'Delete Zone'
      );
    } else {
      window.GCA.modal.show(
        'Delete Zone',
        `<p>The zone <strong>${escHtml(zone.name)}</strong> has <strong>${count}</strong> application(s) referencing it.</p>
         <p class="mt-8">What would you like to do?</p>`,
        [
          { label: 'Cancel', cls: 'btn-secondary' },
          { label: 'Delete Zone Only', cls: 'btn-warning', onClick: () => { window.GCA.data.deleteZone(id, false); renderZones(); window.GCA.toast('Zone deleted.'); } },
          { label: 'Delete Zone + Applications', cls: 'btn-danger', onClick: () => { window.GCA.data.deleteZone(id, true); renderZones(); window.GCA.toast('Zone and applications deleted.'); } },
        ]
      );
    }
  }

  // ── Sprayers ──

  function renderSprayers() {
    const sprayers = window.GCA.data.getSprayers();
    const tbody    = document.getElementById('sprayers-tbody');
    if (!tbody) return;

    if (sprayers.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#aaa;padding:24px;">No sprayers yet. Click "Add Sprayer" to get started.</td></tr>`;
      return;
    }

    tbody.innerHTML = sprayers.map(s => `
      <tr data-sprayer-id="${s.id}">
        <td><strong>${escHtml(s.name)}</strong></td>
        <td>${s.tankSize ? s.tankSize + ' gal' : '—'}</td>
        <td>${s.sprayRate ? s.sprayRate + ' ' + escHtml(s.sprayRateUnit || 'gal/acre') : '—'}</td>
        <td class="text-muted">${escHtml(s.notes || '')}</td>
        <td>
          <div class="table-actions">
            <button class="btn btn-ghost btn-xs edit-sprayer-btn" data-id="${s.id}" title="Edit">&#9998;</button>
            <button class="btn btn-ghost btn-xs delete-sprayer-btn" data-id="${s.id}" title="Delete" style="color:var(--color-danger);">&#128465;</button>
          </div>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.edit-sprayer-btn').forEach(btn =>
      btn.addEventListener('click', () => showSprayerForm(btn.dataset.id)));
    tbody.querySelectorAll('.delete-sprayer-btn').forEach(btn =>
      btn.addEventListener('click', () => {
        window.GCA.modal.confirm('Delete Sprayer', '<p>Delete this sprayer?</p>', () => {
          window.GCA.data.deleteSprayer(btn.dataset.id);
          renderSprayers();
          window.GCA.toast('Sprayer deleted.');
        }, 'Delete');
      }));
  }

  function showSprayerForm(editId) {
    const s      = editId ? window.GCA.data.getSprayerById(editId) : null;
    const formEl = document.getElementById('inline-sprayer-form');
    if (!formEl) return;

    formEl.innerHTML = `
      <div class="inline-add-form mt-12">
        <strong style="font-size:14px;">${s ? 'Edit Sprayer' : 'New Sprayer'}</strong>
        <div class="form-row mt-12">
          <div class="form-group">
            <label class="form-label">Sprayer Name <span class="required">*</span></label>
            <input id="sf-name" class="form-control" type="text" value="${escHtml(s ? s.name : '')}" placeholder="e.g. Boom Sprayer #1">
          </div>
          <div class="form-group">
            <label class="form-label">Tank Size (gallons) <span class="required">*</span></label>
            <input id="sf-tank" class="form-control" type="number" step="1" min="0" value="${s ? s.tankSize || '' : ''}" placeholder="e.g. 300">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Spray Rate <span class="required">*</span></label>
            <input id="sf-rate" class="form-control" type="number" step="any" min="0" value="${s ? s.sprayRate || '' : ''}" placeholder="e.g. 2">
          </div>
          <div class="form-group">
            <label class="form-label">Spray Rate Unit</label>
            <select id="sf-rateunit" class="form-control">
              <option value="gal/acre"      ${s && s.sprayRateUnit === 'gal/acre'      ? 'selected' : ''}>gal/acre</option>
              <option value="gal/1000sqft"  ${s && s.sprayRateUnit === 'gal/1000sqft'  ? 'selected' : ''}>gal/1000sqft</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Notes</label>
          <input id="sf-notes" class="form-control" type="text" value="${escHtml(s ? s.notes || '' : '')}" placeholder="Optional">
        </div>
        <div style="display:flex;gap:8px;margin-top:4px;">
          <button id="sf-save-btn" class="btn btn-primary btn-sm">${s ? 'Save Changes' : 'Add Sprayer'}</button>
          <button id="sf-cancel-btn" class="btn btn-secondary btn-sm">Cancel</button>
        </div>
      </div>
    `;

    document.getElementById('sf-save-btn').addEventListener('click', () => saveSprayerForm(editId));
    document.getElementById('sf-cancel-btn').addEventListener('click', () => { formEl.innerHTML = ''; });
    formEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function saveSprayerForm(editId) {
    const name     = document.getElementById('sf-name').value.trim();
    const tankSize = parseFloat(document.getElementById('sf-tank').value) || null;
    const sprayRate = parseFloat(document.getElementById('sf-rate').value) || null;

    if (!name || !tankSize || !sprayRate) {
      window.GCA.toast('Name, tank size, and spray rate are required.', 'error');
      return;
    }

    const sprayer = {
      name, tankSize, sprayRate,
      sprayRateUnit: document.getElementById('sf-rateunit').value,
      notes: document.getElementById('sf-notes').value.trim(),
    };
    if (editId) sprayer.id = editId;

    window.GCA.data.saveSprayer(sprayer);
    document.getElementById('inline-sprayer-form').innerHTML = '';
    renderSprayers();
    window.GCA.toast(editId ? 'Sprayer updated.' : 'Sprayer added.');
  }

  function attachSettingsListeners() {
    document.getElementById('save-settings-btn').addEventListener('click', () => {
      const courseName         = document.getElementById('course-name-input').value.trim();
      const superintendentName = document.getElementById('super-name-input').value.trim();
      if (!courseName) { window.GCA.toast('Course name is required.', 'error'); return; }
      window.GCA.data.saveSettings({ courseName, superintendentName });
      window.GCA.toast('Settings saved.');
    });

    document.getElementById('add-sprayer-btn').addEventListener('click', () => showSprayerForm(null));
    document.getElementById('add-zone-btn').addEventListener('click', () => showZoneForm(null));
  }

  function escHtml(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return { render };
})();
