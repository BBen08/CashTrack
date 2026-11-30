// app.js — the screens of CashTrack.
(function () {
  const C = window.CASHTRACK_CONFIG || {};
  const APP = C.APP_NAME || 'CashTrack';
  const VERSION = '1.1.0';
  document.title = APP;

  const DEFAULT_CATS = [['Supermarket', '🛒'], ['Restaurant/campus', '🍽️'], ['Cleaning supplies', '🧽'], ['House', '🏠'],
    ['Going out', '🎉'], ['Drinks going out', '🍺'], ['Clothing', '👕'], ['Sport', '🏃'], ['Bicycle', '🚲'], ['Extra', '✨'], ['Transport', '🚆']];
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /* ---------- helpers ---------- */
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = v => Math.round((+v || 0) * 100) / 100;
  const eur = v => '€ ' + r2(v).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const xl = v => v ? r2(v).toLocaleString('nl-NL') : '';
  const parse = s => { const t = String(s).replace(/[\s€]/g, ''); const v = parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return isNaN(v) ? 0 : r2(v); };
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
  const fmtDate = s => toDate(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const short = s => toDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const sum = a => r2(a.reduce((t, x) => t + (+x.amount || 0), 0));

  /* ---------- data access ---------- */
  const cats = (withHidden = true) => Store.all('categories').filter(c => withHidden || !c.hidden)
    .sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name));
  const months = () => Store.all('months').sort((a, b) => a.start_date.localeCompare(b.start_date) || a.name.localeCompare(b.name));
  const settings = () => Store.all('settings')[0] || { allowance_every: 'week', allowance_amount: 0, export_income_rows: true, export_month_tabs: true };
  const exps = mid => Store.all('expenses').filter(e => mid == null || e.month_id === mid);
  const incs = mid => Store.all('income').filter(e => mid == null || e.month_id === mid);
  const spentIn = (mid, cid) => sum(exps(mid).filter(e => cid == null || e.category_id === cid));
  const gotIn = mid => sum(incs(mid));
  const catOf = id => Store.get('categories', id) || { name: '(deleted category)', icon: '🏷️' };
  const icon = c => c.icon || '🏷️';

  function save(t, row) { const r = Store.put(t, row); Sync.schedule(); return r; }
  function saveSettings(p) { const s = settings(); save('settings', { ...s, ...p }); }

  function ensureDefaults() {
    let added = false;
    if (!Store.hasRows('categories')) { DEFAULT_CATS.forEach(([name, ic], i) => Store.put('categories', { name, icon: ic, sort: i, hidden: false, deleted_at: null }, true)); added = true; }
    if (!Store.hasRows('months')) { const d = new Date(); Store.put('months', { name: MONTH_NAMES[d.getMonth()], start_date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`, deleted_at: null }, true); added = true; }
    if (!Store.hasRows('settings')) { Store.put('settings', { allowance_every: 'week', allowance_amount: 0, export_income_rows: true, export_month_tabs: true, deleted_at: null }, true); added = true; }
    if (added) { Store.changed(); Sync.schedule(); }
  }

  /* ---------- ui state ---------- */
  const ui = { screen: 'loading', tab: 'month', monthId: null, xlIncome: true };
  const curMonths = () => months();
  function cur() { const ms = curMonths(); return ms.find(m => m.id === ui.monthId) || ms[ms.length - 1] || null; }
  function curIndex() { const ms = curMonths(), c = cur(); return c ? ms.indexOf(c) : -1; }

  window.go = t => { ui.tab = t; G.sel = null; render(); scrollTo(0, 0); };
  window.shift = d => { const ms = curMonths(), i = curIndex() + d; if (ms[i]) { ui.monthId = ms[i].id; G.sel = null; render(); } };

  function header(title, withSwitch = true) {
    const i = curIndex(), n = curMonths().length;
    return `<div class="top"><h1>${title}</h1>${withSwitch ? `<div class="mswitch">
      <button onclick="shift(-1)" ${i <= 0 ? 'disabled' : ''} aria-label="Previous month">‹</button>
      <button onclick="shift(1)" ${i >= n - 1 ? 'disabled' : ''} aria-label="Next month">›</button></div>` : ''}</div>`;
  }

  function syncChip() {
    const s = Sync.state, n = Store.dirtyCount();
    const map = {
      local: ['', '📱 Saved on this phone only'],
      idle: ['', '⟳ Syncing…'], syncing: ['', '⟳ Syncing…'], pending: ['', '⟳ Syncing…'],
      synced: ['', '✓ Synced'],
      offline: ['warn', `📴 Offline · saved on phone${n ? ` · ${n} to upload` : ''}`],
      unreachable: ['warn', `⚠ Cloud not reachable · saved on phone${n ? ` · ${n} to upload` : ''}`],
      auth: ['err', '⚠ Please log in again'],
      error: ['err', '⚠ Sync problem · tap for info'],
    };
    const [cls, txt] = map[s.status] || map.idle;
    return `<div class="sync"><button class="${cls}" onclick="syncInfo()">${txt}</button></div>`;
  }
  window.syncInfo = () => {
    const s = Sync.state;
    if (s.status === 'local') return alert('Everything is saved on this phone only. Once Supabase is connected it will also sync to the cloud.');
    if (s.status === 'unreachable') return alert('Your expenses are saved on this phone and will upload automatically.\n\nIf this keeps happening while you have internet, the free Supabase project may be paused (after ~1 week without use). Open supabase.com, select the project and click "Restore".');
    if (s.status === 'auth') return logoutFlow(true);
    if (s.status === 'error') return alert('Sync problem: ' + (s.error || 'unknown') + '\n\nYour data is safe on this phone.');
    Sync.syncNow();
  };

  /* ---------- WEEK view (choice in Settings, saved per phone) ---------- */
  const VIEW_KEY = 'cashtrack-view';
  try { ui.view = localStorage.getItem(VIEW_KEY) === 'week' ? 'week' : 'month'; } catch (e) { ui.view = 'month'; }
  const weekOf = s => { const d = toDate(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); }; // Monday
  // the month an expense on this date belongs to (latest month that started on or before it)
  function monthForDate(s) { const ms = months(); let r = ms[0] || null; for (const m of ms) if (m.start_date <= s) r = m; return r; }
  window.setView = v => { ui.view = v; try { localStorage.setItem(VIEW_KEY, v); } catch (e) {} ui.weekStart = null; render(); };
  window.shiftWeek = d => { ui.weekStart = addDays(ui.weekStart || weekOf(today()), 7 * d); render(); };

  function vWeek() {
    const ws = ui.weekStart || weekOf(today()), we = addDays(ws, 6), thisWeek = ws === weekOf(today());
    const inW = d => d >= ws && d <= we;
    const ex = exps().filter(e => inW(e.spent_on)), inc = incs().filter(e => inW(e.received_on));
    const spent = sum(ex), got = sum(inc), left = r2(got - spent);
    const per = c => sum(ex.filter(e => e.category_id === c.id));
    const shown = cats(true).filter(c => !c.hidden || per(c)), max = Math.max(1, ...shown.map(per));
    const first = [...exps().map(e => e.spent_on), ...incs().map(e => e.received_on)].reduce((m, d) => d < m ? d : m, today());
    const list = ex.sort((a, b) => b.spent_on.localeCompare(a.spent_on) || (b.created || 0) - (a.created || 0));
    const s = settings(), usual = s.allowance_every !== 'month' ? s.allowance_amount : 0;
    return `<div class="top"><h1>${thisWeek ? 'This week' : 'Week of ' + short(ws)}</h1><div class="mswitch">
      <button onclick="shiftWeek(-1)" ${ws <= weekOf(first) ? 'disabled' : ''} aria-label="Previous week">‹</button>
      <button onclick="shiftWeek(1)" ${thisWeek ? 'disabled' : ''} aria-label="Next week">›</button></div></div>
    <div class="card balance">
      <div class="label">Left this week · ${short(ws)} – ${short(we)}</div>
      <div class="big ${left < 0 ? 'neg' : ''}">${eur(left)}</div>
      <div class="pair"><div class="in"><small>Received this week</small><b>${eur(got)}</b></div>
      <div class="out"><small>Spent this week</small><b>${eur(spent)}</b></div></div>
      <div class="bar"><i style="width:${got ? Math.min(100, spent / got * 100) : (spent ? 100 : 0)}%"></i></div>
      ${!got && usual && thisWeek ? `<p class="note" style="margin:10px 0 0">No allowance added this week yet. <a href="#" onclick="event.preventDefault();openIncome()">Add € ${xl(usual)}</a></p>` : ''}
    </div>
    <h2>Per category</h2>
    <div class="card list">${shown.map(c => { const v = per(c); return `
      <div class="cat ${v ? '' : 'zero'}"><div class="dot">${esc(icon(c))}</div>
      <div class="name">${esc(c.name)}<div class="mini"><i style="width:${v / max * 100}%"></i></div></div>
      <div class="amt">${v ? eur(v) : '–'}</div></div>`; }).join('')}</div>
    <h2>Expenses · ${list.length}</h2>
    <div class="card list">${list.length ? list.map(e => { const c = catOf(e.category_id); return `
      <div class="exp"><div class="meta">${esc(icon(c))} ${esc(c.name)}${e.note ? ' · ' + esc(e.note) : ''}<small>${fmtDate(e.spent_on)}</small></div>
      <div class="amt">${eur(e.amount)}</div>
      <button class="iconbtn" title="Edit" aria-label="Edit" onclick="openAdd('${e.id}')">✎</button>
      <button class="iconbtn" title="Delete" aria-label="Delete" onclick="del('expenses','${e.id}')">🗑</button></div>`; }).join('')
      : '<div class="empty">No expenses this week. Tap ＋ Expense.</div>'}</div>`;
  }

  /* ---------- MONTH ---------- */
  function vMonth() {
    if (ui.view === 'week') return vWeek();
    const m = cur();
    if (!m) return header('No months yet', false) + `<div class="card empty">Add a month in Settings.</div>`;
    const spent = spentIn(m.id), got = gotIn(m.id), left = r2(got - spent), cs = cats(false);
    const max = Math.max(1, ...cs.map(c => spentIn(m.id, c.id)));
    const list = exps(m.id).sort((a, b) => b.spent_on.localeCompare(a.spent_on) || (b.created || 0) - (a.created || 0));
    const ms = curMonths(), last = ms[ms.length - 1], t = today();
    const nextName = MONTH_NAMES[toDate(t).getMonth()];
    const suggest = m === last && t.slice(0, 7) > m.start_date.slice(0, 7);
    // hidden categories that still have money this month are shown too
    const shown = cats(true).filter(c => !c.hidden || spentIn(m.id, c.id));
    return header(esc(m.name)) + `
    ${suggest ? `<div class="newmonth"><div>It's ${nextName}. Start a new month?</div><button onclick="startMonth()">Start ${nextName}</button></div>` : ''}
    <div class="card balance">
      <div class="label">Left this month</div>
      <div class="big ${left < 0 ? 'neg' : ''}">${eur(left)}</div>
      <div class="pair"><div class="in"><small>Received this month</small><b>${eur(got)}</b></div>
      <div class="out"><small>Spent this month</small><b>${eur(spent)}</b></div></div>
      <div class="bar"><i style="width:${got ? Math.min(100, spent / got * 100) : (spent ? 100 : 0)}%"></i></div>
    </div>
    <h2>Per category</h2>
    <div class="card list">${shown.map(c => { const v = spentIn(m.id, c.id); return `
      <div class="cat ${v ? '' : 'zero'}"><div class="dot">${esc(icon(c))}</div>
      <div class="name">${esc(c.name)}<div class="mini"><i style="width:${v / max * 100}%"></i></div></div>
      <div class="amt">${v ? eur(v) : '–'}</div></div>`; }).join('')}</div>
    <h2>Expenses · ${list.length}</h2>
    <div class="card list">${list.length ? list.map(e => { const c = catOf(e.category_id); return `
      <div class="exp"><div class="meta">${esc(icon(c))} ${esc(c.name)}${e.note ? ' · ' + esc(e.note) : ''}<small>${fmtDate(e.spent_on)}</small></div>
      <div class="amt">${eur(e.amount)}</div>
      <button class="iconbtn" title="Edit" aria-label="Edit" onclick="openAdd('${e.id}')">✎</button>
      <button class="iconbtn" title="Delete" aria-label="Delete" onclick="del('expenses','${e.id}')">🗑</button></div>`; }).join('')
      : '<div class="empty">No expenses yet. Tap ＋ Expense.</div>'}</div>`;
  }
  window.startMonth = () => {
    const d = new Date(), name = MONTH_NAMES[d.getMonth()];
    const r = save('months', { name, start_date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`, deleted_at: null });
    ui.monthId = r.id; render();
  };

  /* ---------- ALLOWANCE ---------- */
  function vIncome() {
    const m = cur(), s = settings();
    if (!m) return header('Allowance', false);
    const list = incs(m.id).sort((a, b) => b.received_on.localeCompare(a.received_on));
    const per = s.allowance_every === 'month' ? 'Monthly' : 'Weekly';
    return header('Allowance · ' + esc(m.name)) + `
    <div class="card">
      <div class="field"><label>I get money every</label></div>
      <div class="seg"><button class="${s.allowance_every !== 'month' ? 'on' : ''}" onclick="setEvery('week')">Week</button>
      <button class="${s.allowance_every === 'month' ? 'on' : ''}" onclick="setEvery('month')">Month</button></div>
      <div class="field" style="margin:0"><label>Usual amount (filled in for you; you can change it each time)</label>
      <input inputmode="decimal" placeholder="0,00" value="${xl(s.allowance_amount)}" onchange="setUsual(this.value)"></div>
    </div>
    <button class="primary" onclick="openIncome()">＋ Received money</button>
    <h2>Received in ${esc(m.name)} · ${eur(gotIn(m.id))}</h2>
    <div class="card list">${list.length ? list.map(e => `
      <div class="exp"><div class="meta">${per} allowance${e.note ? ' · ' + esc(e.note) : ''}<small>${fmtDate(e.received_on)}</small></div>
      <div class="amt" style="color:var(--good)">+${eur(e.amount)}</div>
      <button class="iconbtn" title="Edit" aria-label="Edit" onclick="openIncome('${e.id}')">✎</button>
      <button class="iconbtn" title="Delete" aria-label="Delete" onclick="del('income','${e.id}')">🗑</button></div>`).join('')
      : '<div class="empty">Nothing received yet this month.</div>'}</div>`;
  }
  window.setEvery = v => saveSettings({ allowance_every: v });
  window.setUsual = v => saveSettings({ allowance_amount: parse(v) });

  /* ---------- EXCEL ---------- */
  function exportModel() {
    const ms = [...months()].reverse();
    const cs = cats(true).filter(c => !c.hidden || ms.some(m => spentIn(m.id, c.id)));
    return { ms, cs };
  }
  function vExport() {
    const { ms, cs } = exportModel(), s = settings();
    let t = `<tr class="h"><td>Month</td>${ms.map(m => `<td>${esc(m.name)}</td>`).join('')}</tr>`;
    t += cs.map(c => `<tr><td>${esc(c.name)}</td>${ms.map(m => `<td class="n">${xl(spentIn(m.id, c.id))}</td>`).join('')}</tr>`).join('');
    t += `<tr class="t"><td>Total spend</td>${ms.map(m => `<td class="n">${r2(spentIn(m.id)).toLocaleString('nl-NL')}</td>`).join('')}</tr>`;
    if (s.export_income_rows) {
      t += `<tr><td>&nbsp;</td>${ms.map(() => '<td></td>').join('')}</tr>`;
      t += `<tr class="inc"><td>Received</td>${ms.map(m => `<td class="n">${r2(gotIn(m.id)).toLocaleString('nl-NL')}</td>`).join('')}</tr>`;
      t += `<tr class="left"><td>Left</td>${ms.map(m => `<td class="n">${r2(gotIn(m.id) - spentIn(m.id)).toLocaleString('nl-NL')}</td>`).join('')}</tr>`;
    }
    const canShare = !!(navigator.canShare && window.File);
    return header('Excel for mom & dad', false) + `
    <p class="note">Preview of the first tab of the Excel file. Same layout as your old sheet: newest month on the left.</p>
    <div class="xlwrap"><table class="xl">${t}</table></div>
    <div class="card list" style="margin-top:14px">
      <label class="toggle">Add "Received" and "Left" rows<input type="checkbox" ${s.export_income_rows ? 'checked' : ''} onchange="saveSettingsX('export_income_rows',this.checked)"></label>
      <label class="toggle">Extra tab per month with every expense<input type="checkbox" ${s.export_month_tabs ? 'checked' : ''} onchange="saveSettingsX('export_month_tabs',this.checked)"></label>
    </div>
    <div class="btnrow">
      <button class="primary" onclick="downloadXlsx()">⬇ Download</button>
      ${canShare ? `<button class="primary" onclick="shareXlsx()">↗ Share</button>` : ''}
    </div>
    <p class="note">Share lets you send it straight to WhatsApp or mail on your phone.</p>`;
  }
  window.saveSettingsX = (k, v) => saveSettings({ [k]: v });

  function buildWorkbook() {
    const X = window.XLSX_LITE, ST = X.ST, { ms, cs } = exportModel(), s = settings();
    const n = v => v ? { v: r2(v), s: ST.num } : null;
    const rows = [[{ v: 'Month', s: ST.head }, ...ms.map(m => ({ v: m.name, s: ST.head }))]];
    cs.forEach(c => rows.push([c.name, ...ms.map(m => n(spentIn(m.id, c.id)))]));
    rows.push([{ v: 'Total spend', s: ST.totLbl }, ...ms.map(m => ({ v: r2(spentIn(m.id)), s: ST.totNum }))]);
    if (s.export_income_rows) {
      rows.push([]);
      rows.push([{ v: 'Received', s: ST.incLbl }, ...ms.map(m => ({ v: r2(gotIn(m.id)), s: ST.incNum }))]);
      rows.push([{ v: 'Left', s: ST.leftLbl }, ...ms.map(m => ({ v: r2(gotIn(m.id) - spentIn(m.id)), s: ST.leftNum }))]);
    }
    const sheets = [{ name: 'Overview', cols: [22, ...ms.map(() => 16)], rows }];
    if (s.export_month_tabs) for (const m of ms) {
      const e = exps(m.id).sort((a, b) => a.spent_on.localeCompare(b.spent_on));
      const inc = incs(m.id).sort((a, b) => a.received_on.localeCompare(b.received_on));
      const R = [[{ v: m.name, s: ST.title }], [],
        ['Date', 'Category', 'Note', 'Amount'].map(v => ({ v, s: ST.headBold }))];
      e.forEach(x => R.push([{ v: X.dateSerial(x.spent_on), s: ST.date }, catOf(x.category_id).name, x.note || '', { v: r2(x.amount), s: ST.num }]));
      R.push([{ v: 'Total spend', s: ST.totLbl }, { s: ST.totLbl }, { s: ST.totLbl }, { v: spentIn(m.id), s: ST.totNum }]);
      R.push([]);
      R.push(['Received', '', 'Note', 'Amount'].map(v => ({ v, s: ST.headBold })));
      inc.forEach(x => R.push([{ v: X.dateSerial(x.received_on), s: ST.date }, 'Allowance', x.note || '', { v: r2(x.amount), s: ST.num }]));
      R.push([{ v: 'Total received', s: ST.incLbl }, { s: ST.incLbl }, { s: ST.incLbl }, { v: gotIn(m.id), s: ST.incNum }]);
      R.push([{ v: 'Left', s: ST.leftLbl }, { s: ST.leftLbl }, { s: ST.leftLbl }, { v: r2(gotIn(m.id) - spentIn(m.id)), s: ST.leftNum }]);
      sheets.push({ name: m.name, cols: [12, 20, 28, 12], rows: R });
    }
    return { blob: X.build(sheets), name: `${APP}_${today()}.xlsx` };
  }
  function downloadBlob(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  window.downloadXlsx = () => { const { blob, name } = buildWorkbook(); downloadBlob(blob, name); };
  window.shareXlsx = async () => {
    const { blob, name } = buildWorkbook();
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `${APP} expenses` }); } catch (e) { if (e.name !== 'AbortError') downloadBlob(blob, name); }
    } else downloadBlob(blob, name);
  };

  /* ---------- SETTINGS ---------- */
  function vSettings() {
    const cs = cats(true), ms = months(), cut = new Date(Date.now() - 30 * 864e5).toISOString();
    const bin = [...Store.all('expenses', true).map(item => ({ kind: 'expenses', item })), ...Store.all('income', true).map(item => ({ kind: 'income', item }))]
      .filter(b => b.item.deleted_at > cut).sort((a, b) => b.item.deleted_at.localeCompare(a.item.deleted_at));
    const used = id => exps(id).length + incs(id).length;
    const cloud = Sync.enabled;
    return header('Settings', false) + `
    <h2>First tab shows</h2>
    <div class="card"><div class="seg" style="margin:0">
      <button class="${ui.view !== 'week' ? 'on' : ''}" onclick="setView('month')">📅 Month</button>
      <button class="${ui.view === 'week' ? 'on' : ''}" onclick="setView('week')">🗓 Week</button></div>
      <p class="note" style="margin-bottom:0">Week = Monday to Sunday, handy with a weekly allowance. The Excel for your parents stays per month.</p></div>
    <h2>Categories</h2>
    <div class="card list">${cs.map((c, i) => `
      <div class="li ${c.hidden ? 'hidden' : ''}"><button class="dot" title="Change icon" onclick="catIcon('${c.id}')">${esc(icon(c))}</button>
      <input value="${esc(c.name)}" onchange="catName('${c.id}',this.value)" aria-label="Category name">
      <button class="iconbtn" title="Move up" aria-label="Move up" ${i === 0 ? 'disabled' : ''} onclick="catMove(${i},-1)">↑</button>
      <button class="iconbtn" title="Move down" aria-label="Move down" ${i === cs.length - 1 ? 'disabled' : ''} onclick="catMove(${i},1)">↓</button>
      <button class="iconbtn" title="${c.hidden ? 'Show' : 'Hide'}" aria-label="${c.hidden ? 'Show' : 'Hide'}" onclick="catHide('${c.id}')">${c.hidden ? '🙈' : '👁'}</button></div>`).join('')}
      <div class="addrow"><input id="newCat" placeholder="New category, e.g. Study books" onkeydown="if(event.key==='Enter')addCat()"><button onclick="addCat()">Add</button></div>
    </div>
    <p class="note">Tap an icon to change it. Hiding a category keeps its old amounts; it just leaves the add screen.</p>
    <h2>Months</h2>
    <div class="card list">${ms.map(m => `
      <div class="li"><input value="${esc(m.name)}" onchange="monthSet('${m.id}','name',this.value)" aria-label="Month name">
      <input type="date" value="${m.start_date}" onchange="monthSet('${m.id}','start_date',this.value)" aria-label="Start date">
      <button class="iconbtn" title="${used(m.id) ? 'Has entries, cannot delete' : 'Delete month'}" aria-label="Delete month" ${used(m.id) ? 'disabled' : ''} onclick="monthDel('${m.id}')">🗑</button></div>`).join('')}
      <div class="addrow"><input id="newMonth" placeholder="New month, e.g. December"><input id="newMonthDate" type="date" value="${today()}" style="flex:none;width:150px"></div>
      <button class="ghost" style="margin:0 0 8px" onclick="addMonth()">＋ Add month</button>
    </div>
    <p class="note">The start date is only used for the day graph. A month can start on any day (like "Oktober (7okt)").</p>
    <h2>Bin</h2>
    <div class="card list">${bin.length ? bin.map(b => `
      <div class="exp"><div class="meta">${b.kind === 'income' ? 'Allowance' : esc(catOf(b.item.category_id).name)}${b.item.note ? ' · ' + esc(b.item.note) : ''}<small>${fmtDate(b.kind === 'income' ? b.item.received_on : b.item.spent_on)}</small></div>
      <div class="amt">${eur(b.item.amount)}</div><button class="iconbtn" title="Restore" aria-label="Restore" onclick="restoreItem('${b.kind}','${b.item.id}')">↩</button></div>`).join('')
      : '<div class="empty">Deleted items wait here for 30 days.</div>'}</div>
    <h2>Backup</h2>
    <div class="card"><div class="btnrow"><button class="ghost" onclick="backup()">⬇ Download backup</button>
      <button class="ghost" onclick="$('restoreFile').click()">⬆ Restore</button></div>
      <input type="file" id="restoreFile" accept=".json,application/json" hidden onchange="restoreBackup(this)">
      <p class="note" style="margin-bottom:0">A backup is one file with everything in it. Restoring adds it back without removing anything.</p></div>
    <h2>Account</h2>
    <div class="card">${cloud ? `
      <div class="note" style="margin-top:0">Logged in as <b>${esc(Sync.email())}</b><br>Last synced: ${Sync.state.lastSync ? Sync.state.lastSync.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '–'} · ${Store.dirtyCount()} waiting to upload</div>
      <div class="btnrow"><button class="ghost" onclick="Sync.syncNow()">⟳ Sync now</button><button class="ghost danger" onclick="logoutFlow()">Log out</button></div>`
      : `<div class="note" style="margin:0">Saved on this phone only. Cloud sync turns on once Supabase is connected.</div>`}</div>
    <p class="note" style="text-align:center">${APP} ${VERSION}<br>Tip: add it to your home screen (Share → "Add to Home Screen" on iPhone, ⋮ → "Install app" on Android).</p>`;
  }
  window.catName = (id, v) => { v = v.trim(); if (v) save('categories', { id, name: v }); else render(); };
  window.catIcon = id => { const c = Store.get('categories', id); const v = prompt('Emoji for "' + c.name + '"', icon(c)); if (v && v.trim()) save('categories', { id, icon: [...v.trim()].slice(0, 2).join('') }); };
  window.catHide = id => { const c = Store.get('categories', id); save('categories', { id, hidden: !c.hidden }); };
  window.catMove = (i, d) => {
    const cs = cats(true), j = i + d; if (!cs[j]) return;
    cs.forEach((c, k) => { if (c.sort !== k) Store.put('categories', { id: c.id, sort: k }, true); });
    Store.put('categories', { id: cs[i].id, sort: j }, true); Store.put('categories', { id: cs[j].id, sort: i }, true);
    Store.changed(); Sync.schedule();
  };
  window.addCat = () => { const v = $('newCat').value.trim(); if (!v) return; const cs = cats(true); save('categories', { name: v, icon: '🏷️', sort: cs.length ? Math.max(...cs.map(c => c.sort)) + 1 : 0, hidden: false, deleted_at: null }); };
  window.monthSet = (id, k, v) => { v = v.trim(); if (v) save('months', { id, [k]: v }); else render(); };
  window.monthDel = id => { const m = Store.get('months', id); if (confirm(`Delete the empty month "${m.name}"?`)) { Store.remove('months', id); Sync.schedule(); } };
  window.addMonth = () => {
    const v = $('newMonth').value.trim(), d = $('newMonthDate').value || today();
    if (!v) { $('newMonth').focus(); return; }
    const r = save('months', { name: v, start_date: d, deleted_at: null }); ui.monthId = r.id; render();
  };
  window.restoreItem = (k, id) => { Store.restore(k, id); Sync.schedule(); };
  window.backup = () => downloadBlob(new Blob([Store.exportJSON()], { type: 'application/json' }), `${APP}_backup_${today()}.json`);
  window.restoreBackup = input => {
    const f = input.files[0]; if (!f) return;
    f.text().then(t => { const n = Store.importJSON(t); Sync.schedule(); alert(`Restored ${n} items.`); })
      .catch(e => alert('Could not restore: ' + e.message)).finally(() => { input.value = ''; });
  };
  window.logoutFlow = async (expired) => {
    const n = Store.dirtyCount();
    const msg = expired ? 'Your login has expired. Log in again?' :
      `Log out? Your data stays safe in the cloud.${n ? `\n\nWARNING: ${n} change(s) are not uploaded yet and will be lost. Get internet first.` : ''}`;
    if (!confirm(msg)) return;
    await Sync.signOut(); ui.screen = 'login'; render();
  };

  /* ---------- GRAPHS ---------- */
  const G = { mode: 'day', sel: null };
  function monthRange(i) {
    const ms = months(), m = ms[i], nx = ms[i + 1];
    let end = nx ? addDays(nx.start_date, -1) : (() => { const d = toDate(m.start_date); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); })();
    if (end > today()) end = today();
    if (end < m.start_date) end = m.start_date;
    return [m.start_date, end];
  }
  function dayTotals() { const o = {}; for (const e of exps()) o[e.spent_on] = (o[e.spent_on] || 0) + e.amount; return o; }
  function rangeSum(map, a, b) { let t = 0; for (let d = a; d <= b; d = addDays(d, 1)) t += map[d] || 0; return r2(t); }
  const spentRange = (a, b, cid) => sum(exps().filter(e => e.spent_on >= a && e.spent_on <= b && (cid == null || e.category_id === cid)));
  function niceMax(v) { if (v <= 0) return 10; const p = Math.pow(10, Math.floor(Math.log10(v))); for (const k of [1, 2, 2.5, 5, 10]) if (k * p >= v) return k * p; }
  const fmtShort = v => '€' + Math.round(v);

  function barSvg(items, series, ref) {
    const W = 330, H = 190, L = 34, B = 22, T = 14, pw = W - L - 4, ph = H - B - T;
    const max = niceMax(Math.max(ref || 0, ...items.flatMap(i => i.vals)));
    const y = v => T + ph - v / max * ph, slot = pw / Math.max(1, items.length), ns = series.length;
    const bw = Math.max(2, Math.min(26, (slot - 2) / ns - 2));
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart">`;
    for (const g of [0, .5, 1]) { const yy = y(max * g); s += `<line class="grid" x1="${L}" x2="${W}" y1="${yy}" y2="${yy}"/><text x="${L - 5}" y="${yy + 3}" text-anchor="end">${fmtShort(max * g)}</text>`; }
    const every = Math.ceil(items.length / 7);
    items.forEach((it, i) => {
      const x0 = L + i * slot, gw = ns * bw + (ns - 1) * 2, gx = x0 + (slot - gw) / 2, dim = G.sel != null && G.sel !== i;
      it.vals.forEach((v, k) => {
        if (v <= 0) return; const x = gx + k * (bw + 2), yt = y(v), h = T + ph - yt, r = Math.min(4, bw / 2, h);
        s += `<path class="bar ${dim ? 'dim' : ''}" fill="${series[k].color}" d="M${x},${T + ph}V${yt + r}Q${x},${yt} ${x + r},${yt}H${x + bw - r}Q${x + bw},${yt} ${x + bw},${yt + r}V${T + ph}Z"/>`;
      });
      if (i % every === 0 || items.length <= 7) s += `<text x="${x0 + slot / 2}" y="${H - 6}" text-anchor="middle">${esc(it.label)}</text>`;
      s += `<rect class="hit" data-i="${i}" x="${x0}" y="${T}" width="${slot}" height="${ph + B}"/>`;
    });
    if (ref) { const yy = y(ref); s += `<line class="refl" x1="${L}" x2="${W}" y1="${yy}" y2="${yy}"/><text class="lbl" x="${W}" y="${yy - 4}" text-anchor="end">allowance ${fmtShort(ref)}</text>`; }
    return s + `<line stroke="var(--muted)" x1="${L}" x2="${W}" y1="${T + ph}" y2="${T + ph}"/></svg>`;
  }

  function lineSvg(days, series) {
    const W = 330, H = 190, L = 38, B = 22, T = 10, pw = W - L - 40, ph = H - B - T, n = days.length;
    const max = niceMax(Math.max(...series.flatMap(s => s.vals)));
    const x = i => L + (n < 2 ? pw / 2 : i / (n - 1) * pw), y = v => T + ph - v / max * ph;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">`;
    for (const g of [0, .5, 1]) { const yy = y(max * g); s += `<line class="grid" x1="${L}" x2="${L + pw}" y1="${yy}" y2="${yy}"/><text x="${L - 5}" y="${yy + 3}" text-anchor="end">${fmtShort(max * g)}</text>`; }
    days.forEach((d, i) => { if (d.slice(8) === '01' || i === 0) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${toDate(d).toLocaleDateString('en-GB', { month: 'short' })}</text>`; });
    const a = series[0].vals, b = series[1].vals;
    s += `<path fill="var(--s2)" opacity=".10" d="M${a.map((v, i) => `${x(i)},${y(v)}`).join('L')}L${b.map((v, i) => `${x(i)},${y(v)}`).reverse().join('L')}Z"/>`;
    const ly = series.map(sr => y(sr.vals[n - 1]) + 4);
    if (Math.abs(ly[0] - ly[1]) < 13) { const mid = (ly[0] + ly[1]) / 2, up = ly[0] <= ly[1] ? 0 : 1; ly[up] = mid - 6.5; ly[1 - up] = mid + 6.5; }
    series.forEach((sr, k) => {
      s += `<path fill="none" stroke="${sr.color}" stroke-width="2" stroke-linejoin="round" d="M${sr.vals.map((v, i) => `${x(i)},${y(v)}`).join('L')}"/>`;
      s += `<text class="lbl" x="${x(n - 1) + 5}" y="${ly[k]}">${fmtShort(sr.vals[n - 1])}</text>`;
    });
    s += `<line id="xh" stroke="var(--muted)" y1="${T}" y2="${T + ph}" x1="0" x2="0" style="display:none"/>`;
    s += `<line stroke="var(--muted)" x1="${L}" x2="${L + pw}" y1="${T + ph}" y2="${T + ph}"/>`;
    s += `<rect class="hit" id="lhit" x="${L - 6}" y="${T}" width="${pw + 12}" height="${ph}"/></svg>`;
    return { svg: s, x, L, pw, n, W };
  }

  function graphData() {
    const md = G.mode, map = dayTotals(), s = settings();
    if (md === 'day') {
      const i = curIndex(); if (i < 0) return null;
      const [a, b] = monthRange(i), items = [];
      for (let d = a; d <= b; d = addDays(d, 1)) items.push({ label: String(+d.slice(8)), vals: [r2(map[d] || 0)], range: [d, d], title: fmtDate(d) });
      return { items, series: [{ name: 'Spent', color: 'var(--s1)' }], avgLbl: 'per day', title: cur().name };
    }
    if (md === 'week') {
      const all = exps(); if (!all.length) return null;
      const first = all.reduce((m, e) => e.spent_on < m ? e.spent_on : m, today());
      const d0 = toDate(first); d0.setDate(d0.getDate() - ((d0.getDay() + 6) % 7));
      const items = [];
      for (let w = iso(d0); w <= today(); w = addDays(w, 7)) {
        let e = addDays(w, 6); if (e > today()) e = today();
        items.push({ label: short(w), vals: [rangeSum(map, w, e)], range: [w, e], title: 'Week of ' + short(w) });
      }
      return { items: items.slice(-26), series: [{ name: 'Spent', color: 'var(--s1)' }], ref: s.allowance_every !== 'month' ? s.allowance_amount : 0, avgLbl: 'per week', title: 'All weeks' };
    }
    const ms = months(); if (!ms.length) return null;
    const items = ms.map((m, i) => ({ label: m.name.split(' ')[0].slice(0, 3), vals: [spentIn(m.id), gotIn(m.id)], range: monthRange(i), mid: m.id, title: m.name }));
    return { items: items.slice(-12), series: [{ name: 'Spent', color: 'var(--s1)' }, { name: 'Received', color: 'var(--s2)' }], avgLbl: 'per month', title: 'All months' };
  }

  function vGraphs() {
    const seg = ['day', 'week', 'month', 'ytd'].map(k => `<button class="${G.mode === k ? 'on' : ''}" onclick="gMode('${k}')">${{ day: 'Day', week: 'Week', month: 'Month', ytd: 'Year' }[k]}</button>`).join('');
    let body = '', stats = '', range = null, tbl = '', catFilter = null;
    if (G.mode === 'ytd') {
      const yr = today().slice(0, 4) + '-01-01', all = [...exps().map(e => e.spent_on), ...incs().map(e => e.received_on)];
      if (all.length) {
        const earliest = all.reduce((m, d) => d < m ? d : m, today()), start = earliest > yr ? earliest : yr;
        const map = dayTotals(), got = {}; incs().forEach(e => { got[e.received_on] = (got[e.received_on] || 0) + e.amount; });
        const days = []; for (let d = start; d <= today(); d = addDays(d, 1)) days.push(d);
        let cs = 0, cr = 0; const sp = [], rc = [];
        for (const d of days) { cs += map[d] || 0; cr += got[d] || 0; sp.push(r2(cs)); rc.push(r2(cr)); }
        const ser = [{ name: 'Received', color: 'var(--s2)', vals: rc }, { name: 'Spent', color: 'var(--s1)', vals: sp }];
        const Lg = lineSvg(days, ser); G.line = { days, ser, geo: Lg };
        stats = `<div><small>Spent this year (since ${short(start)})</small><b>${eur(cs)}</b></div><div><small>Left over</small><b>${eur(cr - cs)}</b></div>`;
        body = `<div class="legend">${ser.map(s => `<span><i class="ln" style="background:${s.color}"></i>${s.name} (running total)</span>`).join('')}</div>
          <div class="chartbox" id="cb">${Lg.svg}<div class="tip" id="tip"></div></div>`;
        range = [start, today()];
        tbl = months().map((m, i) => `<tr><td>${esc(m.name)}</td><td class="n">${eur(spentIn(m.id))}</td><td class="n">${eur(gotIn(m.id))}</td></tr>`).join('');
      }
    } else {
      const D = graphData();
      if (D && D.items.length) {
        G.items = D.items; G.series = D.series;
        const tot = r2(D.items.reduce((t, i) => t + i.vals[0], 0)), avg = tot / Math.max(1, D.items.length);
        const si = G.sel != null ? D.items[G.sel] : null;
        stats = si ? `<div><small>${esc(si.title)}</small><b>${eur(si.vals[0])}</b></div><div><small>Average ${D.avgLbl}</small><b>${eur(avg)}</b></div>`
          : `<div><small>Total · ${esc(D.title)}</small><b>${eur(tot)}</b></div><div><small>Average ${D.avgLbl}</small><b>${eur(avg)}</b></div>`;
        body = `${D.series.length > 1 ? `<div class="legend">${D.series.map(s => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('')}</div>` : ''}
          <div class="chartbox" id="cb">${barSvg(D.items, D.series, D.ref)}<div class="tip" id="tip"></div></div>
          <p class="note" style="margin:6px 2px 0">${si ? 'Tap the bar again to see everything.' : 'Tap a bar to see where that money went.'}</p>`;
        range = si ? si.range : [D.items[0].range[0], D.items[D.items.length - 1].range[1]];
        if (G.mode === 'month') catFilter = si ? [si.mid] : D.items.map(i => i.mid);
        if (G.mode === 'day' && !si) catFilter = [cur().id];
        tbl = D.items.filter(i => i.vals.some(v => v)).map(i => `<tr><td>${esc(i.title)}</td>${i.vals.map(v => `<td class="n">${eur(v)}</td>`).join('')}</tr>`).join('');
      }
    }
    if (!range) return header('Graphs', G.mode === 'day') + `<div class="seg">${seg}</div><div class="card empty">Add some expenses to see graphs.</div>`;
    // "where it went": per month when looking at months, otherwise by date range
    const per = c => catFilter ? sum(exps().filter(e => catFilter.includes(e.month_id) && e.category_id === c.id)) : spentRange(range[0], range[1], c.id);
    const list = cats(true).map(c => ({ c, v: per(c) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    const cmax = Math.max(1, ...list.map(x => x.v));
    return header('Graphs', G.mode === 'day') + `
      <div class="seg">${seg}</div>
      <div class="stats">${stats}</div>
      <div class="card">${body}
        <details class="tbl"><summary>Show as numbers</summary><table>${tbl}</table></details></div>
      <h2>Where it went · ${short(range[0])}${range[0] !== range[1] ? ' – ' + short(range[1]) : ''}</h2>
      <div class="card" style="padding:8px 14px">${list.length ? list.map(x => `<div class="hb"><span class="n">${esc(icon(x.c))} ${esc(x.c.name)}</span>
        <span class="t"><i style="width:${x.v / cmax * 100}%"></i></span><span class="v">${eur(x.v)}</span></div>`).join('') : '<div class="empty">Nothing spent here.</div>'}</div>`;
  }
  window.gMode = k => { G.mode = k; G.sel = null; render(); };

  function wireGraphs() {
    const cb = $('cb'); if (!cb) return; const tip = $('tip');
    const place = (ev, node) => {
      tip.replaceChildren(node); tip.style.display = 'block'; const r = cb.getBoundingClientRect();
      let x = ev.clientX - r.left + 12; if (x + tip.offsetWidth > r.width) x = ev.clientX - r.left - tip.offsetWidth - 12;
      tip.style.left = Math.max(0, x) + 'px'; tip.style.top = '0px';
    };
    const tipNode = (title, rows) => {
      const f = document.createElement('div'), t = document.createElement('small'); t.textContent = title; f.appendChild(t);
      rows.forEach(([color, val, name]) => {
        const d = document.createElement('div'), k = document.createElement('span'), b = document.createElement('b');
        k.className = 'k'; k.style.background = color; b.textContent = val; d.append(k, b, ' ' + name); f.appendChild(d);
      });
      return f;
    };
    if (G.mode === 'ytd') {
      const hit = $('lhit'), xh = $('xh'), g = G.line.geo, svg = cb.querySelector('svg');
      const mv = ev => {
        const r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) / r.width * g.W;
        const i = Math.max(0, Math.min(g.n - 1, Math.round((sx - g.L) / g.pw * (g.n - 1))));
        xh.setAttribute('x1', g.x(i)); xh.setAttribute('x2', g.x(i)); xh.style.display = '';
        place(ev, tipNode(fmtDate(G.line.days[i]), G.line.ser.map(s => [s.color, eur(s.vals[i]), s.name])));
      };
      hit.addEventListener('pointermove', mv); hit.addEventListener('pointerdown', mv);
      hit.addEventListener('pointerleave', () => { tip.style.display = 'none'; xh.style.display = 'none'; });
      return;
    }
    cb.querySelectorAll('.hit').forEach(h => {
      const i = +h.dataset.i, it = G.items[i];
      h.addEventListener('pointermove', ev => place(ev, tipNode(it.title, it.vals.map((v, k) => [G.series[k].color, eur(v), G.series[k].name]))));
      h.addEventListener('pointerleave', () => { tip.style.display = 'none'; });
      h.addEventListener('click', () => { G.sel = G.sel === i ? null : i; render(); });
    });
  }

  /* ---------- sheets: add expense / income ---------- */
  let pick = null, editing = null;
  window.openAdd = id => {
    const m = cur(); if (!m) return;
    editing = id ? Store.get('expenses', id) : null;
    pick = editing ? editing.category_id : null;
    const cs = cats(true).filter(c => !c.hidden || (editing && c.id === editing.category_id));
    const ms = months();
    $('sheet').innerHTML = `<h3>${editing ? 'Edit expense' : 'New expense'}</h3>
      <div class="amount-in">€<input id="amt" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${editing ? xl(editing.amount) : ''}" oninput="chk()"></div>
      <div class="chips">${cs.map(c => `<button class="chip ${pick === c.id ? 'on' : ''}" data-id="${c.id}" onclick="pickCat(this)">${esc(icon(c))} ${esc(c.name)}</button>`).join('')}</div>
      <div class="row2"><div class="field"><label>Date</label><input id="dt" type="date" value="${editing ? editing.spent_on : today()}" onchange="autoMonth()"></div>
      <div class="field"><label>Month</label><select id="mo">${ms.map(x => `<option value="${x.id}" ${(editing ? editing.month_id : defMonth(m).id) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div></div>
      <div class="field"><label>Note (optional)</label><input id="nt" maxlength="120" placeholder="e.g. Albert Heijn" value="${editing ? esc(editing.note) : ''}"></div>
      <div class="err-msg" id="err"></div>
      <button class="primary" id="save" disabled onclick="saveExp()">Save</button>
      <button class="ghost" onclick="closeSheet()">Cancel</button>`;
    openSheet(); if (!editing) setTimeout(() => $('amt').focus(), 60); chk();
  };
  // in week view the month follows the date; in month view it's the month you're looking at
  const defMonth = m => (ui.view === 'week' && ui.tab === 'month' && monthForDate(today())) || m;
  window.autoMonth = () => { const m = monthForDate($('dt').value || today()); if (m) $('mo').value = m.id; };
  window.pickCat = el => { pick = el.dataset.id; document.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === el)); chk(); };
  window.chk = () => {
    const b = $('save'); if (!b) return; const v = parse($('amt').value);
    $('err').textContent = v > 100000 ? 'That amount looks too big.' : '';
    b.disabled = !(v > 0 && v <= 100000 && pick);
  };
  window.saveExp = () => {
    const row = { amount: parse($('amt').value), category_id: pick, spent_on: $('dt').value || today(), month_id: $('mo').value, note: $('nt').value.trim(), deleted_at: null };
    if (editing) save('expenses', { id: editing.id, ...row }); else save('expenses', { ...row, created: Date.now() });
    if (row.month_id !== cur().id) ui.monthId = row.month_id;
    if (ui.view === 'week') ui.weekStart = weekOf(row.spent_on);
    closeSheet(); render();
  };
  window.openIncome = id => {
    const m = cur(); if (!m) return;
    const ed = id ? Store.get('income', id) : null, s = settings(), ms = months();
    $('sheet').innerHTML = `<h3>${ed ? 'Edit received money' : 'Received money'}</h3>
      <div class="amount-in">€<input id="amt" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${xl(ed ? ed.amount : s.allowance_amount)}"></div>
      <div class="row2"><div class="field"><label>Date</label><input id="dt" type="date" value="${ed ? ed.received_on : today()}" onchange="autoMonth()"></div>
      <div class="field"><label>Month</label><select id="mo">${ms.map(x => `<option value="${x.id}" ${(ed ? ed.month_id : defMonth(m).id) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div></div>
      <div class="field"><label>Note (optional)</label><input id="nt" maxlength="120" placeholder="e.g. extra for books" value="${ed ? esc(ed.note) : ''}"></div>
      <div class="err-msg" id="err"></div>
      <button class="primary" onclick="saveInc('${ed ? ed.id : ''}')">Save</button>
      <button class="ghost" onclick="closeSheet()">Cancel</button>`;
    openSheet();
  };
  window.saveInc = id => {
    const v = parse($('amt').value);
    if (!(v > 0 && v <= 100000)) { $('err').textContent = 'Enter an amount.'; return; }
    const row = { amount: v, received_on: $('dt').value || today(), month_id: $('mo').value, note: $('nt').value.trim(), deleted_at: null };
    save('income', id ? { id, ...row } : row);
    closeSheet(); render();
  };
  function openSheet() { $('veil').classList.add('open'); }
  window.closeSheet = () => $('veil').classList.remove('open');

  /* ---------- delete + undo ---------- */
  let last = null, tt;
  window.del = (t, id) => {
    Store.remove(t, id); Sync.schedule(); last = { t, id };
    $('toastMsg').textContent = 'Moved to bin'; $('toast').classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('show'), 5000);
  };
  window.undo = () => { if (!last) return; Store.restore(last.t, last.id); Sync.schedule(); last = null; $('toast').classList.remove('show'); };

  /* ---------- login ---------- */
  function vLogin() {
    return `<div class="login"><img class="logo" src="icons/icon-192.png" alt="">
      <h1>${APP}</h1><p>Your expenses, on your phone.</p>
      <form onsubmit="event.preventDefault();login()">
        <div class="field"><label for="em">Email</label><input id="em" name="email" type="email" autocomplete="username" inputmode="email"></div>
        <div class="field"><label for="pw">Password</label>
          <div class="pwbox"><input id="pw" name="password" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false">
          <button type="button" class="eye" id="eye" aria-label="Show password" onclick="togglePw()">👁</button></div></div>
        <div class="err-msg" id="lerr"></div>
        <button class="primary" id="lbtn" type="submit">Log in</button>
      </form>
      <p class="note">You only need to log in once on each phone.</p></div>`;
  }
  window.togglePw = () => {
    const p = $('pw'), show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    $('eye').textContent = show ? '🙈' : '👁';
    $('eye').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  };
  window.login = async () => {
    const em = $('em').value.trim().toLowerCase(), pw = $('pw').value, btn = $('lbtn');
    if (!/^\S+@\S+\.\S+$/.test(em) || !pw) { $('lerr').textContent = 'Fill in your email and password.'; return; }
    if (!navigator.onLine) { $('lerr').textContent = 'You need internet to log in the first time.'; return; }
    btn.disabled = true; btn.textContent = 'Logging in…';
    try {
      const u = await Sync.signIn(em, pw);
      if (Store.db().owner && Store.db().owner !== u.id) Store.reset(u.id);
      ui.screen = 'app'; render(); Sync.syncNow();
    } catch (e) {
      $('lerr').textContent = /invalid|credentials/i.test(e.message) ? 'Wrong email or password.' : /fetch|network/i.test(e.message) ? 'Cannot reach the cloud. Check your internet.' : e.message;
      btn.disabled = false; btn.textContent = 'Log in';
    }
  };

  /* ---------- render ---------- */
  function vLoading() {
    return `<div class="login"><img class="logo" src="icons/icon-192.png" alt=""><h1>${APP}</h1>
      <p>${navigator.onLine ? 'Loading your data…' : 'Connect to the internet once to load your data.'}</p></div>`;
  }
  function render() {
    const nav = $('nav'), fab = $('fab');
    if (ui.screen === 'login') { $('view').innerHTML = vLogin(); nav.hidden = true; fab.hidden = true; return; }
    if (!Store.hasRows('categories')) { $('view').innerHTML = vLoading(); nav.hidden = true; fab.hidden = true; return; }
    nav.hidden = false; fab.hidden = ui.tab !== 'month';
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
    const mb = document.querySelector('nav button[data-tab="month"]');
    if (mb) mb.innerHTML = ui.view === 'week' ? '<span>🗓</span>Week' : '<span>📅</span>Month';
    const v = { month: vMonth, graphs: vGraphs, income: vIncome, export: vExport, settings: vSettings }[ui.tab];
    // keep focus/scroll stable when re-rendering because of a background sync
    const y = scrollY;
    $('view').innerHTML = syncChip() + v();
    scrollTo(0, y);
    if (ui.tab === 'graphs') wireGraphs();
  }
  window.$ = $; window.ui = ui;
  Store.onChange(() => { if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest('#view input')) render(); });
  Sync.onState(() => { if (ui.screen === 'app') { const el = document.querySelector('.sync'); if (el) el.outerHTML = syncChip(); else render(); } });

  async function boot() {
    if (!Sync.enabled) { ensureDefaults(); ui.screen = 'app'; render(); return; }
    render();
    const u = await Sync.init(() => { ensureDefaults(); render(); });
    if (u) { ui.screen = 'app'; render(); Sync.syncNow(); }
    else { ui.screen = 'login'; render(); }
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
  }
  boot();
})();
