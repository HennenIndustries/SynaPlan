/* ============================================================
   SynaPlan — Data Layer (Supabase)
   ============================================================ */

window.GCA = window.GCA || {};

window.GCA.data = (function () {

  const SUPABASE_URL = 'https://xuepadwfttnwfxgctsxc.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh1ZXBhZHdmdHRud2Z4Z2N0c3hjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwNTI4ODksImV4cCI6MjA4OTYyODg4OX0.MZVUmtJlZgJ4ZF0WHmo7Fiprytret7rDrQY4Av6954I';

  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  // ── In-memory cache ──
  let _courses      = [];
  let _activeCourseId = null;
  let _zones        = [];
  let _products     = [];
  let _applications = [];
  let _sprayers     = [];
  let _settings     = {};

  // ── Utilities ──
  function generateId(prefix) {
    return prefix + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  }

  // ── Field mapping: camelCase JS ↔ snake_case DB ──
  function zoneToDb(z) {
    return { id: z.id, course_id: _activeCourseId, name: z.name, area_acres: z.areaAcres || null, notes: z.notes || '', color: z.color || '#29B5E8', short_code: z.shortCode || '' };
  }
  function zoneFromDb(r) {
    return { id: r.id, name: r.name, areaAcres: r.area_acres, notes: r.notes || '', color: r.color || '#29B5E8', shortCode: r.short_code || '' };
  }

  function productToDb(p) {
    return {
      id: p.id, course_id: _activeCourseId, name: p.name, type: p.type || '',
      manufacturer: p.manufacturer || '', active_ingredient: p.activeIngredient || '',
      application_rate: p.applicationRate || null, rate_unit: p.rateUnit || '',
      rei: p.rei || null, rei_unit: p.reiUnit || '',
      container_size: p.containerSize || '', container_cost: p.containerCost || null,
      container_amount: p.containerAmount || null, notes: p.notes || ''
    };
  }
  function productFromDb(r) {
    return {
      id: r.id, name: r.name, type: r.type || '', manufacturer: r.manufacturer || '',
      activeIngredient: r.active_ingredient || '', applicationRate: r.application_rate,
      rateUnit: r.rate_unit || '', rei: r.rei, reiUnit: r.rei_unit || '',
      containerSize: r.container_size || '', containerCost: r.container_cost,
      containerAmount: r.container_amount, notes: r.notes || ''
    };
  }

  function appToDb(a) {
    return {
      id: a.id, course_id: _activeCourseId, zone_id: a.zoneId || null,
      name: a.name || '', scheduled_date: a.scheduledDate || '',
      status: a.status || 'planned', applicator_name: a.applicatorName || '',
      notes: a.notes || '', products: a.products || [], completed_date: a.completedDate || null
    };
  }
  function appFromDb(r) {
    return {
      id: r.id, zoneId: r.zone_id, name: r.name || '',
      scheduledDate: r.scheduled_date, status: r.status,
      applicatorName: r.applicator_name || '', notes: r.notes || '',
      products: r.products || [], completedDate: r.completed_date
    };
  }

  function sprayerToDb(s) {
    return {
      id: s.id, course_id: _activeCourseId, name: s.name,
      tank_size: s.tankSize || null, spray_rate: s.sprayRate || null,
      spray_rate_unit: s.sprayRateUnit || '', notes: s.notes || ''
    };
  }
  function sprayerFromDb(r) {
    return {
      id: r.id, name: r.name, tankSize: r.tank_size,
      sprayRate: r.spray_rate, sprayRateUnit: r.spray_rate_unit || '', notes: r.notes || ''
    };
  }

  // ── Supabase helpers ──
  async function sbUpsert(table, obj) {
    const { error } = await sb.from(table).upsert(obj);
    if (error) console.error('[SynaPlan] upsert error in ' + table + ':', error.message);
  }

  async function sbDelete(table, id) {
    const { error } = await sb.from(table).delete().eq('id', id);
    if (error) console.error('[SynaPlan] delete error in ' + table + ':', error.message);
  }

  // ── Init ──
  async function init() {
    const { data: coursesData, error } = await sb.from('courses').select('*');
    if (error) throw new Error(error.message);

    _courses = (coursesData || []).map(r => ({ id: r.id, name: r.name, seeded: r.seeded }));

    if (_courses.length === 0) {
      // First ever run — create a default course
      const newCourse = { id: generateId('course'), name: 'My Golf Course', seeded: true };
      await sb.from('courses').insert({ id: newCourse.id, name: newCourse.name, seeded: true });
      await sb.from('settings').insert({ course_id: newCourse.id, data: { courseName: 'My Golf Course', superintendentName: '' } });
      _courses = [newCourse];
      _activeCourseId = newCourse.id;
    } else {
      const saved = localStorage.getItem('gca_active_course');
      const found = _courses.find(c => c.id === saved);
      _activeCourseId = found ? found.id : _courses[0].id;
    }

    localStorage.setItem('gca_active_course', _activeCourseId);
    await loadCourseData(_activeCourseId);
  }

  async function loadCourseData(courseId) {
    const [zonesRes, productsRes, appsRes, sprayersRes, settingsRes] = await Promise.all([
      sb.from('zones').select('*').eq('course_id', courseId),
      sb.from('products').select('*').eq('course_id', courseId),
      sb.from('applications').select('*').eq('course_id', courseId),
      sb.from('sprayers').select('*').eq('course_id', courseId),
      sb.from('settings').select('data').eq('course_id', courseId).maybeSingle(),
    ]);

    _zones        = (zonesRes.data        || []).map(zoneFromDb);
    _products     = (productsRes.data     || []).map(productFromDb);
    _applications = (appsRes.data         || []).map(appFromDb);
    _sprayers     = (sprayersRes.data     || []).map(sprayerFromDb);
    _settings     = (settingsRes.data && settingsRes.data.data)
      ? settingsRes.data.data
      : { courseName: 'My Golf Course', superintendentName: '' };
  }

  // ── Courses ──
  function getCourses() { return _courses.slice(); }
  function getActiveCourseId() { return _activeCourseId; }

  async function setActiveCourseId(id) {
    _activeCourseId = id;
    localStorage.setItem('gca_active_course', id);
    await loadCourseData(id);
  }

  function saveCourse(course) {
    if (!course.id) course.id = generateId('course');
    const idx = _courses.findIndex(c => c.id === course.id);
    if (idx >= 0) _courses[idx] = { ..._courses[idx], ...course };
    else _courses.push(course);
    sbUpsert('courses', { id: course.id, name: course.name, seeded: course.seeded || false });
    return course;
  }

  async function deleteCourse(id) {
    _courses = _courses.filter(c => c.id !== id);
    const { error } = await sb.from('courses').delete().eq('id', id);
    if (error) console.error('[SynaPlan] Delete course error:', error.message);
  }

  function markSeeded() {
    const course = _courses.find(c => c.id === _activeCourseId);
    if (course) {
      course.seeded = true;
      sbUpsert('courses', { id: course.id, name: course.name, seeded: true });
    }
  }

  // ── Settings ──
  function getSettings() {
    return Object.assign({ courseName: 'My Golf Course', superintendentName: '' }, _settings);
  }

  function saveSettings(obj) {
    _settings = { ..._settings, ...obj };
    const idx = _courses.findIndex(c => c.id === _activeCourseId);
    if (idx >= 0 && obj.courseName) {
      _courses[idx].name = obj.courseName;
      sbUpsert('courses', { id: _activeCourseId, name: obj.courseName, seeded: _courses[idx].seeded || false });
    }
    sbUpsert('settings', { course_id: _activeCourseId, data: _settings });
    window.GCA.events.emit('course-name-changed', obj);
  }

  // ── Zones ──
  function getZones() { return _zones.slice(); }
  function getZoneById(id) { return _zones.find(z => z.id === id) || null; }

  function saveZone(zone) {
    if (!zone.id) zone.id = generateId('zone');
    const idx = _zones.findIndex(z => z.id === zone.id);
    if (idx >= 0) _zones[idx] = { ..._zones[idx], ...zone };
    else _zones.push(zone);
    sbUpsert('zones', zoneToDb(zone));
    return zone;
  }

  function deleteZone(id, cascade) {
    if (cascade) {
      _applications = _applications.filter(a => a.zoneId !== id);
      sb.from('applications').delete().eq('zone_id', id).eq('course_id', _activeCourseId);
    }
    _zones = _zones.filter(z => z.id !== id);
    sbDelete('zones', id);
  }

  // ── Products ──
  function getProducts() { return _products.slice(); }
  function getProductById(id) { return _products.find(p => p.id === id) || null; }

  function saveProduct(product) {
    if (!product.id) product.id = generateId('prod');
    const idx = _products.findIndex(p => p.id === product.id);
    if (idx >= 0) _products[idx] = { ..._products[idx], ...product };
    else _products.push(product);
    sbUpsert('products', productToDb(product));
    return product;
  }

  function deleteProduct(id, cascade) {
    if (cascade) {
      _applications = _applications.filter(a =>
        !Array.isArray(a.products) || !a.products.some(p => p.productId === id)
      );
    }
    _products = _products.filter(p => p.id !== id);
    sbDelete('products', id);
  }

  // ── Sprayers ──
  function getSprayers() { return _sprayers.slice(); }
  function getSprayerById(id) { return _sprayers.find(s => s.id === id) || null; }

  function saveSprayer(sprayer) {
    if (!sprayer.id) sprayer.id = generateId('sprayer');
    const idx = _sprayers.findIndex(s => s.id === sprayer.id);
    if (idx >= 0) _sprayers[idx] = { ..._sprayers[idx], ...sprayer };
    else _sprayers.push(sprayer);
    sbUpsert('sprayers', sprayerToDb(sprayer));
    return sprayer;
  }

  function deleteSprayer(id) {
    _sprayers = _sprayers.filter(s => s.id !== id);
    sbDelete('sprayers', id);
  }

  // ── Applications ──
  function migrateApplication(app) {
    if (app.products) return app;
    return {
      ...app,
      products: [{
        productId: app.productId || null, plannedRate: app.plannedRate || null,
        plannedRateUnit: app.plannedRateUnit || null, actualRate: app.actualRate || null,
        actualRateUnit: app.actualRateUnit || null,
      }],
    };
  }

  function getApplications() { return _applications.map(migrateApplication); }
  function getApplicationById(id) { return getApplications().find(a => a.id === id) || null; }
  function getApplicationsByMonth(year, month) {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    return getApplications().filter(a => a.scheduledDate && a.scheduledDate.startsWith(prefix));
  }
  function getApplicationsByZone(zoneId) { return getApplications().filter(a => a.zoneId === zoneId); }
  function getApplicationsByProduct(productId) {
    return getApplications().filter(a => Array.isArray(a.products) && a.products.some(p => p.productId === productId));
  }
  function getApplicationsByStatus(status) { return getApplications().filter(a => a.status === status); }
  function getApplicationsByDateRange(start, end) {
    return getApplications().filter(a => a.scheduledDate >= start && a.scheduledDate <= end);
  }

  function saveApplication(app) {
    if (!app.id) app.id = generateId('app');
    const full = {
      ...app, id: app.id, status: app.status || 'planned',
      products: app.products || [], completedDate: app.completedDate || null,
    };
    const idx = _applications.findIndex(a => a.id === app.id);
    if (idx >= 0) _applications[idx] = { ..._applications[idx], ...full };
    else _applications.push(full);
    sbUpsert('applications', appToDb(full));
    return full;
  }

  function markComplete(id, data) {
    const idx = _applications.findIndex(a => a.id === id);
    if (idx >= 0) {
      _applications[idx] = { ..._applications[idx], ...data, status: 'completed' };
      sbUpsert('applications', appToDb(_applications[idx]));
      return _applications[idx];
    }
    return null;
  }

  function deleteApplication(id) {
    _applications = _applications.filter(a => a.id !== id);
    sbDelete('applications', id);
  }

  // ── CSV Export ──
  function exportCSV(applications) {
    const headers = [
      'App ID','Status','Scheduled Date','Completed Date','Zone',
      'Product','Type','Container Cost','Container Amount','Planned Rate','Planned Unit','Est. Cost',
      'Actual Rate','Actual Unit','Applicator','App Notes'
    ];
    const rows = [];
    applications.forEach(app => {
      const zone  = getZoneById(app.zoneId);
      const prods = Array.isArray(app.products) ? app.products : [];
      if (prods.length === 0) {
        rows.push([app.id, app.status, app.scheduledDate||'', app.completedDate||'',
          zone ? zone.name : '[Deleted Zone]', '', '', '', '', '', '', '', '', '', app.applicatorName||'', app.notes||'']);
      } else {
        prods.forEach(pr => {
          const product = getProductById(pr.productId);
          const costPerUnit = (product && product.containerCost && product.containerAmount)
            ? product.containerCost / product.containerAmount : (product && product.costPerUnit) || null;
          const estCost = (costPerUnit != null && pr.plannedRate) ? (pr.plannedRate * costPerUnit).toFixed(2) : '';
          rows.push([
            app.id, app.status, app.scheduledDate||'', app.completedDate||'',
            zone ? zone.name : '[Deleted Zone]',
            product ? product.name : '[Deleted Product]',
            product ? product.type : '',
            product && product.containerCost != null ? product.containerCost : '',
            product && product.containerAmount != null ? product.containerAmount : '',
            pr.plannedRate||'', pr.plannedRateUnit||'', estCost,
            pr.actualRate||'', pr.actualRateUnit||'',
            app.applicatorName||'', app.notes||'',
          ]);
        });
      }
    });
    const escape = v => `"${String(v).replace(/"/g, '""')}"`;
    return [headers, ...rows].map(r => r.map(escape).join(',')).join('\n');
  }

  // ── Legacy no-ops ──
  function seedDefaultData() { /* data lives in Supabase now */ }
  function migrateToMultiCourse() { /* no-op */ }

  return {
    init,
    loadCourseData,
    generateId,
    markSeeded,
    getCourses, getActiveCourseId, setActiveCourseId, saveCourse, deleteCourse,
    getSettings, saveSettings,
    getZones, getZoneById, saveZone, deleteZone,
    getProducts, getProductById, saveProduct, deleteProduct,
    getSprayers, getSprayerById, saveSprayer, deleteSprayer,
    getApplications, getApplicationById, getApplicationsByMonth, getApplicationsByZone,
    getApplicationsByProduct, getApplicationsByStatus, getApplicationsByDateRange,
    saveApplication, markComplete, deleteApplication, exportCSV,
    seedDefaultData, migrateToMultiCourse,
  };
})();
