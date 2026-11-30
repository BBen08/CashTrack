// sync.js — login (email + 6-digit code) and background sync with Supabase.
// Push: upload rows changed on this device. Pull: download rows changed elsewhere.
(function () {
  const C = window.CASHTRACK_CONFIG || {};
  const enabled = !!(C.SUPABASE_URL && C.SUPABASE_KEY && window.supabase);
  const AUTH_KEY = 'cashtrack-auth';
  const COLS = {
    categories: ['id', 'name', 'icon', 'sort', 'hidden', 'deleted_at'],
    months: ['id', 'name', 'start_date', 'deleted_at'],
    expenses: ['id', 'month_id', 'category_id', 'amount', 'spent_on', 'note', 'deleted_at'],
    income: ['id', 'month_id', 'amount', 'received_on', 'note', 'deleted_at'],
    settings: ['id', 'allowance_every', 'allowance_amount', 'export_income_rows', 'export_month_tabs', 'deleted_at'],
  };

  let sb = null, user = null, syncing = false, again = false, timer = null;
  const state = { mode: enabled ? 'cloud' : 'local', status: enabled ? 'idle' : 'local', lastSync: null, error: null };
  const subs = [];
  const set = p => { Object.assign(state, p); subs.forEach(f => f(state)); };
  let onPulled = () => {};

  if (enabled) {
    sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: AUTH_KEY },
    });
  }

  function storedUser() {
    try { const s = JSON.parse(localStorage.getItem(AUTH_KEY)); return (s && (s.user || (s.currentSession && s.currentSession.user))) || null; }
    catch (e) { return null; }
  }

  async function init(cb) {
    onPulled = cb || onPulled;
    if (!enabled) return null;
    try { const { data } = await sb.auth.getSession(); user = data.session ? data.session.user : null; } catch (e) {}
    if (!user && !navigator.onLine) user = storedUser(); // logged in before, now offline: keep working
    sb.auth.onAuthStateChange((_ev, session) => { if (session) user = session.user; });
    return user;
  }

  // The account is made once by hand in Supabase (Authentication -> Users -> Add user); sign-ups stay off.
  async function signIn(email, password) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user;
    return user;
  }
  async function signOut() {
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
    user = null;
    Store.reset(null);
  }

  const pick = (t, r) => { const o = {}; for (const k of COLS[t]) if (k in r) o[k] = r[k] === undefined ? null : r[k]; return o; };
  const norm = r => { const o = { ...r }; if (o.amount != null) o.amount = Number(o.amount); if (o.allowance_amount != null) o.allowance_amount = Number(o.allowance_amount); return o; };
  const back = iso => new Date(new Date(iso).getTime() - 5000).toISOString();

  async function syncNow() {
    if (!enabled || !user) return;
    if (syncing) { again = true; return; }
    if (!navigator.onLine) { set({ status: 'offline' }); return; }
    syncing = true; set({ status: 'syncing' });
    try {
      const db = Store.db();
      if (db.owner && db.owner !== user.id) Store.reset(user.id);   // other account was used on this phone
      else if (!db.owner) { db.owner = user.id; Store.save(); }
      const first = !Store.db().lastPull.categories;

      for (const t of Store.TABLES) {                                  // 1. push
        const items = Store.dirtyRows(t);
        for (let i = 0; i < items.length; i += 200) {
          const part = items.slice(i, i + 200);
          const { error } = await sb.from(t).upsert(part.map(x => pick(t, x.row)), { onConflict: 'id' });
          if (error) throw error;
          part.forEach(x => Store.markClean(t, x.row.id, x.rev));
        }
      }
      for (const t of Store.TABLES) {                                  // 2. pull
        let since = Store.db().lastPull[t], firstPage = true;
        for (;;) {
          let q = sb.from(t).select('*').order('updated_at', { ascending: true }).limit(1000);
          if (since) q = q.gt('updated_at', firstPage ? back(since) : since);
          const { data, error } = await q;
          if (error) throw error;
          Store.applyRemote(t, data.map(norm));
          if (data.length) { since = data[data.length - 1].updated_at; Store.db().lastPull[t] = since; }
          else if (!Store.db().lastPull[t]) Store.db().lastPull[t] = '1970-01-01T00:00:00Z';
          if (data.length < 1000) break;
          firstPage = false;
        }
      }
      Store.save();
      onPulled(first);
      set({ status: Store.dirtyCount() ? 'pending' : 'synced', lastSync: new Date(), error: null });
    } catch (e) {
      console.warn('sync failed', e);
      const msg = (e && (e.message || e.error_description)) || String(e);
      const net = !navigator.onLine || /fetch|network|load failed|timed? ?out/i.test(msg);
      const auth = /jwt|token|auth|401/i.test(msg) && !net;
      set({ status: net ? 'unreachable' : auth ? 'auth' : 'error', error: msg });
    } finally {
      syncing = false;
      if (again) { again = false; schedule(300); }
    }
  }
  function schedule(ms = 1200) { clearTimeout(timer); timer = setTimeout(syncNow, ms); }

  if (enabled) {
    window.addEventListener('online', () => schedule(200));
    window.addEventListener('offline', () => set({ status: 'offline' }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(200); });
    setInterval(() => { if (!document.hidden) syncNow(); }, 60000);
  }

  window.Sync = {
    enabled, state, init, signIn, signOut, syncNow, schedule,
    user: () => user, email: () => (user && user.email) || '',
    onState: f => subs.push(f),
  };
})();
