// store.js — keeps all data on this device first (works offline).
// Every change is saved straight away in the browser and marked "dirty";
// sync.js later uploads the dirty rows to Supabase.
(function () {
  const TABLES = ['categories', 'months', 'expenses', 'income', 'settings'];
  const KEY = 'cashtrack-data-v1';
  const blank = () => ({ rows: {}, dirty: {}, lastPull: {}, owner: null, seeded: false });
  let db = blank();
  const fix = () => TABLES.forEach(t => { db.rows[t] ||= {}; db.dirty[t] ||= {}; db.lastPull ||= {}; });
  fix();

  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.rows) db = s; } catch (e) {}
    fix();
  }
  let saveFailed = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); saveFailed = false; }
    catch (e) { if (!saveFailed) alert('Could not save on this device (storage full or blocked).'); saveFailed = true; }
  }
  const listeners = [];
  function changed() { save(); listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }

  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // insert or update one row (merges fields)
  function put(t, row, quiet) {
    const id = row.id || uuid();
    const r = { ...(db.rows[t][id] || {}), ...row, id };
    db.rows[t][id] = r;
    db.dirty[t][id] = (db.dirty[t][id] || 0) + 1;
    if (!quiet) changed();
    return r;
  }
  const all = (t, deleted = false) => Object.values(db.rows[t]).filter(r => deleted ? !!r.deleted_at : !r.deleted_at);
  const get = (t, id) => db.rows[t][id];
  const remove = (t, id) => put(t, { id, deleted_at: new Date().toISOString() });
  const restore = (t, id) => put(t, { id, deleted_at: null });

  // ---- used by sync.js ----
  function dirtyRows(t) {
    return Object.entries(db.dirty[t]).filter(([id]) => db.rows[t][id]).map(([id, rev]) => ({ row: db.rows[t][id], rev }));
  }
  function markClean(t, id, rev) { if (db.dirty[t][id] === rev) delete db.dirty[t][id]; }
  function applyRemote(t, rows) {
    for (const r of rows) if (!db.dirty[t][r.id]) db.rows[t][r.id] = r; // never overwrite unsynced local edits
  }
  const dirtyCount = () => TABLES.reduce((n, t) => n + Object.keys(db.dirty[t]).length, 0);
  const hasRows = t => Object.keys(db.rows[t]).length > 0;
  function reset(owner) { db = blank(); fix(); db.owner = owner || null; changed(); }

  // ---- backup ----
  const exportJSON = () => JSON.stringify({ app: 'CashTrack', version: 1, exported_at: new Date().toISOString(), rows: db.rows }, null, 1);
  function importJSON(text) {
    const d = JSON.parse(text);
    if (!d || !d.rows) throw new Error('This is not a CashTrack backup file.');
    let n = 0;
    for (const t of TABLES) for (const r of Object.values(d.rows[t] || {})) {
      if (!r || !r.id) continue;
      const cur = db.rows[t][r.id];
      if (!cur || (r.updated_at || '') >= (cur.updated_at || '')) { put(t, r, true); n++; }
    }
    changed();
    return n;
  }

  load();
  window.Store = {
    TABLES, db: () => db, uuid, put, all, get, remove, restore, changed, save,
    dirtyRows, markClean, applyRemote, dirtyCount, hasRows, reset, exportJSON, importJSON,
    onChange: f => listeners.push(f),
  };
})();
