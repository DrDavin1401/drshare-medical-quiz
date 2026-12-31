// Static mode (GitHub Pages): there is no server. The site is plain files.
// Logins and paid subjects are opened in the browser with the person's own password (PBKDF2 + AES-GCM).
(() => {
  if (!window.MQ_STATIC) return;
  const SES = 'mq_static_session', REQ = 'mq_myreq';
  const b2u = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }; // plain loop: 25x faster than Uint8Array.from(.., fn) on the 15 MB question file
  const err = (m, status, extra) => Object.assign(new Error(m), { status }, extra);
  const okExp = e => e === 'never' || (typeof e === 'string' && Date.parse(e) > Date.now());
  const json = (k, d) => { try { return JSON.parse(MQ.store.get(k) || 'null') ?? d; } catch { return d; } };
  let siteCache = null;

  async function load(p) {
    let r;
    try { r = await fetch(p, { cache: 'no-cache' }); } catch { throw err('No internet connection.', 0, { offline: true }); }
    if (!r.ok) throw err('Could not load the app data. Please try again.', r.status);
    return r.json();
  }
  async function site() { if (!siteCache) { siteCache = await load('data/site.json'); MQ.imgExt = siteCache.imgExt || {}; } return siteCache; }
  MQ.imgUrl = id => 'img/' + id + '.' + ((MQ.imgExt || {})[id] || 'jpg');
  MQ.staticLogout = () => MQ.store.del(SES);
  MQ.staticGuest = () => { MQ.store.set(SES, JSON.stringify({ u: 'guest', name: 'Guest', guest: true, exp: {}, keys: {} })); MQ.setToken('static'); };

  const sess = () => json(SES, null);
  const progKey = u => 'mq_prog_' + u;
  const prog = u => json(progKey(u), { subjects: {}, log: [] });
  const access = (s, ses) => s.level === 'open' || (!!ses && !ses.guest && !!ses.keys[s.id] && okExp(ses.exp[s.id]));
  const faccess = (f, ses) => f.level === 'open' || (!!ses && !ses.guest && !!ses.keys['f-' + f.id] && okExp(ses.exp['f-' + f.id]));
  // An account with an end date (a bought year) cannot sign in, or stay signed in, after it.
  const endedMsg = end => `គណនីផុតកំណត់ហើយ · This account ended on ${MQ.fmtDate(end)}.` + (window.MQ_STORE ? '' : ' To renew, press “Buy access”.');
  // Returns an address the browser can open or download. Open files are plain links; locked files are decrypted here with the person's key.
  MQ.fileUrl = async f => {
    if (f.level === 'open') return new URL('files/' + f.id + '.' + f.ext, location.href).href;
    const ses = sess(); if (!ses || ses.guest) throw err('Please sign in first.', 401);
    if (!faccess(f, ses)) throw err(window.MQ_STORE ? 'This file is not included in your account.' : 'This file is for Premium students. Open your Account to get Premium.', 403);
    let r; try { r = await fetch('files/' + f.id + '.enc'); } catch { throw err('No internet connection.', 0, { offline: true }); }
    if (!r.ok) throw err('Could not load the file. Please try again.', r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, await key(b2u(ses.keys['f-' + f.id]), 'aes'), buf.slice(12));
      return URL.createObjectURL(new Blob([plain], { type: f.mime || 'application/octet-stream' }));
    } catch { throw err('This file was updated. Please sign out and sign in again.', 403); }
  };
  const pubUser = ses => ({ username: ses.u, name: ses.name, role: ses.guest ? 'guest' : 'student', contact: '', end: ses.end || '', access: { all: null, subjects: ses.exp || {} } });
  const summary = doc => { const out = {}; for (const [sid, s] of Object.entries(doc.subjects || {})) { const hs = Object.values(s.h || {}); out[sid] = { seen: hs.length, correct: hs.filter(h => !h[2]).length, missed: hs.filter(h => h[2]).length }; } return out; };

  /* Device limit: the host's small counter service (a Google web app) remembers which devices use each account.
     A plain-text POST is sent, so the browser makes no pre-flight request. Each device has a random id kept on that device only. */
  const DEVK = 'mq_device_id'; let devChecked = 0, lostWhy = '';
  const devId = () => { let d = MQ.store.get(DEVK); if (!/^[a-f0-9]{32}$/.test(d || '')) { d = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); MQ.store.set(DEVK, d); } return d; };
  const devLabel = () => { const ua = navigator.userAgent || '', os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone/iPad' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Other',
    br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'; return os + ' - ' + br; };
  /* Place: the approximate city of this internet connection, for the host's sign-in map. No GPS and no permission box:
     a free lookup service answers from the connection's address; only the city, country and a rounded position are sent on. */
  const PLACEK = 'mq_place';
  async function place(fresh) {
    const saved = json(PLACEK, null);
    if (!fresh && saved && Date.now() - saved.at < 6 * 3600000) return saved.v;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
    try {
      const j = await (await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: ctl.signal, referrerPolicy: 'no-referrer' })).json();
      const la = Math.round(parseFloat(j.latitude) * 10) / 10, lo = Math.round(parseFloat(j.longitude) * 10) / 10;
      if (!isFinite(la) || !isFinite(lo)) return null;
      const v = { p: [j.city, j.country].filter(Boolean).join(', ').slice(0, 60), la, lo };
      MQ.store.set(PLACEK, JSON.stringify({ at: Date.now(), v })); return v;
    } catch { return null; } // no answer: sign-in goes on without a place
    finally { clearTimeout(t); }
  }
  async function devCall(url, a, ses, ms) {
    const where = await place(a === 'reg');
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 20000);
    try { const r = await fetch(url, { method: 'POST', body: JSON.stringify({ a, u: ses.u, d: devId(), k: ses.dk, n: devLabel(), ...where }), signal: ctl.signal }); return await r.json(); }
    finally { clearTimeout(t); }
  }
  /* Is this device still allowed? Signs out (401) when a newer device or the host removed it. `maxAge` = how old the last good answer may be.
     With the counter out of reach the app keeps working; `strict` (opening a quiz) refuses once that has lasted a whole day. */
  const GRACE = 24 * 3600000, okKey = u => 'mq_devok_' + u;
  function forget(u) { MQ.store.del(SES); try { Object.keys(localStorage).filter(k => k.startsWith('mq_cache_' + u + '_')).forEach(k => localStorage.removeItem(k)); } catch {} }
  async function devCheck(ses, st, maxAge, strict) {
    if (ses.guest || !st.deviceUrl) return;
    if (!ses.dk) { MQ.store.del(SES); throw err('Please sign in again to continue.', 401); }
    if (Date.now() - devChecked <= maxAge) return;
    let r = null; try { r = await devCall(st.deviceUrl, 'chk', ses, 8000); } catch { /* offline or out of reach */ }
    if (r && r.ok === false && r.error === 'removed') { forget(ses.u); lostWhy = 'This device was signed out: the account was used on another device, or the host reset it. Please sign in again.'; throw err(lostWhy, 401); }
    if (r && r.ok === true) { devChecked = Date.now(); MQ.store.set(okKey(ses.u), String(devChecked)); return; }
    if (strict && Date.now() - (+MQ.store.get(okKey(ses.u)) || 0) > GRACE) throw err('Please connect to the internet, so this device can be checked. Then open the quiz again.', 403);
  }
  MQ.deviceCheck = async maxAge => { const ses = sess(); if (!ses) throw err(lostWhy || 'Please sign in again.', 401); await devCheck(ses, await site(), maxAge === undefined ? 120000 : maxAge); };

  async function key(raw, usage) { return crypto.subtle.importKey('raw', raw, usage === 'kdf' ? 'PBKDF2' : 'AES-GCM', false, usage === 'kdf' ? ['deriveKey', 'deriveBits'] : ['decrypt']); }
  // Accounts named after a person are listed by a fingerprint ("h") of the username, the others by the username itself ("u").
  async function findAccount(un) {
    const list = await load('data/accounts.json');
    const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mq-user:' + un))), b => b.toString(16).padStart(2, '0')).join('');
    return list.find(a => a.u === un || a.h === h);
  }
  async function login(b) {
    const un = String(b.username || '').trim().toLowerCase(), pw = String(b.password || '');
    if (!un || !pw) throw err('Type your username and password.', 400);
    const rec = await findAccount(un);
    const wrong = () => err('Wrong username or password.', 401);
    if (!rec) { await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new Uint8Array(16), iterations: 150000, hash: 'SHA-256' }, await key(new TextEncoder().encode(pw), 'kdf'), 256); throw wrong(); }
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b2u(rec.salt), iterations: rec.iter, hash: 'SHA-256' }, await key(new TextEncoder().encode(pw), 'kdf'), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b2u(rec.iv) }, k, b2u(rec.data)); } catch { throw wrong(); }
    const p = JSON.parse(new TextDecoder().decode(plain));
    if (p.end && !okExp(p.end)) throw err(endedMsg(p.end), 403); // said only after the right password
    const ses = { u: un, name: p.name, exp: p.exp || {}, keys: p.keys || {}, end: p.end || '', made: p.made, rev: rec.rev, dk: p.dk || '' };
    const st = await site();
    if (st.deviceUrl) { // device limit: this device must be allowed to use the account before the sign-in is kept
      if (!ses.dk) throw err('The device check is not ready for this account yet. Please ask the host.', 403);
      let r; try { r = await devCall(st.deviceUrl, 'reg', ses); } catch { throw err('Could not check your devices. Please check your internet and try again.', 503); }
      if (!r || r.ok !== true) {
        if (r && r.error === 'limit') throw err(`This account is already used on ${r.max || 3} devices, the most allowed. Sign in on one of those devices, or ask the host to reset your devices.`, 403);
        throw err('Could not check your devices. Please try again in a moment.', 503);
      }
      devChecked = Date.now(); lostWhy = ''; MQ.store.set(okKey(un), String(devChecked));
    }
    MQ.store.set(SES, JSON.stringify(ses));
    return { token: 'static', user: pubUser(ses) };
  }
  async function me() {
    const ses = sess(); if (!ses) throw err('Please sign in.', 401);
    if (ses.end && !okExp(ses.end)) { MQ.store.del(SES); throw err(endedMsg(ses.end), 401); } // also works offline
    if (!ses.guest) { // has the host changed this account since the person signed in?
      try {
        const rec = await findAccount(ses.u);
        if (!rec || rec.rev !== ses.rev) { MQ.store.del(SES); throw err(rec ? 'Your access was updated. Please sign in again.' : 'This account is no longer active.', 401); }
      } catch (e) { if (e.status === 401) throw e; /* offline: keep going with the saved copy */ }
    }
    const st = await site();
    await devCheck(ses, st, 120000); // device limit: still allowed on this device?
    const doc = prog(ses.u);
    const subjects = st.subjects.map(s => ({ ...s, published: true, access: access(s, ses) }));
    const reqs = json(REQ + '_' + ses.u, []).map(r => ({ t: r.t, items: r.items, amount: r.amount, currency: st.currency,
      status: (r.items === 'all' ? subjects.filter(s => s.level === 'paid') : subjects.filter(s => r.items.includes(s.id))).every(s => s.access) ? 'approved' : 'pending' }));
    const files = (st.files || []).map(f => ({ ...f, access: faccess(f, ses) }));
    return { user: pubUser(ses), subjects, files, progress: summary(doc), log: (doc.log || []).slice(0, 15), dash: { log: doc.log || [], topics: doc.topics || {} }, payments: reqs };
  }
  // gzip -> bytes. Uses the browser's own unpacker; old browsers without it load js/inflate.js (small, only when needed).
  async function gunzip(buf, size) {
    if (typeof DecompressionStream === 'function' && typeof Blob === 'function' && Blob.prototype.stream) {
      try { return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); } catch { /* fall through to the small unpacker */ }
    }
    if (!window.MQ_inflate) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/inflate.js'; s.onload = ok; s.onerror = () => no(err('No internet connection.', 0, { offline: true })); document.head.appendChild(s); });
    return window.MQ_inflate(new Uint8Array(buf), size);
  }
  async function subject(id) {
    const ses = sess(); if (!ses) throw err('Please sign in.', 401);
    const st = await site(), s = st.subjects.find(x => x.id === id);
    if (!s) throw err('Subject not found.', 404);
    if (!access(s, ses)) throw err('You do not have access to this subject yet.', 403);
    // every opening of a locked quiz asks the counter, while the questions download; a refusal wins over everything else
    const [dev, got] = await Promise.allSettled([s.level === 'open' ? null : devCheck(ses, st, 0, true), load(`data/s/${id}.json`)]);
    if (dev.status === 'rejected') throw dev.reason;
    if (got.status === 'rejected') throw got.reason;
    const f = got.value;
    let questions;
    if (f.open) questions = f.questions;
    else {
      let plain;
      try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b2u(f.iv) }, await key(b2u(ses.keys[id]), 'aes'), b2u(f.data)); }
      catch { throw err('This subject was updated. Please sign out and sign in again.', 403); }
      try { questions = JSON.parse(new TextDecoder().decode(f.z === 'gzip' ? await gunzip(plain, f.n) : plain)).questions; }
      catch (e) { if (e && e.offline) throw e; throw err('Could not open this subject. Please reload the page and try again.', 500); }
    }
    return { subject: s, questions, history: (prog(ses.u).subjects[id] || {}).h || {} };
  }
  function progress(b) {
    const ses = sess(); if (!ses) throw err('Please sign in.', 401);
    const doc = prog(ses.u), sub = (doc.subjects[b.sid] = doc.subjects[b.sid] || { h: {} }); let ok = 0;
    for (const r of b.results || []) { const h = sub.h[r.id] || [0, 0, 0]; h[0]++; if (r.ok) { h[1]++; h[2] = 0; ok++; } else h[2] = 1; sub.h[r.id] = h; }
    const entry = { t: new Date().toISOString(), sid: b.sid, mode: b.mode, ok, total: (b.results || []).length };
    if (b.exam && typeof b.exam === 'object') entry.exam = { n: Math.max(0, Math.round(+b.exam.n || 0)), pass: !!b.exam.pass };
    doc.log = [entry, ...(doc.log || [])].slice(0, 300);
    if (b.topics && typeof b.topics === 'object') { // running score per topic for the progress page: [right, answered]
      const all = (doc.topics = doc.topics || {}), mine = (all[b.sid] = all[b.sid] || {});
      for (const [name, v] of Object.entries(b.topics).slice(0, 60)) { const c = (mine[String(name).slice(0, 60)] = mine[String(name).slice(0, 60)] || [0, 0]); c[0] += Math.max(0, Math.round(+v[0] || 0)); c[1] += Math.max(0, Math.round(+v[1] || 0)); }
    }
    MQ.store.set(progKey(ses.u), JSON.stringify(doc)); sendActivity(ses, entry, b.exam); return { ok: true };
  }
  /* Activity: when the host has the Google counter, each finished quiz is reported (username, quiz, score) so the admin console can show who practises.
     A failed send (offline) waits in a small queue and goes out with the next one. Guests are never reported. */
  const ACTQ = 'mq_actq';
  function sendActivity(ses, entry, exam) {
    if (ses.guest || !ses.dk || !siteCache || !siteCache.deviceUrl) return;
    const sub = (siteCache.subjects || []).find(s => s.id === entry.sid);
    let q = []; try { q = JSON.parse(MQ.store.get(ACTQ) || '[]'); } catch {}
    q.push({ u: ses.u, k: ses.dk, q: sub ? sub.name : entry.sid, m: entry.mode, ok: entry.ok, n: entry.total, t: entry.t, p: exam && typeof exam === 'object' ? !!exam.pass : null });
    q = q.slice(-40); MQ.store.set(ACTQ, JSON.stringify(q));
    (async () => {
      const left = [];
      for (const rec of q) {
        if (rec.u !== ses.u) { left.push(rec); continue; } // another account's report waits for that account (its key is needed)
        try { const r = await actCall(siteCache.deviceUrl, rec); if (!r || (r.ok !== true && r.error !== 'proof' && r.error !== 'bad')) left.push(rec); } catch { left.push(rec); }
      }
      MQ.store.set(ACTQ, JSON.stringify(left.slice(-40)));
    })();
  }
  async function actCall(url, rec) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try { const r = await fetch(url, { method: 'POST', body: JSON.stringify({ a: 'log', ...rec }), signal: ctl.signal }); return await r.json(); }
    finally { clearTimeout(t); }
  }
  const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function payrequest(b) {
    const ses = sess(); if (!ses || ses.guest) throw err('Please sign in first.', 401);
    const st = await site(), items = b.items;
    const amount = items === 'all' ? st.allPrice : st.subjects.filter(s => items.includes(s.id)).reduce((a, s) => a + s.price, 0);
    const t = new Date().toISOString();
    const code = 'MQ1.' + b64u(JSON.stringify({ u: ses.u, items, m: b.method || '', r: b.ref || '', n: b.note || '', t }));
    const names = items === 'all' ? 'Premium (all quizzes and files)' : st.subjects.filter(s => items.includes(s.id)).map(s => s.name).join(', ');
    const list = json(REQ + '_' + ses.u, []); list.push({ t, items, amount }); MQ.store.set(REQ + '_' + ses.u, JSON.stringify(list.slice(-20)));
    return { ok: true, code, message: `Hello, this is ${ses.name} (${ses.u}). I paid for: ${names}.\nMethod: ${b.method || '-'}  Reference: ${b.ref || '-'}\nPayment code: ${code}` };
  }
  async function request(b) {
    const st = await site(), names = b.items === 'all' ? 'All subjects' : (st.subjects.filter(s => (b.items || []).includes(s.id)).map(s => s.name).join(', ') || 'not sure yet');
    return { ok: true, message: `Hello, I would like access to ${st.appName}.\nName: ${b.name}\nContact: ${b.contact}\nInterested in: ${names}${b.note ? '\nMessage: ' + b.note : ''}` };
  }

  MQ.setStatic(async (path, opts = {}) => {
    const m = opts.method || 'GET', b = opts.body || {};
    if (m === 'GET' && path === '/config') return site();
    if (m === 'POST' && path === '/login') return login(b);
    if (m === 'GET' && path === '/me') return me();
    let x;
    if (m === 'GET' && (x = /^\/subject\/([a-z0-9-]+)$/.exec(path))) return subject(x[1]);
    if (m === 'POST' && path === '/progress') return progress(b);
    if (m === 'POST' && path === '/payrequest') return payrequest(b);
    if (m === 'POST' && path === '/request') return request(b);
    throw err('This is not available on the website. Please ask the host.', 400);
  });
})();
