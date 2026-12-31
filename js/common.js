// Shared helpers for the student app and the admin console.
// Google Play version: the Android app opens the website with ?app=play. Google allows no buying inside such an app,
// so it shows sign-in only: no prices, no "buy" or "get access" buttons. The normal website is not changed.
window.MQ_STORE = (() => {
  let on = /[?&]app=play(&|$)/.test(location.search);
  try { if (on) sessionStorage.setItem('mq_app', 'play'); else on = sessionStorage.getItem('mq_app') === 'play'; } catch {}
  if (on) document.documentElement.classList.add('storeapp');
  return on;
})();
const MQ = (() => {
  const TOKEN = 'mq_token';
  const mem = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { mem[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch { delete mem[k]; } },
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let onAuthLost = null;

  let staticHook = null;
  async function api(path, opts = {}) {
    if (staticHook) return staticHook(path, opts);
    const t = store.get(TOKEN);
    let r;
    try {
      r = await fetch('/api' + path, { method: opts.method || 'GET', headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
    } catch { const e = new Error('No internet connection.'); e.offline = true; throw e; }
    let j = null; try { j = await r.json(); } catch {}
    if (!r.ok) {
      const e = new Error((j && j.error) || 'Something went wrong.'); e.status = r.status;
      if (r.status === 401 && t && path !== '/login' && onAuthLost) onAuthLost();
      throw e;
    }
    return j;
  }

  const MARK = '<svg viewBox="268 83 640 640" fill="none" aria-hidden="true"><circle cx="515" cy="390" r="200" stroke="#fff" stroke-width="66"/><path d="M622 500C690 580 735 640 800 620C835 609 845 590 838 566" stroke="#fff" stroke-width="56" stroke-linecap="round"/><circle cx="829" cy="535" r="66" fill="#fff"/><circle cx="829" cy="535" r="32" fill="#ffd75a"/><rect x="471" y="276" width="88" height="228" rx="20" fill="#fff"/><rect x="401" y="346" width="228" height="88" rx="20" fill="#fff"/><path d="M478 392L505 419L553 366" stroke="#1d5fd1" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function applyConfig(cfg) {
    const root = document.documentElement;
    root.style.setProperty('--accent-base', cfg.themeColor || '#1d5fd1');
    document.title = cfg.appName;
    let m = document.querySelector('meta[name=theme-color]');
    if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
    m.content = cfg.themeColor || '#1d5fd1';
    document.querySelectorAll('[data-app-name]').forEach(e => { e.textContent = cfg.appName; });
    document.querySelectorAll('[data-host]').forEach(e => { e.textContent = cfg.hostName; });
  }

  let toastTimer;
  function toast(msg) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied'); return; } catch {}
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Copied'); } catch { toast('Select the text and copy it'); } ta.remove();
  }
  function download(name, text, mime = 'text/plain') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const csv = rows => rows.map(r => r.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const fmtDate = iso => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };
  const fmtDateTime = iso => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  const money = (n, cur = 'USD') => (cur === 'USD' ? '$' : cur + ' ') + Number(n || 0).toFixed(2);
  const slugUser = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 24);

  // A modal built from a template string. Returns { dlg, close }.
  function dialog(html, { onClose } = {}) {
    const dlg = document.createElement('dialog');
    dlg.innerHTML = '<div class="dlg">' + html + '</div>';
    document.body.appendChild(dlg);
    const close = () => { try { dlg.close(); } catch {} dlg.remove(); if (onClose) onClose(); };
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    return { dlg, close };
  }
  function fileToDataUrl(file, maxSide = 1280, quality = 0.85) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Could not read that file.'));
      fr.onload = () => {
        if (file.type === 'image/gif') return resolve(fr.result);
        const img = new Image();
        img.onerror = () => reject(new Error('That is not a picture.'));
        img.onload = () => {
          const k = Math.min(1, maxSide / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL(file.type === 'image/png' && k === 1 ? 'image/png' : 'image/jpeg', quality));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  return {
    setStatic: fn => { staticHook = fn; }, imgUrl: id => '/api/img/' + id, imgExt: {},
    api, esc, store, TOKEN, MARK, applyConfig, toast, copy, download, csv, fmtDate, fmtDateTime, money, slugUser, dialog, fileToDataUrl, shuffle,
    setToken: t => store.set(TOKEN, t), clearToken: () => store.del(TOKEN), getToken: () => store.get(TOKEN),
    onAuthLost: fn => { onAuthLost = fn; },
  };
})();

/* Khmer text needs tall lines (stacked vowels and sub-letters). Any element whose own text holds Khmer letters gets class "kh"
   (Kh Ang Theara MS Plus first, tall line spacing), also for screens drawn later. */
(() => {
  const KH = /[\u1780-\u17FF]/, SKIP = /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/;
  const mark = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const p = n.parentElement; if (p && !p.classList.contains('kh') && !SKIP.test(p.tagName) && KH.test(n.nodeValue)) p.classList.add('kh'); }
  };
  let raf = 0; const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; mark(); }); };
  const start = () => { mark(); new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: true }); };
  document.body ? start() : document.addEventListener('DOMContentLoaded', start);
})();
