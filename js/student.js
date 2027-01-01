// Student app: sign in, library, quizzes, account and payments.
(() => {
  const { api, esc, toast, money, fmtDate, shuffle } = MQ;
  const view = document.getElementById('view'), nav = document.getElementById('nav');
  document.getElementById('mark').innerHTML = MQ.MARK;
  const LET = 'ABCDEFGHIJ';
  const STATIC = !!window.MQ_STATIC; // GitHub website mode: no server
  const STORE = !!window.MQ_STORE; // inside the Google Play app: nothing is sold or priced there
  const descText = s => STORE ? String(s.desc || '').replace(/[;,]?\s*Premium opens[^.]*\./i, '.') : s.desc;
  const tgLink = (msg) => { const l = (S.cfg.payment || {}).link || ''; return /t\.me\//.test(l) ? l.replace(/\?.*$/, '') + '?text=' + encodeURIComponent(msg) : ''; };
  // The shop bot (payment.botUrl) sells accounts. "@name" typed as the host's link is turned into a real web address.
  const tgAddr = v => { const l = String(v || '').trim(); return /^@\w{3,32}$/.test(l) ? 'https://t.me/' + l.slice(1) : l; };
  const botUrl = () => { const l = String((S.cfg.payment || {}).botUrl || '').trim(); return /^https:\/\/t\.me\/\w{3,32}$/.test(l) ? l : ''; };
  const botPrice = () => S.cfg.allPrice > 0 ? money(S.cfg.allPrice, S.cfg.currency) + per(S.cfg.allDays) : '';
  const adminChat = () => { const l = tgAddr((S.cfg.payment || {}).link); return /^https:\/\/t\.me\/\w+$/.test(l) ? l : ''; }; // the admin's own Telegram chat (payment.link)
  const botBox = () => `<div class="botbuy"><b>មិនទាន់មានគណនី? · No account yet?</b>
    <a class="btn primary big" href="${esc(botUrl())}" target="_blank" rel="noopener">ទិញគណនី · Buy access</a>
    <span class="hint">${botPrice() ? esc(botPrice()) + ' · ' : ''}In Telegram: press START, then “Buy access”.</span>${adminChat() ? `
    <span class="orline">ឬ · or</span>
    <a class="btn big" href="${esc(adminChat())}" target="_blank" rel="noopener">ផ្ញើសារ · Message admin</a>` : ''}</div>`;
  const botAccess = locked => { // the "Get access" card when the bot sells the accounts
    const host = tgAddr((S.cfg.payment || {}).link);
    return `<div class="stack">
      <p class="muted">${locked ? 'One payment unlocks everything Premium' + (botPrice() ? ': ' + esc(botPrice()) : '') + '. Buy it from our Telegram bot.' : S.me.user.end ? 'Your account works until ' + esc(fmtDate(S.me.user.end)) + '. To add another year, choose “Renew” in our Telegram bot.' : 'Your account is already open. A friend who needs an account can buy one from our Telegram bot.'}</p>
      <div><a class="btn big${locked ? ' primary' : ''}" href="${esc(botUrl())}" target="_blank" rel="noopener">ទិញគណនី · Buy access in Telegram</a></div>
      <p class="hint">In Telegram: press START, then “Buy access”. After payment, the bot sends a username and password.</p>
      ${/^https:\/\/t\.me\/\w+$/.test(host) ? `<p><a class="btn" href="${esc(host)}" target="_blank" rel="noopener">Message the host on Telegram</a></p>` : ''}</div>`;
  };
  // after sending a request: show a message (or payment code) to copy or send to the host
  function shareBox(el, title, intro, message) {
    const tg = tgLink(message);
    el.innerHTML = `<div class="stack"><h3>${esc(title)}</h3><p class="muted">${esc(intro)}</p><textarea class="inp" id="shmsg" readonly style="min-height:130px;font-family:var(--font-mono);font-size:13px">${esc(message)}</textarea>
      <div class="row" style="justify-content:flex-start"><button class="btn primary" id="shcp" type="button">Copy message</button>${tg ? `<a class="btn" href="${esc(tg)}" target="_blank" rel="noopener">Send on Telegram</a>` : ''}</div></div>`;
    el.querySelector('#shcp').onclick = () => MQ.copy(message);
  }
  const S = { cfg: null, me: null, subj: null, quiz: null, tab: 'in', pick: { topics: null, count: 20, mode: 'practice', source: 'all', shuffle: true } };

  /* ---------- small helpers ---------- */
  const pref = { get() { try { return JSON.parse(MQ.store.get('mq_prefs') || '{}'); } catch { return {}; } }, set(v) { MQ.store.set('mq_prefs', JSON.stringify(v)); } };
  const firstName = n => String(n || '').trim().split(/\s+/)[0] || 'there';
  const loading = t => { view.innerHTML = `<section class="card"><p class="muted">${esc(t || 'Loading…')}</p></section>`; };
  const per = d => !d ? ' · lifetime' : (d === 365 || d === 366) ? ' per year' : (d === 30 || d === 31) ? ' per month' : ' for ' + d + ' days';
  const priceText = s => s.open ? 'Free for everyone' : s.free ? 'Free' : STORE ? 'Premium'
    : (S.cfg.allPrice > 0 ? 'Premium · ' + money(S.cfg.allPrice, S.cfg.currency) + per(S.cfg.allDays) : (s.price ? money(s.price, S.cfg.currency) + per(s.days) : 'Premium'));
  const fmtSize = n => n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  /* study files (PDF and others): cards with a cover picture */
  function fileSection(files, ctx) {
    if (!files || !files.length) return '';
    const guest = ctx === 'landing' || (S.me && S.me.user.role === 'guest');
    return `<section class="stack"><h2>Study files</h2><div class="grid files">${files.map(f => {
      const ok = f.access === undefined ? f.level === 'open' : f.access, ext = String(f.ext || 'file').toUpperCase();
      const tag = f.level === 'open' ? ['Free for everyone', 'good'] : f.level === 'members' ? ['Free · sign in', 'good'] : ['Premium', ''];
      const cover = f.cover ? `<img src="${esc(MQ.imgUrl(f.cover))}" alt="" loading="lazy">` : `<div class="ph"><b>${esc(ext)}</b><span>${esc(f.title)}</span></div>`;
      const pdf = f.ext === 'pdf';
      const actions = ok ? `${pdf ? `<button class="btn primary" data-fopen="${esc(f.id)}" type="button">Open</button>` : ''}<button class="btn ${pdf ? '' : 'primary'}" data-fdl="${esc(f.id)}" type="button">Download</button>`
        : guest ? '<button class="btn primary" data-fsignin type="button">Sign in to unlock</button>' : '<button class="btn primary" data-funlock type="button">Get Premium</button>';
      return `<div class="card filecard"><div class="cover">${cover}<span class="ext">${esc(ext)}</span></div><div class="fbody">
        <div class="head"><h3>${esc(f.title)}</h3>${ok ? '' : '<span class="badge warn">Locked</span>'}</div>${f.desc ? `<p class="muted">${esc(f.desc)}</p>` : ''}
        <p class="mono muted">${esc(fmtSize(f.size))} · <span class="badge ${tag[1]}">${esc(tag[0])}</span></p><div class="frow">${actions}</div></div></div>`;
    }).join('')}</div></section>`;
  }
  function wireFiles() {
    const find = id => ((S.me && S.me.files) || (S.cfg && S.cfg.files) || []).find(x => x.id === id);
    view.querySelectorAll('[data-fopen],[data-fdl]').forEach(b => b.onclick = async () => {
      const f = find(b.dataset.fopen || b.dataset.fdl); if (!f) return;
      const dl = b.dataset.fdl !== undefined, label = b.textContent;
      let w = dl ? null : window.open('', '_blank'); // opened now, filled in below, so phones do not block it
      b.disabled = true; b.textContent = 'Opening…';
      try {
        const url = await MQ.fileUrl(f);
        if (w) { w.location.href = url; w = null; }
        else { const a = document.createElement('a'); a.href = url; a.download = f.name || (f.title + '.' + f.ext); a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
        if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
      } catch (e) { if (w) w.close(); toast(e.message || 'Could not open the file.'); }
      b.disabled = false; b.textContent = label;
    });
    view.querySelectorAll('[data-fsignin]').forEach(b => b.onclick = () => { if (S.me) signOut(); else window.scrollTo({ top: 0, behavior: 'smooth' }); });
    view.querySelectorAll('[data-funlock]').forEach(b => b.onclick = () => { S.unlock = 'all'; location.hash = '#/account'; });
  }
  function accessNote(s) {
    if (S.me.user.role === 'admin') return 'Admin access';
    const a = S.me.user.access || {};
    if (s.free) { const till = (a.subjects || {})[s.id]; return till && till !== 'never' ? 'Access until ' + fmtDate(till) : 'Free'; }
    const e = [a.all, (a.subjects || {})[s.id]].filter(x => x === 'never' || (x && Date.parse(x) > Date.now()));
    if (!e.length) return '';
    return e.includes('never') ? 'Full access' : 'Access until ' + fmtDate(e.sort().pop());
  }
  // the quiz's own poster is the background while doing the quiz and reading the result
  function quizScreen() {
    const c = S.subj.subject.cover;
    document.body.classList.add('quizzing');
    document.getElementById('apptitle').textContent = S.subj.subject.name;
    document.body.classList.toggle('poster', !!c);
    if (c) document.body.style.setProperty('--poster', `url("${new URL(MQ.imgUrl(c), document.baseURI).href}")`); // full address: the style sheet lives in another folder
  }
  /* the menu is drawn like an app's: a bar with icons at the bottom on phones, a side menu on PC (the style sheet decides) */
  const ICON = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M10 21v-6h4v6"/>',
    exams: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
    progress: '<path d="M5 20v-8"/><path d="M12 20V4"/><path d="M19 20v-11"/><path d="M2 21h20"/>',
    notes: '<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5"/><path d="M8.5 13h7M8.5 17h5"/>',
    account: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4-6.5 8-6.5s7 2 8 6.5"/>',
    out: '<path d="M14 4h5v16h-5"/><path d="M8 8l-4 4 4 4"/><path d="M4 12h11"/>',
    in: '<path d="M10 4H5v16h5"/><path d="m15 8 4 4-4 4"/><path d="M19 12H8"/>',
    real: '<circle cx="12" cy="14" r="8"/><path d="M12 10v4l2.5 2"/><path d="M9 2h6M12 2v4"/>',
    wheel: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 6 3.5-6 3.5z"/>',
    resume: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.2 6.1-.8z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9"/><path d="m15 8 3 3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="m6 7 1 13h10l1-13"/>',
    calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    book: '<path d="M12 6C10 4.500 7.500 4 4 4v14c3.500 0 6 .5 8 2 2-1.500 4.500-2 8-2V4c-3.500 0-6 .5-8 2z"/><path d="M12 6v14"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    shield: '<path d="m12 3 8 3v6c0 4.500-3.500 7.500-8 9-4.500-1.500-8-4.500-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
    shuffle: '<path d="M16 3h5v5M4 20 21 3M16 21h5v-5M15 15l6 6M4 4l5 5"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    hash: '<path d="M9 4 7 20M17 4l-2 16M4 9h17M3 15h17"/>',
    cap: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11.500V17c2 2 10 2 12 0v-5.500"/><path d="M22 9v6"/>',
    left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="m4 12.500 5 5L20 6.500"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    flag: '<path d="M5 21V4h13l-3 4.500 3 4.500H5"/>',
    flame: '<path d="M12 3c1 4 6 5.500 6 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5 .5 1.500 1 2 2 2.500C10 8 11 5 12 3z"/>',
    medal: '<circle cx="12" cy="15" r="6"/><path d="M8.500 10 5 3h5l2 5 2-5h5l-3.500 7"/>',
    send: '<path d="M21 3 10 14"/><path d="m21 3-7 18-4-7-7-4z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 7 9-7"/>',
    userplus: '<circle cx="10" cy="8" r="4"/><path d="M2 21c1-4.500 4-6.500 8-6.500 2 0 3.800.5 5 1.500"/><path d="M19 13v6M16 16h6"/>',
    cart: '<path d="M3 4h2l2.500 11h11L21 7H6"/><circle cx="9" cy="19.500" r="1.500"/><circle cx="17" cy="19.500" r="1.500"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>'
  };
  const ico = name => `<span class="ic i-${name}" aria-hidden="true"><svg viewBox="0 0 24 24">${ICON[name]}</svg></span>`;
  const initials = n => { const w = String(n || '').trim().split(/\s+/).filter(x => x && !/^(dr|mr|mrs|ms|prof)\.?$/i.test(x)); return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() : '?'; };
  function renderNav() {
    document.body.classList.remove('quizzing', 'poster');
    document.body.classList.toggle('signedin', !!S.me);
    const guest = !!S.me && S.me.user.role === 'guest', avatar = document.getElementById('avatar');
    avatar.hidden = !S.me || guest; avatar.textContent = avatar.hidden ? '' : initials(S.me.user.name);
    if (!S.me) { nav.innerHTML = ''; return; }
    const h = location.hash;
    const tab = (href, on, icon, label) => `<a href="${href}"${on ? ' class="on" aria-current="page"' : ''}>${ico(icon)}<span class="lb">${label}</span></a>`;
    const out = (icon, label, cls) => `<button type="button" id="signout"${cls ? ` class="${cls}"` : ''}>${ico(icon)}<span class="lb">${label}</span></button>`;
    nav.innerHTML = guest ? tab('#/', true, 'home', 'Library') + out('in', 'Sign in')
      : tab('#/', !h || h === '#/' || h.startsWith('#/s/'), 'home', 'Library') + tab('#/exams', h.startsWith('#/exams'), 'exams', 'Exams') + tab('#/progress', h === '#/progress', 'progress', 'Progress') +
        tab('#/notes', h === '#/notes', 'notes', 'Notes') + tab('#/account', h === '#/account', 'account', 'Account') + (S.me.user.role === 'admin' ? tab('/admin.html', false, 'account', 'Admin') : '') + out('out', 'Sign out', 'out'); // on phones “Sign out” is on the Account page
    document.getElementById('signout').onclick = signOut;
  }
  /* every tool has its own icon: one table of places, filled in after each screen is drawn */
  const ICONS_AT = [
    ['[data-tab="in"], [data-realsign], [data-wsign], [data-fsignin], [data-signin]', 'in'], ['[data-tab="new"]', 'userplus'], ['[data-tab="req"]', 'mail'],
    ['.botbuy a.primary', 'cart'], ['.botbuy a:not(.primary)', 'chat'], ['#psend', 'send'], ['#shcp', 'copy'],
    ['[data-try], [data-resume], #rcont, [data-real], #start, #rstart, .appcard [data-open]', 'play'], ['#rdisc, #del, [data-ndel]', 'trash'],
    ['.realcard .label, [data-wexam], [data-tm], #xfull, [data-mode="exam"] b', 'real'], ['[data-myspec]', 'star'], ['[data-realunlock], [data-wunlock], [data-funlock], [data-unlock], #xunlock', 'key'],
    ['.wheelhead h2', 'wheel'], ['[data-wagain], .resume > .label, #retry, #xcont', 'resume'],
    ['[data-wprac], [data-tp], [data-pt], #xall, [data-mode="practice"] b, .subject:not(.hascover) .head h3, .prow [data-open]', 'book'],
    ['[data-fopen]', 'eye'], ['[data-fdl], #ndl, #nbk', 'download'], ['#nrs', 'upload'], ['label[for="nsearch"]', 'search'], ['.btn[data-go], #ngo', 'home'],
    ['.setupcard > .stack:nth-of-type(1) > .label', 'hash'], ['.setupcard > .stack:nth-of-type(2) > .label', 'cap'], ['[data-fold="topics"] > summary b', 'layers'], ['[data-fold="more"] > summary b', 'sliders'], ['#shuf + *, [data-fold="more"] .toggle', 'shuffle'],
    ['.rules > .label', 'list'], ['#rback, #keep, #prev', 'left'], ['#check, #submit, #toSetup, #finishr', 'check'], ['#finishx', 'flag'], ['#clr', 'x'], ['#tomap, .qnav h3', 'grid'],
    ['#again', 'shuffle'], ['.bytopic summary', 'progress'], ['.xtitle h2', 'book'], ['.result > .label', 'medal'], ['#signout2', 'out'], ['.jbtn b', 'cap']
  ];
  const ICONS_BY_TEXT = [ // [where, { the words there: icon }]
    ['h2', { 'Recent practice': 'clock', 'Study files': 'file', 'Profile': 'account', 'Get access': 'key', 'Change password': 'lock', 'What your host can see': 'eye', 'Delete my account': 'trash', 'Last 14 days': 'calendar', 'My quizzes': 'book', 'Topics to improve': 'target', 'Recent sessions': 'clock', 'Topics in this exam set': 'list', 'Keep your notes forever': 'shield', 'Review': 'eye', 'Summary of attempt': 'list', 'No notes yet': 'notes', 'No results yet': 'progress' }],
    ['.hero > .label', { 'Library': 'home', 'Exams': 'exams', 'My progress': 'progress', 'My notes': 'notes', 'Medical exam practice': 'cap' }],
    ['[data-fold="more"] .label', { 'Total exam time': 'clock', 'Time for each question': 'real', 'Draw from': 'search' }],
    ['#go', { 'Sign in': 'in', 'Create account': 'userplus', 'Send request': 'send' }],
    ['#allT', { 'Select all': 'check', 'Clear all': 'x' }]
  ];
  function addIcons() {
    const put = (el, name) => { if (!el.querySelector(':scope > .ic')) el.insertAdjacentHTML('afterbegin', ico(name)); };
    for (const [where, name] of ICONS_AT) view.querySelectorAll(where).forEach(el => put(el, name));
    for (const [where, words] of ICONS_BY_TEXT) view.querySelectorAll(where).forEach(el => { const name = words[el.textContent.trim()]; if (name) put(el, name); });
    view.querySelectorAll('[data-ic]').forEach(el => put(el, el.dataset.ic));
    view.querySelectorAll('.xtab b').forEach(el => put(el, el.textContent.trim() === 'All mixed' ? 'shuffle' : 'book'));
    view.querySelectorAll('.ptile').forEach(el => put(el, { 'Questions practised': 'book', 'Accuracy': 'target', 'Day streak': 'flame', 'Exams passed': 'medal', 'Questions': 'list', 'Topics': 'layers', 'Mixed set': 'shuffle', 'Practised': 'book' }[(el.querySelector('span:not(.ic)') || {}).textContent] || 'progress'));
  }
  new MutationObserver(changes => { if (changes.some(c => !/^q?clock$/.test(c.target.id))) addIcons(); }).observe(view, { childList: true, subtree: true }); // the ticking clocks are not a new screen
  const barH = () => { const t = document.querySelector('.topbar'); return t && getComputedStyle(t).position === 'sticky' ? t.offsetHeight : 0; }; // a side menu takes no height
  const setBar = () => document.documentElement.style.setProperty('--tb', barH() + 'px'); // where the pinned time bar sits
  addEventListener('resize', setBar);
  function signOut() {
    if (MQ.staticLogout) MQ.staticLogout();
    MQ.clearToken(); S.me = null; S.subj = null; S.quiz = null; location.hash = '#/'; renderNav(); renderLanding();
  }
  MQ.onAuthLost(() => { if (S.me) { MQ.clearToken(); S.me = null; S.quiz = null; renderNav(); renderLanding('Please sign in again.'); } });

  /* ---------- install tip (iPhone / Android / PC) ---------- */
  const box = document.createElement('div');
  box.className = 'install'; box.hidden = true;
  box.innerHTML = '<img src="icons/icon-192.png" alt=""><div class="itxt"><b>Get the app</b><span id="installHint"></span></div><button class="btn primary" id="installBtn" type="button" hidden>Install app</button><button class="btn ghost" id="installClose" type="button">Hide</button>';
  let deferred = null;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ua = navigator.userAgent, isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), isAndroid = /android/i.test(ua);
  const tipHidden = () => MQ.store.get('mq_install_hidden') === '1';
  function showTip(text) { if (standalone || tipHidden()) return; box.querySelector('#installHint').textContent = text; box.hidden = false; }
  box.querySelector('#installClose').onclick = () => { box.hidden = true; MQ.store.set('mq_install_hidden', '1'); };
  box.querySelector('#installBtn').onclick = async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch {} deferred = null; box.hidden = true; };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; box.querySelector('#installBtn').hidden = false; showTip('Install this app on your device. It opens full screen and works offline.'); });
  addEventListener('appinstalled', () => { box.hidden = true; });
  if (isIOS) showTip('On iPhone or iPad: tap the Share button ⬆️, then “Add to Home Screen”.');
  else if (isAndroid) setTimeout(() => { if (!deferred) showTip('On Android: open the browser menu ⋮, then tap “Install app” or “Add to Home screen”.'); }, 2500);
  const mountTip = () => { view.insertBefore(box, view.querySelector(':scope > .realcard, :scope > .wheelcard') || view.children[1] || null); }; // below the quizzes, which come first
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  /* ---------- specialty wheel (កង់វិល): the 22 specialties of the specialist-doctor selection; a spin picks one, then the student practises its closest questions ---------- */
  // [Khmer name, French name, short label on the wheel, closest questions: [quiz id, [topics]] or null]
  const SPEC = [
    ['កាយវិភាគ និងកោសិកាពោគវិទ្យា', 'Anatomopathologie', 'Anatomopath.', null],
    ['ប្រពោធនកម្ម ដាក់ថ្នាំសណ្តំ និង សង្គ្រោះបន្ទាន់', "Anesthésie Réanimation et Médecine d'Urgence", 'Anesthésie-Urgence', ['y2017', ['Emergency']]],
    ['ជំងឺមហារីក', 'Oncologie', 'Oncologie', ['y2017', ['Hematology & Oncology']]],
    ['បេះដូងវិទ្យា', 'Cardiologie', 'Cardiologie', ['y2017', ['Cardiology']]],
    ['សល្យសាស្ត្រជំងឺឆ្អឹង និងបាក់បែក', 'Chirurgie Orthopédique et Traumatologique', 'Ortho-Trauma', ['des-examination-uhs', ['Surgery']]],
    ['សល្យសាស្ត្រកុមារ', 'Chirurgie pédiatrique', 'Chir. pédiatrique', ['des-examination-uhs', ['Surgery', 'Pediatrics']]],
    ['សល្យសាស្ត្រទូទៅ និងប្រព័ន្ធរំលាយអាហារ', 'Chirurgie Générale et digestive', 'Chir. générale', ['des-examination-uhs', ['Surgery']]],
    ['សោភ័ណសល្យសាស្ត្រ', 'Chirurgie Plastique et Reconstructive', 'Chir. plastique', ['des-examination-uhs', ['Surgery']]],
    ['ជំងឺសើស្បែក', 'Dermatologie', 'Dermatologie', ['y2017', ['Dermatology']]],
    ['ជំងឺទឹកនោមផ្អែម និងជំងឺក្រពេញ', 'Diabétologie-Endocrinologie et Maladies Métaboliques', 'Endocrinologie', ['y2017', ['Endocrinology']]],
    ['ជំងឺថ្លើម ក្រពះ ពោះវៀន', 'Hépato-Gastro-Entérologie', 'Hépato-Gastro', ['y2017', ['GIT']]],
    ['សម្ភព និង រោគស្ត្រី', 'Gynécologie-obstétrique', 'Gynéco-Obstét.', ['des-examination-uhs', ['Gynecology']]],
    ['វិទ្យុសាស្ត្រ និង រូបភាពវេជ្ជសាស្ត្រ', 'Radiologie et Imagerie Médicale', 'Radiologie', null],
    ['វេជ្ជសាស្ត្រទូទៅ', 'Médecine interne', 'Méd. interne', ['des-examination-uhs', ['Internal Medicine']]],
    ['ប្រព័ន្ធប្រសាទ', 'Neurologie', 'Neurologie', ['y2017', ['Neurology']]],
    ['សល្យសាស្ត្រប្រព័ន្ធប្រសាទ', 'Neuro-Chirurgie', 'Neurochirurgie', ['y2017', ['Neurology']]],
    ['ចក្ខុរោគ', 'Ophtalmologie', 'Ophtalmologie', ['y2017', ['Ophthalmology']]],
    ['ត្រចៀក ច្រមុះ បំពង់ក', 'ORL', 'ORL', ['y2017', ['ENT']]],
    ['វិជ្ជារោគកុមារ', 'Pédiatrie', 'Pédiatrie', ['des-examination-uhs', ['Pediatrics']]],
    ['ជំងឺសួត', 'Pneumologie', 'Pneumologie', ['y2017', ['Pneumology']]],
    ['វិកលវិទ្យា', 'Psychiatrie', 'Psychiatrie', ['y2017', ['Psychiatry']]],
    ['សល្យសាស្ត្រប្រព័ន្ធទឹកម៉ូត្រ', 'Chirurgie Urologique', 'Urologie', ['des-examination-uhs', ['Surgery']]]
  ];
  const wcol = i => `hsl(${(Math.round(i * 360 / SPEC.length) + 214) % 360} 64% 41%)`; // one colour per specialty, used on its slice, its list button and its result card
  const QUIZ_LABEL = { 'y2017': '2017 Questions', 'des-examination-uhs': 'DES quiz' };
  function wheelSvg() {
    const n = SPEC.length, a = 360 / n, R = 190, rad = d => d * Math.PI / 180, pt = d => [(200 + R * Math.sin(rad(d))).toFixed(2), (200 - R * Math.cos(rad(d))).toFixed(2)];
    const [x1, y1] = pt(-a / 2), [x2, y2] = pt(a / 2), slice = `M200 200L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}Z`, tx = 200 + R - 12;
    return `<svg class="wheel" viewBox="0 0 400 400" role="img" aria-label="Wheel of ${n} specialties"><circle cx="200" cy="200" r="197" fill="#0b2a63"/>${SPEC.map((s, i) =>
      `<g data-slice="${i}" transform="rotate(${(i * a).toFixed(3)} 200 200)"><path d="${slice}" fill="${wcol(i)}" stroke="#fff" stroke-width="1.4"/><text x="${tx}" y="200" transform="rotate(-90 200 200)" dominant-baseline="central" font-size="11">${esc(s[2])}</text></g>`).join('')}</svg>`;
  }
  function wheelSection() { // folded until the student taps it: it is long, and the quizzes matter more
    return `<details class="card wheelcard" aria-label="Specialty wheel"${S.wheelOpen ? ' open' : ''}><summary class="wheelhead"><h2><span class="kh" lang="km">កង់វិល</span> <span class="muted">· Specialty wheel</span></h2><span class="muted">Tap to choose your specialty</span></summary><div class="stack">
      <p class="muted">Spin the wheel, or choose from the list, to pick the specialty you will sit. Then take a real exam in it, or practise its questions.</p>
      <div class="wheelgrid"><div class="wheelwrap"><div class="wpointer" aria-hidden="true"></div>${wheelSvg()}<button class="whub" id="spin" type="button" aria-label="Spin the wheel">SPIN</button></div>
      <div class="wres" id="wres" aria-live="polite"></div></div>
      <div class="wpick"><span class="label">Or choose a specialty yourself</span>
        <div class="wlist" role="group" aria-label="Choose a specialty">${SPEC.map((s, i) => `<button class="wopt" type="button" data-pick="${i}" aria-pressed="false" style="--c:${wcol(i)}"><span class="wnum" aria-hidden="true">${i + 1}</span><span class="wtxt"><span class="kh" lang="km">${esc(s[0])}</span><span class="wfr2">${esc(s[2])}</span></span></button>`).join('')}</div></div></div></details>`;
  }
  function wireWheel() {
    const svg = view.querySelector('.wheel'), res = document.getElementById('wres'), hub = document.getElementById('spin'); if (!svg || !res || !hub) return;
    const fold = view.querySelector('details.wheelcard'); if (fold) fold.ontoggle = () => { S.wheelOpen = fold.open; };
    const n = SPEC.length, a = 360 / n, W = S.wheel || (S.wheel = { rot: 0, idx: -1, until: 0 });
    const pickBtns = [...view.querySelectorAll('[data-pick]')];
    const mark = i => { svg.querySelectorAll('.win').forEach(g => g.classList.remove('win')); const g = svg.querySelector(`[data-slice="${i}"]`); if (g) g.classList.add('win'); pickBtns.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pick === i))); };
    const hint = () => { res.innerHTML = '<p class="muted">Press <b>SPIN</b> and see which specialty you get, or choose one from the list below the wheel.</p>'; };
    function show(i) {
      const sp = SPEC[i], m = sp[3], list = S.me ? S.me.subjects : (S.cfg.subjects || []), sub = m && list.find(x => x.id === m[0]);
      const guest = !S.me || S.me.user.role === 'guest', ok = sub && S.me && sub.access;
      const close = sub ? `<p class="muted">Closest questions: ${esc(m[1].join(' + '))} · ${esc(QUIZ_LABEL[sub.id] || sub.name)}</p>` : '';
      const act = !sub ? '<p class="muted">No questions for this specialty yet.</p>'
        : ok ? '<button class="btn primary" data-wexam type="button">Real exam in this specialty</button><button class="btn" data-wprac type="button">Practise</button>'
        : guest ? '<button class="btn primary" data-wsign type="button">Sign in to practise</button>' : '<button class="btn primary" data-wunlock type="button">Get access</button>';
      res.style.setProperty('--c', wcol(i));
      res.innerHTML = `<span class="label">Your specialty</span><h3 class="kh" lang="km">${esc(sp[0])}</h3><p class="wfr">${esc(sp[1])}</p>${close}<div class="row" style="justify-content:flex-start;gap:10px">${act}<button class="btn" data-wagain type="button">Spin again</button></div>`;
      const go = res.querySelector('[data-wprac]'); if (go) go.onclick = () => { S.preTopics = m[1]; location.hash = '#/s/' + sub.id; };
      const ex = res.querySelector('[data-wexam]'); if (ex) ex.onclick = () => goSpecExam(i);
      const si = res.querySelector('[data-wsign]'); if (si) si.onclick = () => { if (S.me) signOut(); else window.scrollTo({ top: 0, behavior: 'smooth' }); };
      const un = res.querySelector('[data-wunlock]'); if (un) un.onclick = () => { S.unlock = m[0]; location.hash = '#/account'; };
      res.querySelector('[data-wagain]').onclick = () => spin();
      if (m && canNote()) { // remember the choice, and keep the Real exam banner's button in step with it
        MQ.store.set(specKey(), String(i));
        const box = view.querySelector('.rbtns'); if (!box) return;
        const old = box.querySelector('[data-myspec]'); if (old) old.remove();
        box.insertAdjacentHTML('beforeend', mineBtn(list));
        const my = box.querySelector('[data-myspec]'); if (my) my.onclick = () => goSpecExam(i);
      }
    }
    // spin(): random specialty; spin(i): the student chose specialty i from the list, so the wheel turns to it
    function spin(pick) {
      if (Date.now() < W.until) return;
      const chosen = Number.isInteger(pick), i = chosen ? pick : crypto.getRandomValues(new Uint32Array(1))[0] % n, quick = matchMedia('(prefers-reduced-motion: reduce)').matches, dur = quick ? 900 : chosen ? 2400 : 5200;
      const cur = ((W.rot % 360) + 360) % 360, delta = (((-i * a - cur) % 360) + 360) % 360, jitter = (Math.random() - 0.5) * a * 0.7;
      W.rot += (quick ? 360 : 360 * (chosen ? 1 + Math.floor(Math.random() * 2) : 5 + Math.floor(Math.random() * 3))) + delta + jitter; W.idx = i; W.until = Date.now() + dur + 150;
      if (chosen) svg.scrollIntoView({ block: 'center', behavior: quick ? 'auto' : 'smooth' });
      pickBtns.forEach(b => b.setAttribute('aria-pressed', 'false'));
      svg.querySelectorAll('.win').forEach(g => g.classList.remove('win')); res.innerHTML = '<p class="muted">Spinning…</p>'; hub.disabled = true;
      svg.style.transition = `transform ${dur}ms cubic-bezier(.12,.62,.1,1)`; svg.style.transform = `rotate(${W.rot}deg)`;
      setTimeout(() => { if (!document.body.contains(svg)) return; hub.disabled = false; mark(i); show(i); }, dur + 100);
    }
    if (W.idx < 0 && canNote() && mySpec() >= 0) { W.idx = mySpec(); W.rot = -W.idx * a; } // show the specialty chosen last time
    svg.style.transition = 'none'; svg.style.transform = `rotate(${W.rot}deg)`;
    if (W.idx >= 0 && Date.now() >= W.until) { mark(W.idx); show(W.idx); } else if (W.idx >= 0) { W.until = 0; mark(W.idx); show(W.idx); } else hint();
    hub.onclick = () => spin();
    pickBtns.forEach(b => b.onclick = () => spin(+b.dataset.pick));
  }

  /* ---------- real exam: 100 random questions from one university's whole DES quiz, 100 minutes in all, 1 minute for each question ---------- */
  const REAL = { n: 100, quizzes: { 'des-examination-uhs': 'UHS', 'des-iu': 'IU' } };
  function realBanner() {
    const list = S.me ? S.me.subjects : (S.cfg.subjects || []), subs = Object.keys(REAL.quizzes).map(id => list.find(x => x.id === id)).filter(s => s && s.qcount >= REAL.n);
    if (!subs.length) return '';
    const guest = !S.me || S.me.user.role === 'guest', open = S.me ? subs.filter(s => s.access) : [];
    const btn = open.length ? open.map(s => `<button class="btn primary big" data-real="${s.id}" type="button">Start the ${REAL.quizzes[s.id]} exam</button>`).join('') : guest ? '<button class="btn primary big" data-realsign type="button">Sign in to take the exam</button>' : `<button class="btn primary big" data-realunlock="${subs[0].id}" type="button">Get access</button>`;
    const mine = mineBtn(list);
    return `<section class="card realcard" aria-label="Real exam"><div><span class="label">Like the real exam</span><h2>Real exam · ${REAL.n} random questions</h2>
      <p>DES exam of ${subs.map(s => `${REAL.quizzes[s.id]} (${s.qcount.toLocaleString('en-US')} questions)`).join(' or ')}, all subjects mixed. Answers and your score come at the end.</p>
      <div class="rfacts"><div><b>${REAL.n}</b><span>questions</span></div><div><b>${REAL.n}</b><span>minutes</span></div><div><b>1</b><span>minute for each question</span></div></div></div><div class="rbtns">${btn}${mine}</div></section>`;
  }
  function wireReal() {
    view.querySelectorAll('[data-real]').forEach(b => b.onclick = () => { S.real = b.dataset.real; S.backTo = null; location.hash = '#/s/' + S.real; });
    view.querySelectorAll('[data-realsign]').forEach(b => b.onclick = () => { if (S.me) signOut(); else window.scrollTo({ top: 0, behavior: 'smooth' }); });
    view.querySelectorAll('[data-realunlock]').forEach(b => b.onclick = () => { S.unlock = b.dataset.realunlock; location.hash = '#/account'; });
    view.querySelectorAll('[data-myspec]').forEach(b => b.onclick = () => goSpecExam(+b.dataset.myspec));
  }
  /* a real exam in one specialty (the one the student will sit): up to 100 questions of that specialty, 1 minute each; the choice is remembered */
  const specKey = () => 'mq_spec_' + ((S.me && S.me.user && (S.me.user.username || S.me.user.name)) || 'x');
  const mySpec = () => { const v = MQ.store.get(specKey()), i = v ? +v : -1; return Number.isInteger(i) && SPEC[i] && SPEC[i][3] ? i : -1; };
  function mineBtn(list) {
    const k = canNote() ? mySpec() : -1;
    return k >= 0 && (list.find(x => x.id === SPEC[k][3][0]) || {}).access ? `<button class="btn big" data-myspec="${k}" type="button">My specialty: ${esc(SPEC[k][2])}</button>` : '';
  }
  function goSpecExam(i) {
    S.specExam = i; const to = '#/s/' + SPEC[i][3][0];
    if (location.hash === to) route(); else location.hash = to;
  }
  function startSpecReal(i) {
    const have = new Set(S.subj.questions.map(topicOf)), topics = SPEC[i][3][1].filter(t => have.has(t));
    if (!topics.length) { toast('No questions for this specialty yet.'); return renderSetup(); }
    S.pick = { topics: new Set(topics), count: REAL.n, mode: 'exam', source: 'all', shuffle: true, time: 0, qtime: 60, qcustom: false };
    S.realRun = true; S.specName = SPEC[i][0] + ' · ' + SPEC[i][1]; showRules(shuffle(pool()).slice(0, REAL.n));
  }
  function startReal() { // fixed settings, not the student's saved ones: all topics mixed, exam mode, 100 questions, 100 minutes, 1 minute each
    S.pick = { topics: new Set(S.subj.questions.map(topicOf)), count: REAL.n, mode: 'exam', source: 'all', shuffle: true, time: 0, qtime: 60, qcustom: false };
    S.realRun = true; S.specName = null; showRules(shuffle(pool()).slice(0, REAL.n));
  }

  /* where a quiz's questions come from (by quiz id): shown on every question, and used to group the quizzes */
  const SOURCE = { 'des-examination-uhs': 'DES UHS', 'y2017': 'DES UHS', 'usmle-2017': 'DES UHS', 'y2018': 'DES UHS', 'des-2020': 'DES UHS', 'usmle-2019': 'DES UHS', 'des-iu': 'DES IU' };
  const srcTag = sid => SOURCE[sid] ? `<span class="srctag${SOURCE[sid] === 'DES IU' ? ' iu' : ''}">${SOURCE[sid]}</span>` : '';
  /* the quizzes in groups (DES UHS, DES IU, the rest), so a student goes straight to the right exam */
  const GROUPS = [['uhs', 'DES UHS', 'University of Health Sciences'], ['iu', 'DES IU', 'International University'], ['more', '', 'Free trial']];
  const groupOf = s => SOURCE[s.id] === 'DES UHS' ? 'uhs' : SOURCE[s.id] === 'DES IU' ? 'iu' : 'more';
  function quizGroups(list, card, moreFirst) {
    const order = moreFirst ? [GROUPS[2], GROUPS[0], GROUPS[1]] : GROUPS;
    const rank = s => { const i = EXAMS.findIndex(e => e[0] === s.id); return i < 0 ? EXAMS.length : i; }; // the whole DES quiz of a university comes first
    return order.map(([key, tag, title]) => {
      const subs = list.filter(s => groupOf(s) === key).sort((a, b) => rank(a) - rank(b));
      if (!subs.length) return '';
      return `<section class="stack qgroup" id="g-${key}"><h2 class="ghead">${tag ? srcTag(subs[0].id) : ''}<span>${key === 'more' && !subs.every(s => s.open || /free/i.test(s.name)) ? 'Other quizzes' : title}</span></h2><div class="grid">${subs.map(card).join('')}</div></section>`;
    }).join('');
  }
  /* two big buttons that jump to a group */
  function jumpBar(list) {
    const found = GROUPS.filter(g => g[1] && list.some(s => groupOf(s) === g[0]));
    if (found.length < 2) return '';
    return `<nav class="jump" aria-label="Choose your exam">${found.map(([key, tag]) => { const n = list.filter(s => groupOf(s) === key).length; return `<button type="button" class="jbtn ${key}" data-jump="g-${key}"><b>${tag}</b><span>${n} quiz${n === 1 ? '' : 'zes'}</span></button>`; }).join('')}</nav>`;
  }
  const scrollUnderBar = el => { // bring an element to the top of the screen, just below the top bar
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - barH() - 10, behavior: 'smooth' });
  };
  const wireJumps = () => view.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { const t = document.getElementById(b.dataset.jump); if (t) scrollUnderBar(t); });

  /* ---------- landing: sign in, create account, request access ---------- */
  function catalogue() {
    const subs = S.cfg.subjects || [];
    return (subs.length ? quizCards(subs) : '') + fileSection(S.cfg.files, 'landing');
  }
  const quizCover = s => s.cover ? `<div class="qcover"><img src="${esc(MQ.imgUrl(s.cover))}" alt="" loading="lazy"></div>` : '';
  function quizCards(subs) {
    return quizGroups(subs, s => `
      <div class="card subject${s.cover ? ' hascover' : ''}">${quizCover(s)}<div class="head"><h3>${esc(s.name)}</h3><span class="badge ${s.free ? 'good' : ''}">${esc(!s.open && s.free ? 'Free · sign in' : priceText(s))}</span></div>
      <p class="muted">${esc(descText(s))}</p><p class="mono muted">${s.qcount} questions${s.topics.length ? ' · ' + s.topics.length + ' topics' : ''}</p>
      ${STATIC && s.open ? `<div><button class="btn primary" data-try type="button">Try it free</button></div>` : STATIC ? `<p class="muted" style="font-size:13px">Sign in with your account to practice this quiz.</p>` : ''}</div>`, true);
  }
  /* the "how to use" video: wide, 86 s, music only; nothing downloads until Play is pressed */
  const howto = open => `<section class="card howto"><details${open ? ' open' : ''}>
    <summary>▶ <span lang="km">របៀបប្រើលើកុំព្យូទ័រ</span> · How to use</summary>
    <video controls playsinline preload="none" poster="video/how-to-use-pc.jpg" src="video/how-to-use-pc.mp4" aria-label="How to use Dr.Medical Quiz on a computer, video, 1 minute 26 seconds"></video>
    <p class="hint" lang="km">ចុច ▶ រួចចុចពេញអេក្រង់ ហើយបង្វិលទូរស័ព្ទ ដើម្បីមើលឱ្យធំ</p></details></section>`;
  function renderLanding(msg) {
    msg = msg || S.flash; S.flash = null;
    renderNav();
    const c = S.cfg, tabs = STORE ? [['in', 'Sign in']] : [['in', 'Sign in'], ...(c.allowSignup ? [['new', 'Create account']] : []), ['req', 'Request access']];
    if (!tabs.some(t => t[0] === S.tab)) S.tab = 'in';
    view.innerHTML = `
    <section class="hero land"><img class="appicon" src="icons/icon-192.png" alt=""><span class="label">Medical exam practice</span>${c.heroTitle ? `<h1 class="kh" lang="km">${esc(c.heroTitle)}</h1>` : `<h1 class="sronly">${esc(c.appName)}</h1>`}
      <p class="sub">${esc(c.tagline)}</p>
      ${c.welcome ? `<p class="sub wish">${esc(c.welcome)}</p>` : ''}</section>
    <div class="signrow">
    <section class="card narrow" style="max-width:520px" aria-label="Account">
      <div class="tabs" role="tablist">${tabs.map(([k, n]) => `<button role="tab" type="button" data-tab="${k}" aria-selected="${S.tab === k}">${n}</button>`).join('')}</div>
      <div id="authBody"></div></section>
    ${howto(true)}</div>
    ${catalogue()}
    ${realBanner()}
    ${wheelSection()}`;
    mountTip(); wireFiles(); wireWheel(); wireReal();
    view.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; renderLanding(); });
    view.querySelectorAll('[data-try]').forEach(b => b.onclick = async () => { MQ.staticGuest(); S.me = await api('/me'); route(); window.scrollTo({ top: 0 }); });
    const body = document.getElementById('authBody');
    if (S.tab === 'in') {
      body.innerHTML = `<form id="f" class="stack" novalidate>
        <div class="field"><label for="u">Username</label><input id="u" autocomplete="username" autocapitalize="none" spellcheck="false"></div>
        <div class="field"><label for="p">Password</label><input id="p" type="password" autocomplete="current-password"></div>
        <p class="err" id="err" role="alert">${esc(msg || '')}</p><button class="btn primary big" id="go" type="submit">Sign in</button>${c.deviceUrl ? '<p class="hint">Signing in records this device and its approximate city. <a href="privacy.html">Privacy policy</a></p>' : ''}
        ${STORE ? '<p class="hint">Sign in with your Dr.Medical Quiz username and password. No account? Use “Try it free” below. <a href="privacy.html">Privacy policy</a></p>'
          : botUrl() ? botBox() + '<p class="hint">Questions? Use “Request access” and the host will contact you.</p>'
          : `<p class="hint">No account yet? ${c.allowSignup ? 'Choose “Create account”, or use' : 'Use'} “Request access” and the host will contact you.</p>`}</form>`;
      document.getElementById('u').focus();
      document.getElementById('f').onsubmit = async e => {
        e.preventDefault(); const err = document.getElementById('err'), go = document.getElementById('go'); err.textContent = '';
        const username = document.getElementById('u').value, password = document.getElementById('p').value;
        if (!username || !password) { err.textContent = 'Type your username and password.'; return; }
        go.disabled = true; go.textContent = 'Checking…';
        try { const r = await api('/login', { method: 'POST', body: { username, password } }); await startSession(r.token); }
        catch (ex) { err.textContent = ex.message; go.disabled = false; go.textContent = 'Sign in'; }
      };
    } else if (S.tab === 'new') {
      body.innerHTML = `<form id="f" class="stack" novalidate>
        <div class="field"><label for="n">Your full name</label><input id="n" autocomplete="name" maxlength="80"></div>
        <div class="field"><label for="u">Choose a username</label><input id="u" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32"><span class="hint">3 to 32 letters, numbers, dot, dash or underscore.</span></div>
        <div class="field"><label for="p">Choose a password</label><input id="p" type="password" autocomplete="new-password"><span class="hint">6 characters or more.</span></div>
        <div class="field"><label for="c">Phone or Telegram (optional)</label><input id="c" maxlength="120"></div>
        <p class="err" id="err" role="alert"></p><button class="btn primary big" id="go" type="submit">Create account</button></form>`;
      const n = document.getElementById('n'), u = document.getElementById('u');
      n.oninput = () => { if (!u.dataset.touched) u.value = MQ.slugUser(n.value); }; u.oninput = () => { u.dataset.touched = '1'; };
      document.getElementById('f').onsubmit = async e => {
        e.preventDefault(); const err = document.getElementById('err'), go = document.getElementById('go'); err.textContent = ''; go.disabled = true; go.textContent = 'Creating…';
        try { const r = await api('/signup', { method: 'POST', body: { name: n.value, username: u.value, password: document.getElementById('p').value, contact: document.getElementById('c').value } }); await startSession(r.token); }
        catch (ex) { err.textContent = ex.message; go.disabled = false; go.textContent = 'Create account'; }
      };
    } else {
      const subs = c.subjects || [];
      body.innerHTML = `<form id="f" class="stack" novalidate>
        <p class="muted">Tell the host who you are and what you need. You will be contacted with your login.</p>
        <div class="field"><label for="n">Your full name</label><input id="n" maxlength="80"></div>
        <div class="field"><label for="c">Phone number or Telegram</label><input id="c" maxlength="120"></div>
        ${subs.length ? `<div class="field"><span class="label">Interested in</span><div class="stack gap6">${subs.map(s => `<label class="toggle"><input type="checkbox" name="it" value="${esc(s.id)}"> ${esc(s.name)} <span class="muted">(${esc(priceText(s))})</span></label>`).join('')}</div></div>` : ''}
        <div class="field"><label for="no">Message (optional)</label><textarea id="no" maxlength="500"></textarea></div>
        <input id="web" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
        <p class="err" id="err" role="alert"></p><button class="btn primary big" id="go" type="submit">Send request</button></form>`;
      document.getElementById('f').onsubmit = async e => {
        e.preventDefault(); const err = document.getElementById('err'), go = document.getElementById('go'); err.textContent = ''; go.disabled = true;
        try {
          const r = await api('/request', { method: 'POST', body: { name: document.getElementById('n').value, contact: document.getElementById('c').value, note: document.getElementById('no').value, website: document.getElementById('web').value, items: [...body.querySelectorAll('[name=it]:checked')].map(x => x.value) } });
          if (STATIC) shareBox(body, 'Send this message to the host', 'Copy it and send it to the host. You will receive your login after that.', r.message);
          else body.innerHTML = '<div class="stack"><h3>Request sent</h3><p class="muted">Thank you. The host will contact you soon with your login.</p></div>';
        } catch (ex) { err.textContent = ex.message; go.disabled = false; }
      };
    }
  }
  async function startSession(token) {
    MQ.setToken(token); S.me = await api('/me'); flushPending(); route(); window.scrollTo({ top: 0 });
  }

  /* ---------- library ---------- */
  function renderLibrary() {
    renderNav();
    const { user, subjects, progress, log } = S.me, guest = user.role === 'guest';
    const st = guest ? null : myStats(), real = realBanner();
    const quick = [real ? ['real', 'real', 'Real exam'] : null, ['wheel', 'wheel', 'Spin wheel'], guest ? null : ['notes', 'notes', 'My notes'], STORE ? null : ['howto', 'play', 'How to use']].filter(Boolean);
    view.innerHTML = `
    <section class="hero apphome"><span class="label">Library</span><h1>Hello, ${esc(firstName(user.name))}</h1><p class="sub${S.cfg.welcome ? ' wish' : ''}">${esc(S.cfg.welcome || S.cfg.tagline)}</p>
      ${st ? `<a class="hstats" href="#/progress" aria-label="My progress: ${st.seen} questions practised"><span><b>${num(st.seen)}</b>practised</span><span><b>${st.acc === null ? '–' : st.acc + '%'}</b>accuracy</span><span><b>${st.streak}</b>day streak</span></a>` : ''}</section>
    <div class="quick" style="--n:${quick.length}" role="group" aria-label="Quick actions">${quick.map(([k, icon, label]) => `<button type="button" data-q="${k}" class="q-${k}">${ico(icon)}<span>${label}</span></button>`).join('')}</div>
    ${resumeCards()}
    ${jumpBar(subjects)}
    ${subjects.length ? quizGroups(subjects, s => {
      const p = progress[s.id] || { seen: 0, correct: 0, missed: 0 }, pct = s.qcount ? Math.round(100 * p.seen / s.qcount) : 0, note = accessNote(s);
      return `<div class="card subject appcard${s.cover ? ' hascover' : ''}"${s.access && s.qcount ? ` data-card="${esc(s.id)}"` : ''}>${quizCover(s)}<div class="head"><h3>${esc(s.name)}</h3>${s.access ? `<span class="badge ${s.free ? 'good' : ''}">${esc(note || 'Open')}</span>` : '<span class="badge warn">Locked</span>'}</div>
        <p class="muted">${esc(descText(s))}</p>
        <div class="stack gap6"><div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div><p class="mono muted">${num(s.qcount)} questions · ${p.seen} seen<span class="okn"> · ${p.correct} correct</span>${p.missed ? ' · ' + p.missed + ' to review' : ''}</p></div>
        ${s.access ? `<button class="btn primary" data-open="${esc(s.id)}" type="button" ${s.qcount ? '' : 'disabled'}>${s.qcount ? 'Practice' : 'No questions yet'}</button>`
          : (user.role === 'guest' ? `<div class="row"><span class="muted">${esc(priceText(s))}</span><button class="btn primary" data-signin type="button">Sign in to unlock</button></div>`
            : `<div class="row"><span class="muted">${esc(priceText(s))}</span><button class="btn primary" data-unlock="${esc(s.id)}" type="button">Get access</button></div>`)}</div>`;
    }, user.role === 'guest') : '<section class="card"><p class="muted">No quizzes are published yet. Please check back soon.</p></section>'}
    ${real}
    ${wheelSection()}
    ${howto(false)}
    ${fileSection(S.me.files, 'library')}
    ${log.length ? `<section class="card"><h2>Recent practice</h2><div class="tablewrap"><table><thead><tr><th>When</th><th>Subject</th><th>Mode</th><th class="num">Score</th></tr></thead><tbody>${log.slice(0, 6).map(l => {
      const sub = subjects.find(s => s.id === l.sid); return `<tr><td>${esc(MQ.fmtDateTime(l.t))}</td><td>${esc(sub ? sub.name : l.sid)}</td><td>${esc(l.mode)}</td><td class="num">${l.ok} / ${l.total}</td></tr>`; }).join('')}</tbody></table></div></section>` : ''}`;
    mountTip(); wireFiles(); wireWheel(); wireReal(); wireJumps();
    view.querySelectorAll('[data-card]').forEach(c => c.onclick = e => { if (!e.target.closest('button, a')) location.hash = '#/s/' + c.dataset.card; }); // the whole card opens the quiz
    view.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { // quick actions
      const k = b.dataset.q; if (k === 'notes') { location.hash = '#/notes'; return; }
      const el = view.querySelector(k === 'real' ? '.realcard' : k === 'wheel' ? 'details.wheelcard' : '.howto'); if (!el) return;
      const fold = k === 'wheel' ? el : el.querySelector('details'); if (fold) fold.open = true;
      setTimeout(() => scrollUnderBar(el), 30);
    });
    view.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { location.hash = '#/s/' + b.dataset.open; });
    view.querySelectorAll('[data-resume]').forEach(b => b.onclick = () => { S.resumeNow = b.dataset.resume; location.hash = '#/s/' + b.dataset.resume; });
    view.querySelectorAll('[data-unlock]').forEach(b => b.onclick = () => { S.unlock = b.dataset.unlock; location.hash = '#/account'; });
    view.querySelectorAll('[data-signin]').forEach(b => b.onclick = signOut);
  }

  /* ---------- subject: setup ---------- */
  const cacheKey = id => `mq_cache_${S.me.user.username}_${id}`;
  async function openSubject(id) {
    const real = S.real === id; S.real = null; // came from a Real exam button
    const spec = Number.isInteger(S.specExam) && SPEC[S.specExam] && SPEC[S.specExam][3][0] === id ? S.specExam : null; S.specExam = null; // came from "Real exam in this specialty"
    const mock = S.mock && S.mock.id === id ? S.mock : null; S.mock = null; // came from a subject's "Mock exam" on the Exams page
    S.rulesBack = S.backTo || null; S.backTo = null; // where "Back" on the exam rules page goes
    loading('Opening the quiz…');
    try {
      S.subj = await api('/subject/' + id);
      try { MQ.store.set(cacheKey(id), JSON.stringify(S.subj)); } catch {}
    } catch (e) {
      if (e.status === 401) return kicked(e.message); // this device was removed
      let cached = null; try { cached = JSON.parse(MQ.store.get(cacheKey(id)) || 'null'); } catch {}
      if (e.offline && cached) { S.subj = cached; toast('Offline: using the saved copy'); }
      else { toast(e.message); location.hash = '#/'; return; }
    }
    S.topicsOpen = S.moreOpen = false; // a newly opened quiz starts with its settings folded
    const pre = S.preTopics; S.preTopics = null; // topics chosen on the specialty wheel
    const have = new Set((S.subj.questions || []).map(q => q.topic || 'General')), preSet = pre && pre.filter(t => have.has(t)).length ? new Set(pre.filter(t => have.has(t))) : null;
    const pr = pref.get(); S.pick = { topics: preSet, count: pr.count ?? 20, mode: pr.mode || 'practice', source: 'all', shuffle: pr.shuffle ?? true, time: [30, 60, 90].includes(pr.time) ? pr.time : 0,
      qtime: pr.qtime === 0 ? 0 : (Number.isFinite(pr.qtime) && pr.qtime >= 10 && pr.qtime <= 600 ? Math.round(pr.qtime) : 60), qcustom: !!pr.qcustom && pr.qtime >= 10 }; // seconds for each question (default 1 minute, 0 = no timer)
    if (S.preSource) { S.pick.source = S.preSource; S.pick.count = 0; S.preSource = null; } // "Practise my notes" from the Notes page
    if (S.resumeNow === id) { // "Continue" on the Library: go straight back into the saved quiz
      S.resumeNow = null; const sn = canNote() ? loadResume()[id] : null;
      if (sn && validResume(sn)) return resumeQuiz(sn);
      if (sn) { dropResume(id); toast('That saved quiz is out of date. Start a new one.'); }
    }
    if (real) return startReal();
    if (spec !== null) return startSpecReal(spec);
    if (mock) return startMock(mock.topic);
    renderSetup();
  }
  const topicOf = q => q.topic || 'General';

  /* ---------- exams: the curriculum of each exam type (what is in it, how far the student is, a mock exam for each subject) ---------- */
  const EXAMS = [['des-examination-uhs', 'DES · UHS'], ['des-iu', 'DES · IU'], ['y2017', '2017 Questions'], ['usmle-2017', 'USMLE 2017'], ['y2018', '2018 Questions'], ['des-2020', 'DES 2020'], ['usmle-2019', 'USMLE 2019']]; // shown first, in this order; other quizzes follow
  const MOCK_N = 50; // questions in the mock exam of one subject
  const topicCounts = {}; // a website built before the counts were written to it: counted once from the questions
  const num = n => Number(n || 0).toLocaleString('en-US');
  const examLabel = s => (EXAMS.find(e => e[0] === s.id) || [s.id, s.name])[1];
  function examList() {
    const rank = s => { const i = EXAMS.findIndex(e => e[0] === s.id); return i < 0 ? EXAMS.length : i; };
    return S.me.subjects.filter(s => !s.open && s.qcount).sort((a, b) => rank(a) - rank(b)); // the free sample is not an exam
  }
  function renderExams(arg) {
    renderNav();
    const list = examList();
    if (!list.length) { view.innerHTML = '<section class="card"><p class="muted">No exams are published yet. Please check back soon.</p></section>'; return; }
    const s = list.find(x => x.id === arg) || list.find(x => x.id === MQ.store.get('mq_exam')) || list[0];
    const counts = s.tc || topicCounts[s.id] || null;
    const topics = counts ? Object.keys(counts).sort((a, b) => counts[b] - counts[a]) : (s.topics || []);
    const split = topics.length > 1;
    const mine = ((S.me.dash || {}).topics || {})[s.id] || {}; // topic -> [right, answered]
    let right = 0, answered = 0; for (const v of Object.values(mine)) { right += v[0]; answered += v[1]; }
    const seen = ((S.me.progress || {})[s.id] || {}).seen || 0;
    const done = !seen ? 0 : Math.min(100, Math.max(1, Math.round(100 * seen / s.qcount))), acc = answered ? Math.round(100 * right / answered) : null;
    const saved = s.access && canNote() ? loadResume()[s.id] : null;
    const rows = topics.map((t, i) => {
      const v = mine[String(t).slice(0, 60)], pc = v && v[1] ? Math.round(100 * v[0] / v[1]) : null, c = counts ? counts[t] : 0, share = counts ? Math.round(100 * c / s.qcount) : 0;
      return `<li class="xrow"><span class="xnum" aria-hidden="true">${i + 1}</span>
        <div class="xtxt"><b class="kh">${esc(t)}</b>
          ${counts ? `<span class="muted">${num(c)} question${c === 1 ? '' : 's'} · ${share < 1 ? 'under 1' : share}% of the questions</span>` : ''}
          <span class="muted">${pc === null ? 'Not practised yet' : `${num(v[1])} answered · <b class="${tone(pc)}">${pc}% right</b>`}</span>
          <div class="bar ${pc === null ? '' : tone(pc)}" aria-hidden="true"><i style="width:${pc || 0}%"></i></div></div>
        ${s.access ? `<div class="xact"><button class="btn sm" type="button" data-tp="${i}" aria-label="Practise ${esc(t)}">Practise</button><button class="btn sm primary" type="button" data-tm="${i}" aria-label="Mock exam in ${esc(t)}">Mock exam</button></div>` : ''}</li>`;
    }).join('');
    view.innerHTML = `
    <section class="hero"><span class="label">Exams</span><h1>Curriculum by exam</h1><p class="sub">Choose your exam. See the topics in its questions, follow your progress and take a mock exam.</p></section>
    ${GROUPS.map(([key, tag]) => { const xs = list.filter(x => groupOf(x) === key); return !xs.length ? '' : `<div class="xgroup"><h2 class="ghead">${tag ? srcTag(xs[0].id) : '<span>Other</span>'}</h2><div class="xtabs" role="group" aria-label="${tag || 'Other'} exams">${xs.map(x => `<button class="xtab" type="button" data-exam="${esc(x.id)}" aria-pressed="${x.id === s.id}"><b>${esc(REAL.quizzes[x.id] ? 'All mixed' : examLabel(x))}</b><span>${num(x.qcount)} questions${x.access ? '' : ' · locked'}</span></button>`).join('')}</div></div>`; }).join('')}
    <section class="card xover" aria-label="About this exam">
      <div class="xtitle"><h2 class="kh">${esc(s.name)}</h2>${s.access ? `<span class="badge">${esc(accessNote(s) || 'Open')}</span>` : '<span class="badge warn">Locked</span>'}</div>
      ${s.desc ? `<p class="muted">${esc(s.desc)}</p>` : ''}
      <div class="ptiles">
        <div class="ptile"><b>${num(s.qcount)}</b><span>Questions</span><small>in this set</small></div>
        <div class="ptile"><b>${split ? topics.length : 1}</b><span>${split ? 'Topics' : 'Mixed set'}</span><small>${split ? 'listed below' : 'not split by topic'}</small></div>
        <div class="ptile"><b>${done}%</b><span>Practised</span><small>${num(seen)} question${seen === 1 ? '' : 's'} seen</small></div>
        <div class="ptile ${acc === null ? '' : tone(acc)}"><b>${acc === null ? '–' : acc + '%'}</b><span>Accuracy</span><small>${answered ? num(answered) + ' answer' + (answered === 1 ? '' : 's') : 'no answers yet'}</small></div></div>
      <div class="xbtns">${s.access ? `<button class="btn primary big" id="xfull" type="button">Full mock exam · ${Math.min(REAL.n, s.qcount)} questions</button><button class="btn big" id="xall" type="button">Practise</button>${saved ? '<button class="btn big" id="xcont" type="button">Continue saved quiz</button>' : ''}`
        : `<button class="btn primary big" id="xunlock" type="button">Get access</button>`}</div>
      ${s.access ? `<p class="hint">Mock exams: 1 minute for each question, answers and score at the end, pass mark ${S.cfg.passMark || 50}%.</p>` : ''}
    </section>
    <section class="card" aria-label="Curriculum"><h2>Topics in this exam set</h2>
      ${split ? `<p class="muted">Largest first.${s.access ? ` A topic’s mock exam has up to ${MOCK_N} questions.` : ''}</p><ol class="xlist">${rows}</ol>`
        : `<p class="muted">One mixed set of ${num(s.qcount)} questions. It is not split into topics${s.access ? ': use the full mock exam or Practise' : ''}.</p>`}</section>`;
    const go = () => { location.hash = '#/s/' + s.id; }, back = () => { S.backTo = '#/exams/' + s.id; };
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
    view.querySelectorAll('[data-exam]').forEach(b => b.onclick = () => { MQ.store.set('mq_exam', b.dataset.exam); location.hash = '#/exams/' + b.dataset.exam; });
    on('xfull', () => { S.real = s.id; back(); go(); });
    on('xall', go);
    on('xcont', () => { S.resumeNow = s.id; go(); });
    on('xunlock', () => { S.unlock = s.id; location.hash = '#/account'; });
    view.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { S.preTopics = [topics[+b.dataset.tp]]; go(); });
    view.querySelectorAll('[data-tm]').forEach(b => b.onclick = () => { S.mock = { id: s.id, topic: topics[+b.dataset.tm] }; back(); go(); });
    if (!s.tc && !counts && s.access) { // older website data: count the questions once, then show the numbers
      const at = location.hash;
      questionsOf(s.id).then(qs => {
        if (!qs.length) return;
        topicCounts[s.id] = qs.reduce((m, q) => { const t = topicOf(q); m[t] = (m[t] || 0) + 1; return m; }, {});
        if (location.hash === at && S.me && !S.quiz) renderExams(arg);
      });
    }
  }
  function startMock(topic) {
    S.pick = { topics: new Set([topic]), count: MOCK_N, mode: 'exam', source: 'all', shuffle: true, time: 0, qtime: 60, qcustom: false };
    const list = shuffle(pool()).slice(0, MOCK_N);
    if (!list.length) { toast('No questions for this topic yet.'); return renderSetup(); }
    S.realRun = true; S.specName = topic; showRules(list);
  }
  /* ---------- my notes: a private note on any question, kept on this device for this student ---------- */
  const notesKey = () => 'mq_notes_' + ((S.me && S.me.user && (S.me.user.username || S.me.user.name)) || 'x');
  const loadNotes = () => { try { return JSON.parse(MQ.store.get(notesKey()) || '{}') || {}; } catch { return {}; } };
  const nk = (sid, id) => sid + '|' + id;
  const canNote = () => !!(S.me && S.me.user.role !== 'guest');
  const getNote = (sid, id) => (loadNotes()[nk(sid, id)] || {}).t || '';
  function putNote(sid, q, text) {
    const all = loadNotes(), k = nk(sid, q.id), t = String(text || '').slice(0, 2000);
    if (!t.trim()) delete all[k]; else all[k] = { t, s: String(q.stem).replace(/\s+/g, ' ').trim().slice(0, 170), p: topicOf(q), a: new Date().toISOString() };
    MQ.store.set(notesKey(), JSON.stringify(all));
  }
  const noteBox = (sid, q) => canNote() ? `<div class="notebox"><label for="nt-${q.id}">✎ My note <span class="muted">(only you can see it · saved on this device)</span></label><textarea id="nt-${q.id}" data-note="${q.id}" maxlength="2000" rows="3" placeholder="Write what you want to remember…">${esc(getNote(sid, q.id))}</textarea><span class="muted saved" aria-live="polite"></span></div>` : '';
  const mnemBox = q => q.mnemonic ? `<div class="mnem"><span class="mnem-h">🧠 Memory tip</span><p>${esc(q.mnemonic)}</p></div>` : '';
  function wireNotes(root, sid) {
    root.querySelectorAll('textarea[data-note]').forEach(ta => {
      const q = Q(+ta.dataset.note), saved = ta.parentElement.querySelector('.saved'); let tm;
      if (!q) return;
      const save = () => { clearTimeout(tm); putNote(sid, q, ta.value); saved.textContent = ta.value.trim() ? 'Saved ✓' : 'Note removed'; };
      ta.oninput = () => { clearTimeout(tm); saved.textContent = ''; tm = setTimeout(save, 500); };
      ta.onchange = save;
    });
  }
  /* ---------- continue another day: the quiz in progress is saved on this device after every step ---------- */
  const resumeKey = () => 'mq_resume_' + ((S.me && S.me.user && (S.me.user.username || S.me.user.name)) || 'x');
  const loadResume = () => { try { return JSON.parse(MQ.store.get(resumeKey()) || '{}') || {}; } catch { return {}; } };
  const putResume = all => { try { MQ.store.set(resumeKey(), JSON.stringify(all)); } catch {} };
  const dropResume = sid => { const all = loadResume(); if (all[sid]) { delete all[sid]; putResume(all); } };
  function saveResume() {
    const z = S.quiz; if (!z || z.finished || S.screen !== 'quiz' || !S.subj || !canNote()) return;
    const now = Date.now(), all = loadResume();
    /* questions not touched yet are stored as a bare id (keeps a 15,000-question quiz small) */
    all[S.subj.subject.id] = { v: 1, t: new Date().toISOString(), began: z.began, spec: z.spec, mode: z.mode, i: z.i, qms: z.qms || 0, minutes: z.minutes || 0, used: now - z.startedAt, left: z.mode === 'exam' ? Math.max(0, z.endsAt - now) : 0,
      items: z.items.map((it, n) => { const live = n === z.i && z.qms && z.qAt && !(z.mode !== 'exam' && it.done) ? now - z.qAt : 0;
        return (it.pick.length || it.done || it.flag || it.spent || live) ? { id: it.id, order: it.order, pick: it.pick, done: !!it.done, ok: it.ok, flag: !!it.flag, timedOut: !!it.timedOut, spent: (it.spent || 0) + live } : it.id; }) };
    putResume(all);
  }
  const resumeIdOf = it => typeof it === 'number' ? it : it && it.id;
  function validResume(sn) {
    if (!sn || sn.v !== 1 || !Array.isArray(sn.items) || !sn.items.length || !S.subj) return false;
    const have = new Map(S.subj.questions.map(q => [q.id, q]));
    return sn.items.every(it => { const q = have.get(resumeIdOf(it)); return q && (typeof it === 'number' || (Array.isArray(it.order) && it.order.length === q.options.length && Array.isArray(it.pick))); });
  }
  const resumeInfo = sn => { const objs = sn.items.filter(it => typeof it === 'object'); return { n: sn.items.length, pos: Math.min((sn.i || 0) + 1, sn.items.length), ans: objs.filter(it => (sn.mode === 'exam' ? it.pick.length : it.done)).length, ok: objs.filter(it => it.ok).length }; };
  function resumeQuiz(sn) {
    if (S.quiz && S.quiz.timer) clearInterval(S.quiz.timer);
    const now = Date.now(), have = new Map(S.subj.questions.map(q => [q.id, q]));
    const items = sn.items.map(it => { if (typeof it === 'object') return { ...it }; const q = have.get(it); return { id: q.id, order: (S.pick.shuffle && !q.keepOrder) ? shuffle(q.options.map((_, i) => i)) : q.options.map((_, i) => i), pick: [], done: false, ok: null }; });
    const z = S.quiz = { mode: sn.mode, i: Math.min(Math.max(0, sn.i || 0), items.length - 1), items, qms: sn.qms || 0 };
    z.startedAt = now - (sn.used || 0); // the clocks wait while the student is away
    z.began = sn.began || z.startedAt; z.spec = sn.spec || ''; S.specName = z.spec || null;
    if (z.mode === 'exam') { z.minutes = sn.minutes || z.items.length; z.endsAt = now + (sn.left || 0); }
    if (z.qms) arrive(z);
    z.timer = setInterval(() => tickClock(z), 500);
    S.screen = 'quiz'; renderQuiz(); window.scrollTo({ top: 0 });
  }
  function resumeCards() {
    if (!canNote()) return '';
    const list = Object.entries(loadResume()).filter(([sid, sn]) => sn && Array.isArray(sn.items) && S.me.subjects.some(s => s.id === sid && s.access));
    if (!list.length) return '';
    return `<section class="card resume" aria-label="Continue your quiz"><span class="label">Continue where you stopped</span><div class="stack">${list.map(([sid, sn]) => { const r = resumeInfo(sn), s = S.me.subjects.find(x => x.id === sid);
      return `<div class="prow"><div class="ptxt"><b class="kh">${esc(s.name)}</b><span class="muted">${sn.mode === 'exam' ? 'Exam' : 'Practice'} · question ${r.pos} of ${r.n} · ${r.ans} answered${sn.mode === 'exam' ? '' : ', ' + r.ok + ' right'} · saved ${esc(fmtDate(sn.t))}</span></div><button class="btn primary sm" data-resume="${esc(sid)}" type="button">Continue</button></div>`; }).join('')}</div></section>`;
  }
  const qtext = s => s % 60 === 0 ? `${s / 60} minute${s === 60 ? '' : 's'}` : `${s} seconds`;
  const QT_PRESETS = [[30, '30 s'], [60, '1 min'], [120, '2 min'], [180, '3 min']];
  function pool() {
    const hist = S.subj.history || {}, topics = S.pick.topics, nt = S.pick.source === 'notes' ? loadNotes() : {}, sid = S.subj.subject.id;
    return S.subj.questions.filter(q => (!topics || topics.has(topicOf(q))) &&
      (S.pick.source === 'all' || (S.pick.source === 'new' && !hist[q.id]) || (S.pick.source === 'missed' && hist[q.id] && hist[q.id][2]) ||
        (S.pick.source === 'notes' && nt[nk(sid, q.id)]) || (S.pick.source === 'tips' && q.mnemonic)));
  }
  const qtNote = () => S.pick.qtime ? `⏱ A countdown of ${qtext(S.pick.qtime)} on every question. ${S.pick.mode === 'exam' ? 'When it ends you move on to the next question.' : 'When it ends the answer is shown and the question counts as missed.'}` : 'No countdown on each question.';
  function renderSetup() {
    renderNav();
    const { subject, questions, history } = S.subj, hist = history || {};
    const topics = [...new Set(questions.map(topicOf))];
    if (!S.pick.topics) S.pick.topics = new Set(topics);
    const counts = Object.fromEntries(topics.map(t => [t, questions.filter(q => topicOf(q) === t).length]));
    const P = pool(), n = S.pick.count === 0 ? P.length : Math.min(S.pick.count, P.length);
    const seen = Object.keys(hist).length, missed = Object.values(hist).filter(h => h[2]).length, fresh = questions.length - seen;
    const ntAll = canNote() ? loadNotes() : {}, withNotes = canNote() ? questions.filter(q => ntAll[nk(subject.id, q.id)]).length : -1, withTips = questions.filter(q => q.mnemonic).length;
    const rs = canNote() ? loadResume()[subject.id] : null, rsOk = !!rs && validResume(rs); if (rs && !rsOk) dropResume(subject.id);
    const resumeCard = rsOk ? (() => { const r = resumeInfo(rs); return `<section class="card narrow resume" aria-label="Continue your quiz"><span class="label">Continue where you stopped</span><h2>${rs.mode === 'exam' ? 'Exam' : 'Practice'} · question ${r.pos} of ${r.n}</h2>
      <p class="muted">${r.ans} answered${rs.mode === 'exam' ? ` · ${clockText(rs.left)} left on the clock (it waits while you are away)` : ' · ' + r.ok + ' right'} · saved ${esc(fmtDate(rs.t))}</p>
      <div class="actions"><button class="btn ghost" id="rdisc" type="button">Discard it</button><button class="btn primary big" id="rcont" type="button">Continue</button></div>
      <p class="muted" style="font-size:12.5px;margin:0">Starting a new quiz below replaces this saved one.</p></section>`; })() : '';
    /* two choices and Start are in view; topics and the rarely used settings are folded, each showing what is chosen */
    const picked = topics.filter(t => S.pick.topics.has(t));
    const topicText = picked.length === topics.length ? `All ${topics.length}` : !picked.length ? 'None chosen' : picked.length <= 2 ? picked.join(', ') : `${picked.length} of ${topics.length}`;
    const srcText = { all: 'all questions', new: 'not seen yet', missed: 'missed before', notes: 'with my notes', tips: 'with a memory tip' }[S.pick.source];
    const moreText = `${S.pick.qtime ? qtext(S.pick.qtime) + ' each' : 'no timer'}${S.pick.source === 'all' ? '' : ' · ' + srcText}`;
    const fold = (key, title, chosen, open, body) => `<details class="fold" data-fold="${key}"${open ? ' open' : ''}><summary><b>${title}</b><span>${esc(chosen)}</span></summary><div class="stack">${body}</div></details>`;
    view.innerHTML = `
    <section class="hero setuphero"><a href="#/" class="muted">← Library</a>${srcTag(subject.id)}<h1>${esc(subject.name)}</h1><p class="sub">${esc(descText(subject))}</p></section>
    ${resumeCard}
    <section class="card narrow setupcard" aria-label="Quiz settings">
      <div class="stack"><span class="label">1 · How many questions?</span><div class="seg" role="group">${[10, 20, 40, 0].map(c => `<button type="button" data-count="${c}" aria-pressed="${S.pick.count === c}">${c || 'All'}</button>`).join('')}</div></div>
      <div class="stack"><span class="label">2 · Practice or exam?</span><div class="seg modeseg" role="group"><button type="button" data-mode="practice" aria-pressed="${S.pick.mode === 'practice'}"><b>Practice</b><small>answer after each</small></button><button type="button" data-mode="exam" aria-pressed="${S.pick.mode === 'exam'}"><b>Exam</b><small>answers at the end</small></button></div>
        ${S.pick.mode === 'exam' ? `<span class="muted" style="font-size:13.5px">⏱ ${P.length ? `${S.pick.time || n} minute${(S.pick.time || n) === 1 ? '' : 's'} for ${n} question${n === 1 ? '' : 's'}. ` : ''}Pass mark ${S.cfg.passMark || 50}%. When time ends, the exam closes and is marked.</span>` : ''}</div>
      ${topics.length > 1 ? fold('topics', 'Topics', topicText, S.topicsOpen || !picked.length, `<div class="row"><span class="muted">Tap a topic to add or remove it</span><button class="btn ghost sm" id="allT" type="button">${S.pick.topics.size === topics.length ? 'Clear all' : 'Select all'}</button></div>
        <div class="chips">${topics.map(t => `<button class="chip" type="button" data-topic="${esc(t)}" aria-pressed="${S.pick.topics.has(t)}">${esc(t)} <span class="mono">${counts[t]}</span></button>`).join('')}</div>`) : ''}
      ${fold('more', 'More options', moreText, S.moreOpen || S.pick.source !== 'all', `
        ${S.pick.mode === 'exam' ? `<div class="stack"><span class="label">Total exam time</span><div class="seg" role="group">${[[0, '1 min per question'], [30, '30 min'], [60, '60 min'], [90, '90 min']].map(([m, t]) => `<button type="button" data-time="${m}" aria-pressed="${S.pick.time === m}">${t}</button>`).join('')}</div></div>` : ''}
        <div class="stack"><span class="label">Time for each question</span><div class="seg" role="group">${QT_PRESETS.map(([s, t]) => `<button type="button" data-qt="${s}" aria-pressed="${!S.pick.qcustom && S.pick.qtime === s}">${t}</button>`).join('')}<button type="button" data-qt="c" aria-pressed="${!!S.pick.qcustom}">Your own</button><button type="button" data-qt="0" aria-pressed="${!S.pick.qcustom && S.pick.qtime === 0}">No timer</button></div>
          ${S.pick.qcustom ? `<div class="field" style="max-width:240px"><label for="qtc">Seconds for each question (10 to 600)</label><input id="qtc" type="number" min="10" max="600" step="5" inputmode="numeric" value="${S.pick.qtime}"></div>` : ''}
          <span class="muted" style="font-size:13.5px" id="qtnote">${qtNote()}</span></div>
        <div class="stack"><span class="label">Draw from</span><div class="seg" role="group"><button type="button" data-source="all" aria-pressed="${S.pick.source === 'all'}">All</button><button type="button" data-source="new" aria-pressed="${S.pick.source === 'new'}" ${fresh ? '' : 'disabled'}>Not seen yet (${fresh})</button><button type="button" data-source="missed" aria-pressed="${S.pick.source === 'missed'}" ${missed ? '' : 'disabled'}>Missed before (${missed})</button>${withNotes >= 0 ? `<button type="button" data-source="notes" aria-pressed="${S.pick.source === 'notes'}" ${withNotes ? '' : 'disabled'}>With my notes (${withNotes})</button>` : ''}${withTips ? `<button type="button" data-source="tips" aria-pressed="${S.pick.source === 'tips'}">With a memory tip (${withTips})</button>` : ''}</div></div>
        <label class="toggle"><input type="checkbox" id="shuf" ${S.pick.shuffle ? 'checked' : ''}> Shuffle the answer order</label>`)}
      <div class="startrow"><button class="btn primary big startbig" id="start" type="button" ${P.length ? '' : 'disabled'}>Start quiz</button>
        <span class="muted">${P.length ? `${n} random question${n === 1 ? '' : 's'} from a pool of ${P.length}` : 'No questions match these settings'}</span></div>
    </section>`;
    view.querySelectorAll('[data-fold]').forEach(d => {
      d.ontoggle = () => { S[d.dataset.fold + 'Open'] = d.open; };
      d.querySelector('summary').onclick = () => { if (!d.open) setTimeout(() => scrollUnderBar(d), 30); }; // opening: move it up, or it would open behind the Start button
    });
    const save = () => pref.set({ count: S.pick.count, mode: S.pick.mode, shuffle: S.pick.shuffle, time: S.pick.time, qtime: S.pick.qtime, qcustom: S.pick.qcustom });
    view.querySelectorAll('[data-qt]').forEach(b => b.onclick = () => { const v = b.dataset.qt; if (v === 'c') { S.pick.qcustom = true; if (!(S.pick.qtime >= 10)) S.pick.qtime = 60; } else { S.pick.qcustom = false; S.pick.qtime = +v; } save(); renderSetup(); });
    const qtc = document.getElementById('qtc');
    if (qtc) { // typed seconds: no re-draw while typing, so the Start button never moves under the finger
      qtc.oninput = () => { const v = Math.round(+qtc.value); if (v >= 10 && v <= 600) { S.pick.qtime = v; save(); } document.getElementById('qtnote').textContent = qtNote(); };
      qtc.onchange = () => { const v = Math.min(600, Math.max(10, Math.round(+qtc.value) || 60)); qtc.value = v; S.pick.qtime = v; save(); document.getElementById('qtnote').textContent = qtNote(); };
    }
    view.querySelectorAll('[data-time]').forEach(b => b.onclick = () => { S.pick.time = +b.dataset.time; save(); renderSetup(); });
    view.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => { const t = b.dataset.topic; S.pick.topics.has(t) ? S.pick.topics.delete(t) : S.pick.topics.add(t); renderSetup(); });
    const all = document.getElementById('allT'); if (all) all.onclick = () => { S.pick.topics = S.pick.topics.size === topics.length ? new Set() : new Set(topics); renderSetup(); };
    view.querySelectorAll('[data-count]').forEach(b => b.onclick = () => { S.pick.count = +b.dataset.count; save(); renderSetup(); });
    view.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { S.pick.mode = b.dataset.mode; save(); renderSetup(); });
    view.querySelectorAll('[data-source]').forEach(b => b.onclick = () => { S.pick.source = b.dataset.source; renderSetup(); });
    document.getElementById('shuf').onchange = e => { S.pick.shuffle = e.target.checked; save(); };
    const rcont = document.getElementById('rcont'); if (rcont) rcont.onclick = () => resumeQuiz(rs);
    const rdisc = document.getElementById('rdisc'); if (rdisc) rdisc.onclick = () => { if (confirm('Discard the saved quiz? The answers in it will be lost.')) { dropResume(subject.id); renderSetup(); } };
    document.getElementById('start').onclick = () => { S.specName = null; const list = shuffle(P).slice(0, S.pick.count === 0 ? P.length : S.pick.count); if (S.pick.mode === 'exam') showRules(list); else startQuiz(list); };
  }
  /* exam rules page: shown before every exam starts; the clock only starts when the student presses Start */
  function showRules(list) {
    S.screen = 'rules'; renderNav();
    const mins = S.pick.time || list.length, pass = S.cfg.passMark || 50, need = Math.ceil(list.length * pass / 100);
    const kept = canNote() && loadResume()[S.subj.subject.id];
    view.innerHTML = `<section class="card narrow rules"><span class="label">Exam rules</span><h1 style="margin:0">${esc(S.subj.subject.name)}</h1>${S.specName ? `<p class="kh"><b>${esc(S.specName)}</b></p>` : ''}
      ${kept ? '<p class="hint">You have a saved quiz here. Starting this exam replaces it.</p>' : ''}
      <div class="facts"><div><b>${list.length}</b><span>question${list.length === 1 ? '' : 's'}</span></div><div><b>${mins}</b><span>minute${mins === 1 ? '' : 's'}</span></div><div><b>${pass}%</b><span>to pass (${need} correct)</span></div></div>
      <ul class="ruleslist">
        <li>There is <b>one clock</b> for the whole exam. It starts when you press <b>Start exam</b>. If you leave, it waits, and you continue from the same time later.</li>
        ${S.pick.qtime ? `<li>Each question also has its <b>own countdown of ${qtext(S.pick.qtime)}</b>. When it reaches 0:00 you are moved to the <b>next question</b> automatically. You can still come back from the question map.</li>` : ''}
        <li>You can go back, change answers, and flag questions for review with the <b>question map</b>.</li>
        <li>Nothing is marked until you <b>submit</b>. You see the right answers after you finish.</li>
        <li>Questions you leave <b>unanswered count as wrong</b>.</li>
        <li>When the time ends, the exam <b>closes and is marked automatically</b>.</li></ul>
      <div class="actions"><button class="btn" id="rback" type="button">Back</button><button class="btn primary big" id="rstart" type="button">Start exam</button></div></section>`;
    document.getElementById('rback').onclick = () => { S.screen = null; if (S.realRun) { S.realRun = false; location.hash = S.rulesBack || '#/'; } else renderSetup(); };
    document.getElementById('rstart').onclick = () => { S.realRun = false; startQuiz(list); };
    window.scrollTo({ top: 0 });
  }

  /* ---------- quiz ---------- */
  const Q = id => S.subj.questions.find(q => q.id === id);
  /* Exam mode is timed: 1 minute per question, one clock for the whole exam. The clock counts down to a fixed end time, so it stays right even if the tab sleeps. */
  const clockText = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60, p = n => String(n).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`; };
  /* Every question can have its own countdown (z.qms; the student sets it, default 1 minute, 0 = none). Time spent on a question is added up (in an exam, going back continues what is left).
     Exam: when it runs out while the student is on the question, the app moves on by itself. Practice: the answer is shown and the question counts as missed. */
  const qLeft = z => z.qms - ((z.items[z.i].spent || 0) + (Date.now() - z.qAt));
  const qRemain = z => { const it = z.items[z.i]; return z.mode !== 'exam' && it.done ? z.qms - (it.spent || 0) : qLeft(z); }; // practice: the clock stops once the question is answered
  const arrive = z => { z.qAt = Date.now(); z.qAuto = (z.items[z.i].spent || 0) < z.qms; }; // no auto-move on a question whose time is already used up
  const leave = z => { const it = z.items[z.i]; it.spent = (it.spent || 0) + (Date.now() - z.qAt); };
  function tickClock(z) {
    if (S.quiz !== z || z.finished || S.screen !== 'quiz') { clearInterval(z.timer); return; }
    const el = document.getElementById('clock');
    if (z.mode === 'exam') {
      const left = z.endsAt - Date.now();
      if (el) { el.textContent = clockText(left); el.parentElement.classList.toggle('low', left <= 60000); }
      if (left <= 0) { clearInterval(z.timer); z.timeUp = true; finish(true); return; }
    } else if (el) el.textContent = clockText(Math.floor((Date.now() - z.startedAt) / 1000) * 1000); // practice: a stopwatch (time used), no limit
    if (!z.qms) return;
    const it = z.items[z.i], ql = qRemain(z), qc = document.getElementById('qclock');
    if (qc) { qc.textContent = clockText(Math.max(0, ql)); qc.parentElement.classList.toggle('low', ql <= Math.min(10000, z.qms / 3)); }
    if (!(z.qAuto && ql <= 0 && !z.confirming && !(z.mode !== 'exam' && it.done))) return;
    z.qAuto = false;
    if (z.mode === 'exam') { if (z.i + 1 < z.items.length) { toast('Time for that question ended. Next question.'); goTo(z.i + 1); } }
    else { leave(z); it.done = true; it.timedOut = true; it.ok = isRight(Q(it.id), it.pick); toast('Time is up for this question.'); renderQuiz(); } // practice: show the answer, counts as missed unless the picked answer was already right
  }
  function startQuiz(list, standardTime) {
    if (S.quiz && S.quiz.timer) clearInterval(S.quiz.timer);
    const z = S.quiz = { mode: S.pick.mode, i: 0, items: list.map(q => ({ id: q.id, order: (S.pick.shuffle && !q.keepOrder) ? shuffle(q.options.map((_, i) => i)) : q.options.map((_, i) => i), pick: [], done: false, ok: null })) };
    z.startedAt = z.began = Date.now(); z.qms = (S.pick.qtime || 0) * 1000; S.showMissed = false; z.spec = S.specName || '';
    if (z.mode === 'exam') { z.minutes = (!standardTime && S.pick.time) ? S.pick.time : z.items.length; z.endsAt = z.startedAt + z.minutes * 60000; }
    if (z.qms) arrive(z);
    z.timer = setInterval(() => tickClock(z), 500); // exam: countdown; practice: stopwatch
    S.screen = 'quiz'; renderQuiz(); window.scrollTo({ top: 0 });
  }
  const isRight = (q, pick) => !pick.length ? false : q.type === 'multi' ? pick.length === q.answer.length && pick.every(p => q.answer.includes(p)) : pick.length === 1 && q.answer.includes(pick[0]);
  /* ---------- exam-style screen, like the university's Moodle exam: grey info box, light-blue question, red flag, quiz navigation ---------- */
  const KL = ['ក', 'ខ', 'គ', 'ឃ', 'ង', 'ច', 'ឆ', 'ជ', 'ឈ', 'ញ'];
  const isKh = q => /[ក-៿]/.test(q.stem);
  const labelOf = (q, pos) => isKh(q) ? KL[pos] : LET[pos].toLowerCase(); // Khmer questions are lettered ក ខ គ ឃ, the others a b c d
  const promptOf = q => q.type === 'multi' ? (isKh(q) ? 'សូមជ្រើសរើសចម្លើយមួយ ឬច្រើន' : 'Select one or more:') : (isKh(q) ? 'សូមជ្រើសរើសចម្លើយតែមួយគត់' : 'Select one:');
  const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pole" d="M5 3v18"/><path class="cloth" d="M6.5 4.5c4-2 6.5 2 12 0l-2.8 4.8 2.8 4.8c-5.500 2-8-2-12 0z"/></svg>';
  function answersHtml(q, it, reveal) {
    const multi = q.type === 'multi';
    return `<div class="answers" role="${multi ? 'group' : 'radiogroup'}" aria-label="Answers">${it.order.map((oi, pos) => {
      const sel = it.pick.includes(oi), corr = q.answer.includes(oi), cls = !reveal ? '' : corr ? ' good' : sel ? ' bad' : '';
      const res = !reveal ? '' : corr ? '✓<span class="sronly"> correct answer</span>' : sel ? '✗<span class="sronly"> your answer, not correct</span>' : '';
      return `<button type="button" class="aopt${cls}" data-oi="${oi}" role="${multi ? 'checkbox' : 'radio'}" aria-checked="${sel}" ${reveal ? 'disabled' : ''}><span class="dot${multi ? ' sq' : ''}" aria-hidden="true"></span><span class="al">${labelOf(q, pos)}</span><span class="t">${esc(q.options[oi])}</span><span class="res">${res}</span></button>`;
    }).join('')}</div>`;
  }
  function outcomeHtml(q, it) {
    const head = it.ok ? 'Your answer is correct.' : it.timedOut ? 'Time is up.' : it.pick.length ? 'Your answer is not correct.' : 'Not answered.';
    const lead = q.type === 'any' ? 'Any of these is accepted' : q.answer.length > 1 ? 'The correct answers are' : 'The correct answer is';
    return `<div class="outcome ${it.ok ? 'ok' : 'no'}" aria-live="polite"><b class="ohead">${head}</b><p>${lead}: <b>${q.answer.map(oi => labelOf(q, it.order.indexOf(oi)) + '. ' + esc(q.options[oi])).join(' · ')}</b></p>${q.explain ? `<p>${esc(q.explain)}</p>` : ''}${q.note ? `<p class="note">${esc(q.note)} The answer shown here was corrected.</p>` : ''}${q.flag === 'added' ? '<p class="note">Added answer: the original source had no marked answer for this question.</p>' : ''}</div>`;
  }
  /* one question: the grey info box on the left, the light-blue box with the answers on the right */
  function queHtml(q, it, n, o) {
    const flagIn = `${FLAG}<span>${o.flagBtn ? (it.flag ? 'Remove flag' : 'Flag<span class="wq"> question</span>') : 'Flagged'}</span>`; // phones say just "Flag"
    const flag = o.flagBtn ? `<button class="qflag" id="flag" type="button" aria-pressed="${!!it.flag}">${flagIn}</button>` : it.flag ? `<span class="qflag" aria-pressed="true">${flagIn}</span>` : '';
    return `<div class="que" id="que-${n}"><aside class="qinfo"><h2 class="qno">Question <b>${n + 1}</b>${o.total ? `<small> of ${o.total.toLocaleString('en-US')}</small>` : ''}</h2><span class="qstate ${o.tone || ''}">${o.state}</span><span class="qmark${o.reveal ? '' : ' base'}">${o.mark}</span>${flag}<span class="qmeta">${q.code ? esc(q.code) + ' · ' : ''}${esc(topicOf(q))}${q.page ? ' · Ref p. ' + esc(q.page) : ''}</span></aside>
      <div class="qbody"><div class="qbox">${o.cheer ? `<div class="wishrow">${srcTag(S.subj.subject.id)}<span class="cheer kh" lang="km">ខ្ញុំនឹងប្រឡងជាប់</span></div>` : srcTag(S.subj.subject.id)}<p class="stem">${esc(q.stem)}</p>
        ${q.img && q.img.length ? `<div class="figs">${q.img.map(s => `<button type="button" data-zoom="${esc(MQ.imgUrl(s))}" aria-label="Enlarge image"><img src="${esc(MQ.imgUrl(s))}" alt="Image for question ${n + 1}" loading="lazy"></button>`).join('')}</div>` : ''}
        ${q.khmer ? '<p><span class="badge warn">Translated from Khmer</span></p>' : ''}
        <p class="qprompt">${promptOf(q)}</p>${answersHtml(q, it, o.reveal)}${o.clear ? '<button class="clearchoice" id="clr" type="button">Clear my choice</button>' : ''}</div>${o.after || ''}</div></div>`;
  }
  /* quiz navigation: a numbered box for every question, 100 boxes to a page */
  const NAVPAGE = 100;
  function navHtml(z, review, page, count, foot) {
    const total = z.items.length, pages = Math.ceil(total / NAVPAGE), from = page * NAVPAGE;
    const cells = z.items.slice(from, from + NAVPAGE).map((x, k) => {
      const n = from + k, marked = review || z.mode !== 'exam' ? x.done : false;
      const st = marked ? (x.ok ? ' ok' : ' no') : z.mode === 'exam' && x.pick.length ? ' saved' : '';
      const words = marked ? (x.ok ? ', correct' : ', not correct') : x.pick.length ? ', answered' : ', not answered';
      return `<button type="button" class="nq${st}${x.flag ? ' flg' : ''}${!review && n === z.i ? ' cur' : ''}" data-go="${n}" aria-label="Question ${n + 1}${words}${x.flag ? ', flagged' : ''}" ${!review && n === z.i ? 'aria-current="true"' : ''}>${n + 1}</button>`;
    }).join('');
    const pager = pages > 1 ? `<div class="navpager"><button class="btn sm" type="button" data-navpg="${page - 1}" aria-label="Earlier questions" ${page ? '' : 'disabled'}>‹</button><span class="muted">${from + 1}–${Math.min(total, from + NAVPAGE)} of ${total}</span><button class="btn sm" type="button" data-navpg="${page + 1}" aria-label="Later questions" ${page + 1 < pages ? '' : 'disabled'}>›</button></div>` : '';
    return `<aside class="qnav" aria-label="Quiz navigation"><h3>Quiz navigation</h3><span class="muted navcount">${count}</span><div class="navgrid">${cells}</div>${pager}${foot}</aside>`;
  }
  const wireZoom = () => view.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => { const d = document.getElementById('zoom'); document.getElementById('zoomImg').src = b.dataset.zoom; try { d.showModal(); } catch { d.setAttribute('open', ''); } });
  /* the page before submitting an exam: every question and whether it has an answer */
  function summaryHtml(z, unanswered, flagged) {
    const total = z.items.length, rows = z.items.map((x, n) => ({ x, n })).filter(r => total <= 200 || !r.x.pick.length || r.x.flag).slice(0, 200);
    return `<section class="card narrow summary" role="region" aria-label="Summary of attempt"><h2>Summary of attempt</h2>
      <p>${unanswered ? `<b>${unanswered} unanswered</b> question${unanswered === 1 ? '' : 's'} will count as wrong. ` : 'You answered every question. '}${flagged ? `You flagged <b>${flagged}</b> for review. ` : ''}After you submit, you cannot change your answers.</p>
      <div class="actions"><button class="btn" id="keep" type="button">Return to attempt</button><button class="btn primary" id="submit" type="button">Submit all and finish</button></div>
      ${rows.length ? `<div class="tablewrap"><table><thead><tr><th>Question</th><th>Status</th></tr></thead><tbody>${rows.map(({ x, n }) => `<tr><td><button type="button" class="linkbtn" data-go="${n}" aria-label="Go to question ${n + 1}">${n + 1}</button></td><td>${x.pick.length ? 'Answer saved' : '<b>Not yet answered</b>'}${x.flag ? ' <span class="flagtag">⚑ Flagged</span>' : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
  }
  function renderQuiz() {
    const z = S.quiz, it = z.items[z.i], q = Q(it.id), total = z.items.length, exam = z.mode === 'exam', reveal = !exam && it.done;
    const answered = exam ? z.items.filter(x => x.pick.length).length : z.items.filter(x => x.done).length, right = z.items.filter(x => x.ok).length, multi = q.type === 'multi';
    const flagged = z.items.filter(x => x.flag).length, unanswered = total - answered, last = z.i + 1 >= total;
    quizScreen();
    /* the time bar is pinned under the top menu, so the time is always in view while scrolling */
    const ql = z.qms ? qRemain(z) : 0;
    const qgrp = z.qms ? `<span class="tgrp"><span class="muted">Question</span><span class="clock${ql <= Math.min(10000, z.qms / 3) ? ' low' : ''}" role="timer" aria-label="Time left for this question"><span aria-hidden="true">⏱</span> <b id="qclock" class="mono">${clockText(Math.max(0, ql))}</b></span></span>` : '';
    const tgrp = exam
      ? `<span class="tgrp"><span class="muted">${z.qms ? 'Exam' : 'Time left'}</span><span class="clock" role="timer" aria-label="Time left for the whole exam"><span aria-hidden="true">⏱</span> <b id="clock" class="mono">${clockText(z.endsAt - Date.now())}</b></span></span>`
      : `<span class="tgrp"><span class="muted">Time used</span><span class="clock watch" role="timer" aria-label="Time used"><span aria-hidden="true">⏱</span> <b id="clock" class="mono">${clockText(Math.floor((Date.now() - z.startedAt) / 1000) * 1000)}</b></span></span>`;
    const timebar = `<div class="timebar wide${z.qms ? ' exam' : ''}" id="timebar">${qgrp}${tgrp}<span class="qtrack" role="progressbar" aria-label="Questions answered" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${answered}"><i style="width:${total ? 100 * answered / total : 0}%"></i></span></div>`;
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
    if (exam && z.confirming) {
      view.innerHTML = timebar + summaryHtml(z, unanswered, flagged);
      on('keep', () => { z.confirming = false; renderQuiz(); window.scrollTo({ top: 0 }); }); on('submit', () => finish(false));
      view.querySelectorAll('[data-go]').forEach(b => b.onclick = () => goTo(+b.dataset.go));
      setBar(); saveResume(); return;
    }
    const state = reveal ? (it.ok ? 'Correct' : it.pick.length ? 'Incorrect' : 'Time is up') : it.pick.length ? (exam ? 'Answer saved' : 'Not yet checked') : 'Not yet answered';
    const after = `${reveal ? outcomeHtml(q, it) + mnemBox(q) + noteBox(S.subj.subject.id, q) : ''}
      <div class="qbtns"><button class="btn" id="prev" type="button" ${z.i ? '' : 'disabled'}>Previous<span class="pg"> page</span></button>
      <button class="btn qmapbtn" id="tomap" type="button" aria-label="Question map, question ${z.i + 1} of ${total}">${z.i + 1}/${total}</button>
      <span class="qnext">${!exam && !it.done && multi ? `<button class="btn primary" id="check" type="button" ${it.pick.length ? '' : 'disabled'}>Check<span class="pg"> answer</span></button>` : ''}<button class="btn ${!exam && !it.done ? '' : 'primary'}" id="next" data-ic="${last ? 'flag' : 'right'}" type="button">${last ? 'Finish<span class="pg"> attempt …</span>' : 'Next<span class="pg"> page</span>'}</button></span></div>`;
    const page = z.navPg ?? Math.floor(z.i / NAVPAGE);
    const count = exam ? `${answered} / ${total} answered${flagged ? ' · ' + flagged + ' flagged' : ''}` : `${right} / ${answered} correct · ${total} question${total === 1 ? '' : 's'}${flagged ? ' · ' + flagged + ' flagged' : ''}`;
    const foot = `<button class="linkbtn navfinish" id="finishx" type="button">Finish attempt …</button>
      <p class="muted navhint">Keys: ${LET.slice(0, q.options.length).toLowerCase().split('').join(' ')} · ← →</p>
      ${canNote() ? `<p class="muted navhint">Your place is saved on this device. ${exam ? 'If you leave, the clock waits and you continue from the Library.' : 'You can leave now and continue another day from the Library.'}</p>` : ''}`;
    view.innerHTML = `${timebar}<div class="mq"><section class="mq-main" aria-label="Question">${queHtml(q, it, z.i, { state, tone: reveal ? (it.ok ? 'ok' : 'no') : '', mark: reveal ? `Mark ${it.ok ? '1.00' : '0.00'} out of 1.00` : 'Base mark 1.00', reveal, flagBtn: true, clear: exam && it.pick.length > 0, after, total, cheer: true })}</section>${navHtml(z, false, page, count, foot)}</div>`;
    view.querySelectorAll('.aopt').forEach(b => b.onclick = () => choose(+b.dataset.oi));
    wireNotes(view, S.subj.subject.id); wireZoom();
    on('prev', () => goTo(z.i - 1)); on('next', next); on('check', check);
    on('flag', () => { it.flag = !it.flag; renderQuiz(); }); on('clr', () => { it.pick = []; renderQuiz(); });
    on('finishx', () => { if (exam) { z.confirming = true; renderQuiz(); window.scrollTo({ top: 0 }); } else finish(true); });
    view.querySelectorAll('[data-go]').forEach(b => b.onclick = () => goTo(+b.dataset.go));
    view.querySelectorAll('[data-navpg]').forEach(b => b.onclick = () => { z.navPg = +b.dataset.navpg; renderQuiz(); });
    on('tomap', () => { const map = view.querySelector('.qnav'); if (map) scrollUnderBar(map); });
    setBar(); saveResume();
  }
  function goTo(n) {
    const z = S.quiz; if (!z || n < 0 || n >= z.items.length) return;
    if (z.mode === 'exam' || !z.items[z.i].done) leave(z); // practice: an answered question's clock already stopped
    z.i = n; z.confirming = false; z.navPg = null; arrive(z); renderQuiz(); window.scrollTo({ top: 0 });
  }
  function choose(oi) {
    const z = S.quiz, it = z.items[z.i], q = Q(it.id); if (z.mode === 'practice' && it.done) return;
    if (z.confirming) return;
    if (q.type === 'multi') it.pick = it.pick.includes(oi) ? it.pick.filter(x => x !== oi) : [...it.pick, oi]; else it.pick = [oi];
    if (z.mode === 'practice' && q.type !== 'multi') { check(); return; } renderQuiz();
  }
  function check() { const z = S.quiz, it = z.items[z.i], q = Q(it.id); if (!it.pick.length || it.done) return; if (z.qms) leave(z); it.done = true; it.ok = isRight(q, it.pick); renderQuiz(); }
  function next() {
    const z = S.quiz;
    if (z.i + 1 < z.items.length) goTo(z.i + 1);
    else if (z.mode === 'exam') { z.confirming = true; renderQuiz(); window.scrollTo({ top: 0 }); } // exam: moving on never marks; the last question opens the summary
    else finish(false);
  }
  function finish(early) {
    const z = S.quiz; if (z.timer) clearInterval(z.timer);
    z.finishedAt = Date.now(); dropResume(S.subj.subject.id); // a finished quiz no longer needs its saved place
    if (z.mode === 'exam') z.items.forEach(it => { it.done = true; it.ok = isRight(Q(it.id), it.pick); }); // like a real exam: everything is marked at the end, unanswered counts as wrong
    S.screen = 'results'; z.finished = true; z.navPg = null; S.rpage = 0; renderResults(); window.scrollTo({ top: 0 });
    const results = z.items.filter(x => x.done && (z.mode !== 'exam' || x.pick.length)).map(x => ({ id: x.id, ok: !!x.ok })); // unanswered exam questions are not saved as "seen"
    if (results.length) { // keep the local history current, then save online
      for (const r of results) { const h = S.subj.history[r.id] || [0, 0, 0]; h[0]++; if (r.ok) { h[1]++; h[2] = 0; } else h[2] = 1; S.subj.history[r.id] = h; }
      const topics = {}; for (const it of z.items) if (it.done && (z.mode !== 'exam' || it.pick.length)) { const t = topicOf(Q(it.id)), c = (topics[t] = topics[t] || [0, 0]); c[1]++; if (it.ok) c[0]++; }
      const rightN = results.filter(r => r.ok).length, exam = z.mode === 'exam' ? { n: z.items.length, pass: z.items.length > 0 && 100 * rightN / z.items.length >= (S.cfg.passMark || 50) } : undefined;
      saveProgress({ sid: S.subj.subject.id, mode: z.mode, results, topics, exam });
    }
  }
  async function saveProgress(p) {
    try { await api('/progress', { method: 'POST', body: p }); api('/me').then(m => { S.me = m; }).catch(() => {}); }
    catch (e) { if (e.offline) { const q = JSON.parse(MQ.store.get('mq_pending') || '[]'); q.push(p); MQ.store.set('mq_pending', JSON.stringify(q.slice(-20))); } }
  }
  async function flushPending() {
    let q = []; try { q = JSON.parse(MQ.store.get('mq_pending') || '[]'); } catch {}
    if (!q.length) return; MQ.store.set('mq_pending', '[]');
    for (const p of q) await saveProgress(p);
  }
  /* the result, like the university exam: Status, Started, Completed, Duration, Marks, Grade, then every question with its answer */
  const WDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const longWhen = t => { const d = new Date(t); return `${WDAY[d.getDay()]}, ${d.getDate()} ${MONTH[d.getMonth()]} ${d.getFullYear()}, ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`; };
  const durText = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60, w = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`; return [h ? w(h, 'hour') : '', m ? w(m, 'min') : '', r || (!h && !m) ? w(r, 'sec') : ''].filter(Boolean).join(' '); };
  function renderResults() {
    const z = S.quiz, done = z.items.filter(x => x.done), right = done.filter(x => x.ok).length, wrong = done.filter(x => !x.ok), pct = done.length ? Math.round(100 * right / done.length) : 0;
    const exam = z.mode === 'exam', used = (exam ? Math.min(z.finishedAt, z.endsAt) : z.finishedAt) - z.startedAt;
    quizScreen();
    const by = {}; for (const it of done) { const t = topicOf(Q(it.id)); by[t] = by[t] || [0, 0]; by[t][1]++; if (it.ok) by[t][0]++; }
    const rows = [['Status', 'Finished'], ['Started', esc(longWhen(z.began))], ['Completed', esc(longWhen(z.finishedAt))], ['Duration', durText(used)],
      ['Marks', `${right.toFixed(2)}/${done.length.toFixed(2)}`], ['Grade', `<b>${(done.length ? 10 * right / done.length : 0).toFixed(2)}</b> out of 10.00 (<b>${pct}</b>%)`]];
    const list = z.items.map((it, n) => ({ it, n })).filter(r => r.it.done && (!S.showMissed || !r.it.ok));
    const pages = Math.max(1, Math.ceil(list.length / NAVPAGE)), page = Math.min(S.rpage || 0, pages - 1); S.rpage = page;
    const blocks = list.slice(page * NAVPAGE, (page + 1) * NAVPAGE).map(({ it, n }) => { const q = Q(it.id);
      return queHtml(q, it, n, { state: it.ok ? 'Correct' : it.pick.length ? 'Incorrect' : 'Not answered', tone: it.ok ? 'ok' : 'no', mark: `Mark ${it.ok ? '1.00' : '0.00'} out of 1.00`, reveal: true, after: outcomeHtml(q, it) + mnemBox(q) + noteBox(S.subj.subject.id, q) }); }).join('');
    const pager = pages > 1 ? `<div class="qbtns"><button class="btn" type="button" data-rpg="${page - 1}" ${page ? '' : 'disabled'}>Previous page</button><span class="muted">Page ${page + 1} of ${pages}</span><button class="btn" type="button" data-rpg="${page + 1}" ${page + 1 < pages ? '' : 'disabled'}>Next page</button></div>` : '';
    const navPg = z.navPg ?? page;
    view.innerHTML = `<section class="card result"><span class="label">${exam ? 'Exam' : 'Practice'} review · <span class="kh">${esc(z.spec || S.subj.subject.name)}</span></span>
      <div class="tablewrap"><table class="rsum"><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>
      ${exam ? (() => { const pm = S.cfg.passMark || 50, ok = done.length && right * 100 >= pm * done.length; return `<div class="verdictbar ${ok ? 'pass' : 'fail'}" role="status"><b>${ok ? 'PASSED' : 'FAILED'}</b><span>Score ${pct}% · pass mark ${pm}%</span></div>`; })() : ''}
      ${z.timeUp ? `<p class="timeup"><b>Time is up.</b> Your ${z.minutes} minute${z.minutes === 1 ? '' : 's'} ended, so the exam was closed and marked.</p>` : ''}
      ${exam && done.some(x => !x.pick.length) ? `<p class="muted">You answered ${done.filter(x => x.pick.length).length} of ${z.items.length} questions; unanswered questions count as wrong.</p>` : !exam && done.length < z.items.length ? `<p class="muted">You answered ${done.length} of ${z.items.length} questions. The mark is for the answered ones.</p>` : ''}
      <details class="bytopic"><summary>Score by topic</summary><div class="mods">${Object.entries(by).map(([t, v]) => `<div class="mrow"><span>${esc(t)}</span><span class="val">${v[0]} / ${v[1]}</span><div class="bar"><i style="width:${100 * v[0] / v[1]}%"></i></div></div>`).join('')}</div></details>
      <div class="actions"><button class="btn" id="toSetup" type="button">Finish review</button><span style="display:flex;gap:10px;flex-wrap:wrap">
        ${wrong.length ? `<button class="btn" id="retry" type="button">Retry the ${wrong.length} I missed</button>` : ''}<button class="btn primary" id="again" type="button">New random quiz</button></span></div></section>
      ${done.length ? `<div class="mq"><section class="mq-main" aria-label="Review"><div class="row"><h2>Review</h2><label class="toggle"><input type="checkbox" id="mo" ${S.showMissed ? 'checked' : ''}> Missed only</label></div>
        ${blocks || '<p class="muted">No missed questions. Well done.</p>'}${pager}</section>${navHtml(z, true, navPg, `${right} / ${done.length} correct`, '<button class="linkbtn navfinish" id="finishr" type="button">Finish review</button>')}</div>` : ''}`;
    const leaveReview = () => { S.screen = null; renderSetup(); window.scrollTo({ top: 0 }); };
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
    on('toSetup', leaveReview); on('finishr', leaveReview);
    on('again', () => { S.specName = z.spec || null; const l = shuffle(pool()).slice(0, S.pick.count === 0 ? pool().length : S.pick.count); if (z.mode === 'exam') showRules(l); else startQuiz(l); });
    on('retry', () => startQuiz(shuffle(wrong.map(it => Q(it.id))), true)); // a retry always gets 1 minute per question
    const mo = document.getElementById('mo'); if (mo) mo.onchange = e => { S.showMissed = e.target.checked; S.rpage = 0; renderResults(); };
    const show = n => { const el = document.getElementById('que-' + n); if (el) el.scrollIntoView({ block: 'start' }); };
    view.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const n = +b.dataset.go; if (!z.items[n].done) return; if (S.showMissed && z.items[n].ok) S.showMissed = false;
      const at = z.items.map((it, i) => ({ it, i })).filter(r => r.it.done && (!S.showMissed || !r.it.ok)).findIndex(r => r.i === n), p = Math.floor(at / NAVPAGE);
      if (p !== S.rpage || !document.getElementById('que-' + n)) { S.rpage = p; renderResults(); } show(n); });
    view.querySelectorAll('[data-rpg]').forEach(b => b.onclick = () => { S.rpage = +b.dataset.rpg; z.navPg = null; renderResults(); window.scrollTo({ top: 0 }); });
    view.querySelectorAll('[data-navpg]').forEach(b => b.onclick = () => { z.navPg = +b.dataset.navpg; renderResults(); });
    wireNotes(view, S.subj.subject.id); wireZoom();
  }
  document.addEventListener('keydown', e => {
    if (S.screen !== 'quiz' || !S.quiz || S.quiz.finished || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.getElementById('zoom').open || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return;
    const z = S.quiz, it = z.items[z.i], k = e.key.toUpperCase(); let pos = k.length === 1 ? LET.indexOf(k) : -1; if (pos < 0 && /^[1-9]$/.test(k)) pos = +k - 1; if (pos < 0 && k.length === 1) pos = KL.indexOf(k);
    if (z.confirming) return; // the submit step is answered with its buttons
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); if (e.key === 'ArrowLeft') goTo(z.i - 1); else if (z.i + 1 < z.items.length) goTo(z.i + 1); return; }
    if (pos >= 0 && pos < it.order.length && k.length === 1) { e.preventDefault(); choose(it.order[pos]); return; }
    if (e.key === 'Enter') { if (e.target && e.target.tagName === 'BUTTON' && !e.target.dataset.oi) return; e.preventDefault(); if (z.mode === 'practice' && !it.done) check(); else if (z.mode === 'exam' && z.i + 1 >= z.items.length) return; else next(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveResume(); }); // closing the tab or the phone app keeps the place too
  addEventListener('pagehide', saveResume);
  const keepStorage = () => { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch {} }; // asks the browser not to wipe notes and saved quizzes
  document.getElementById('zoomClose').onclick = () => document.getElementById('zoom').close();

  /* ---------- account, access and payment ---------- */
  function payBlock() {
    const p = S.cfg.payment || {}, rows = [['Bank', p.bank], ['Account name', p.accountName], ['Account number', p.accountNumber]].filter(r => r[1]);
    if (!rows.length && !p.qr && !p.link && !p.instructions) return '<p class="muted">The host has not added payment details yet. Please contact the host.</p>';
    return `<div class="stack">${rows.length ? `<dl class="pay">${rows.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl>` : ''}
      ${p.qr ? `<img class="qr" src="${esc(MQ.imgUrl(p.qr))}" alt="Payment QR code">` : ''}
      ${p.link ? `<p><a class="btn" href="${esc(tgAddr(p.link))}" target="_blank" rel="noopener">Message the host on ${esc(p.linkLabel || 'Telegram')}</a></p>` : ''}
      ${p.instructions ? `<p style="white-space:pre-line">${esc(p.instructions)}</p>` : ''}</div>`;
  }
  function renderAccount() {
    renderNav();
    const { user, subjects, payments } = S.me, c = S.cfg;
    const locked = subjects.filter(s => !s.access && !s.free), canAll = c.allPrice > 0;
    const pre = S.unlock; S.unlock = null;
    const accessRows = subjects.filter(s => s.access).map(s => `<tr><td>${esc(s.name)}</td><td>${esc(accessNote(s) || 'Open')}</td></tr>`).join('');
    view.innerHTML = `
    <section class="hero"><a href="#/" class="muted">← Library</a><h1>My account</h1></section>
    <section class="card narrow"><div class="row"><h2>Profile</h2>${user.role === 'guest' ? '' : '<button class="btn" id="signout2" type="button">Sign out</button>'}</div><dl class="pay"><dt>Name</dt><dd>${esc(user.name)}</dd><dt>Username</dt><dd>${esc(user.username)}</dd><dt>Role</dt><dd>${esc(user.role)}</dd></dl>
      ${accessRows ? `<div class="tablewrap"><table><thead><tr><th>Your access</th><th>Status</th></tr></thead><tbody>${accessRows}</tbody></table></div>` : ''}</section>
    <section class="card narrow" id="pay"><h2>Get access</h2>
      ${botUrl() ? botAccess(locked.length) : locked.length || canAll ? `
      <p class="muted">${canAll ? 'One payment unlocks everything Premium: every quiz and every study file. ' : '1. Choose what you want. '}${canAll ? '1.' : '2.'} Pay using the details below. ${canAll ? '2.' : '3.'} ${STATIC ? 'Create your payment code and send it to the host.' : 'Send your payment for approval.'} The host will unlock it${STATIC ? ' after checking your payment' : ''}.</p>
      <div class="stack gap6" id="items">${canAll ? `<label class="toggle"><input type="checkbox" value="all" data-price="${c.allPrice}" checked disabled> <b>Premium: all quizzes and files</b> <span class="muted">${money(c.allPrice, c.currency)}${per(c.allDays)}</span></label>` : ''}
        ${canAll ? '' : locked.map(s => `<label class="toggle"><input type="checkbox" value="${esc(s.id)}" data-price="${s.price}" ${pre === s.id ? 'checked' : ''}> ${esc(s.name)} <span class="muted">${esc(priceText(s))}</span></label>`).join('')}</div>
      <p><b>Total: <span id="total">${money(0, c.currency)}</span></b></p>
      <h3>Payment details</h3>${payBlock()}
      <form id="pf" class="stack" novalidate><div class="cols2"><div class="field"><label for="pm">How did you pay?</label><select id="pm"><option>ACLEDA</option><option>ABA</option><option>Wing</option><option>KHQR / Bakong</option><option>Bank transfer</option><option>Cash</option><option>Other</option></select></div>
        <div class="field"><label for="pr">Transaction number or reference</label><input id="pr" maxlength="100"></div></div>
        <div class="field"><label for="pn">Note (optional)</label><input id="pn" maxlength="300"></div><p class="err" id="perr" role="alert"></p><div><button class="btn primary big" id="psend" type="submit">${STATIC ? 'I have paid, create my payment code' : 'I have paid, send for approval'}</button></div></form>`
      : '<p class="muted">You already have access to everything that is available. New quizzes will appear in your library.</p>'}
      ${payments.length ? `<h3>Your payments</h3><div class="tablewrap"><table><thead><tr><th>Date</th><th>For</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>${payments.map(p => `<tr><td>${esc(fmtDate(p.t))}</td><td>${p.items === 'all' ? 'All subjects' : esc(p.items.map(id => (subjects.find(s => s.id === id) || { name: id }).name).join(', '))}</td><td class="num">${money(p.amount, p.currency)}</td><td><span class="badge ${p.status === 'approved' ? 'good' : p.status === 'rejected' ? 'bad' : 'warn'}">${esc(p.status)}</span></td></tr>`).join('')}</tbody></table></div>` : ''}</section>
    <section class="card narrow"><h2>Change password</h2><form id="cf" class="stack" novalidate><div class="cols2"><div class="field"><label for="op">Current password</label><input id="op" type="password" autocomplete="current-password"></div><div class="field"><label for="np">New password</label><input id="np" type="password" autocomplete="new-password"></div></div>
      <p class="err" id="cerr" role="alert"></p><div><button class="btn" type="submit">Change password</button></div></form></section>
    ${user.role !== 'guest' && S.cfg.deviceUrl ? '<section class="card narrow"><h2>What your host can see</h2><p class="muted">Your host can see which quizzes you finish and your scores, and which devices use your account with their approximate city. Your notes stay private on your device.</p></section>' : ''}
    ${user.role === 'admin' ? '' : '<section class="card narrow"><h2>Delete my account</h2><p class="muted">This removes your account and your progress. It cannot be undone.</p><div><button class="btn danger" id="del" type="button">Delete my account</button></div></section>'}`;
    if (STORE) view.insertAdjacentHTML('beforeend', '<p class="hint" style="text-align:center"><a href="privacy.html">Privacy policy</a></p>');
    const so = document.getElementById('signout2'); if (so) so.onclick = signOut;
    if (STATIC) { for (const id of ['cf', 'del']) { const el = document.getElementById(id); if (el) el.closest('section').remove(); } }
    const items = document.getElementById('items');
    if (items) {
      const upd = () => { const t = [...items.querySelectorAll('input:checked')].reduce((a, i) => a + Number(i.dataset.price || 0), 0); document.getElementById('total').textContent = money(t, c.currency); };
      items.addEventListener('change', upd); upd();
      document.getElementById('pf').onsubmit = async e => {
        e.preventDefault(); const err = document.getElementById('perr'), btn = document.getElementById('psend'); err.textContent = '';
        const picked = [...items.querySelectorAll('input:checked')].map(i => i.value);
        if (!picked.length) { err.textContent = 'Choose what you are paying for.'; return; }
        btn.disabled = true;
        try {
          const r = await api('/payrequest', { method: 'POST', body: { items: picked.includes('all') ? 'all' : picked, method: document.getElementById('pm').value, ref: document.getElementById('pr').value, note: document.getElementById('pn').value } });
          if (STATIC) { shareBox(document.getElementById('pf'), 'Send this payment code to the host', 'Copy it and send it to the host on Telegram, together with your receipt. After the host checks your payment, your subject is unlocked (sign out and in again if it does not appear).', r.message); return; }
          S.me = await api('/me'); toast('Sent. The host will approve it soon.'); renderAccount();
        } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
      };
    }
    const cfEl = document.getElementById('cf'); if (cfEl) cfEl.onsubmit = async e => {
      e.preventDefault(); const err = document.getElementById('cerr'); err.textContent = '';
      try { const r = await api('/password', { method: 'POST', body: { old: document.getElementById('op').value, new: document.getElementById('np').value } }); MQ.setToken(r.token); toast('Password changed'); e.target.reset(); }
      catch (ex) { err.textContent = ex.message; }
    };
    const del = document.getElementById('del'); if (del) del.onclick = async () => { if (!confirm('Delete your account and all progress?')) return; try { await api('/me', { method: 'DELETE' }); signOut(); } catch (ex) { toast(ex.message); } };
    if (pre) document.getElementById('pay').scrollIntoView();
  }

  /* ---------- my progress: numbers, 14-day chart, quizzes, topics to improve, recent sessions ---------- */
  const dayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const tone = v => (v >= 70 ? 'good' : v >= 50 ? 'mid' : 'low');
  const perDayOf = log => { const m = {}; for (const l of log) { const k = dayKey(new Date(l.t)); m[k] = (m[k] || 0) + l.total; } return m; };
  const streakOf = perDay => { const cur = new Date(); if (!perDay[dayKey(cur)]) cur.setDate(cur.getDate() - 1); let n = 0; while (perDay[dayKey(cur)]) { n++; cur.setDate(cur.getDate() - 1); } return n; };
  function myStats() { // the three numbers on the home screen, the same as on the Progress page
    const log = (S.me.dash || {}).log || S.me.log || [], answered = log.reduce((a, l) => a + l.total, 0), ok = log.reduce((a, l) => a + l.ok, 0);
    return { seen: Object.values(S.me.progress || {}).reduce((a, p) => a + p.seen, 0), acc: answered ? Math.round(100 * ok / answered) : null, streak: streakOf(perDayOf(log)) };
  }
  function renderProgress() {
    renderNav();
    const { subjects, progress } = S.me, d = S.me.dash || { log: S.me.log || [], topics: {} }, log = d.log || [], pass = S.cfg.passMark || 50;
    const sum = (a, f) => a.reduce((s, x) => s + f(x), 0), name = id => { const s = subjects.find(x => x.id === id); return s ? s.name : id; };
    let seen = 0, right = 0, review = 0; for (const p of Object.values(progress || {})) { seen += p.seen; right += p.correct; review += p.missed; }
    const answered = sum(log, l => l.total), acc = answered ? Math.round(100 * sum(log, l => l.ok) / answered) : null;
    const perDay = perDayOf(log), today = new Date(), streak = streakOf(perDay);
    const days = []; for (let i = 13; i >= 0; i--) { const x = new Date(today); x.setDate(x.getDate() - i); days.push({ x, n: perDay[dayKey(x)] || 0 }); }
    const top = Math.max(5, ...days.map(z => z.n));
    const exams = log.filter(l => l.mode === 'exam'), passed = exams.filter(l => (l.exam ? l.exam.pass : l.total && 100 * l.ok / l.total >= pass)).length;
    const quizzes = subjects.filter(s => (progress[s.id] || {}).seen).map(s => { const p = progress[s.id]; return { s, p, cov: s.qcount ? Math.min(100, Math.round(100 * p.seen / s.qcount)) : 0, ok: Math.round(100 * p.correct / p.seen) }; });
    const tp = []; for (const [sid, m] of Object.entries(d.topics || {})) for (const [t, v] of Object.entries(m)) if (v[1] >= 5 && t !== 'General' && subjects.some(s => s.id === sid)) tp.push({ sid, t, n: v[1], pct: Math.round(100 * v[0] / v[1]) });
    tp.sort((a, b) => a.pct - b.pct || b.n - a.n); const weak = tp.filter(x => x.pct < 85).slice(0, 6), strong = tp.slice().reverse().filter(x => x.pct >= 70).slice(0, 4);
    const msg = !log.length && !seen ? 'Start a quiz and your results will appear here.' : `${streak ? streak + '-day streak. ' : ''}${seen} question${seen === 1 ? '' : 's'} practised so far.`;
    view.innerHTML = `<section class="hero"><span class="label">My progress</span><h1>Hello, ${esc(firstName(S.me.user.name))}</h1><p class="sub">${esc(msg)}</p></section>
    ${!log.length && !seen ? '<section class="card"><h2>No results yet</h2><p class="muted">Finish a practice or exam quiz and this page fills with your score, streak and the topics to improve.</p><div><button class="btn primary" data-go type="button">Go to the library</button></div></section>' : `
    <div class="ptiles">
      <div class="ptile"><b>${seen}</b><span>Questions practised</span><small>${right} right last time${review ? ' · ' + review + ' to review' : ''}</small></div>
      <div class="ptile ${acc === null ? '' : tone(acc)}"><b>${acc === null ? '–' : acc + '%'}</b><span>Accuracy</span><small>last ${log.length} session${log.length === 1 ? '' : 's'}</small></div>
      <div class="ptile"><b>${streak}</b><span>Day streak</span><small>${Object.keys(perDay).length} active day${Object.keys(perDay).length === 1 ? '' : 's'}</small></div>
      <div class="ptile"><b>${passed} / ${exams.length}</b><span>Exams passed</span><small>pass mark ${pass}%</small></div></div>
    <section class="card"><h2>Last 14 days</h2><div class="pbars" role="img" aria-label="Questions answered each day in the last 14 days">${days.map((z, i) => `<div class="pbar${i === 13 ? ' today' : ''}" title="${esc(z.x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}: ${z.n} questions"><i class="${z.n ? '' : 'zero'}" style="height:${z.n ? Math.max(7, Math.round(100 * z.n / top)) : 3}%"></i><span>${z.x.getDate()}</span></div>`).join('')}</div><p class="muted">Questions answered each day. Today is highlighted.</p></section>
    ${quizzes.length ? `<section class="card"><h2>My quizzes</h2><div class="stack">${quizzes.map(q => `<div class="prow"><div class="ptxt"><b>${esc(q.s.name)}</b><span class="muted">${q.p.seen} of ${q.s.qcount} questions practised · <b class="${tone(q.ok)}">${q.ok}% right</b> last time${q.p.missed ? ' · ' + q.p.missed + ' to review' : ''}</span><div class="bar" aria-hidden="true"><i style="width:${q.cov}%"></i></div></div><button class="btn sm" data-open="${esc(q.s.id)}" type="button">Practise</button></div>`).join('')}</div></section>` : ''}
    <section class="card"><h2>Topics to improve</h2>${weak.length ? `<div class="stack">${weak.map((x, i) => `<div class="prow"><div class="ptxt"><b class="kh">${esc(x.t)}</b><span class="muted">${esc(name(x.sid))} · ${x.n} answered · <b class="${tone(x.pct)}">${x.pct}% right</b></span><div class="bar ${tone(x.pct)}" aria-hidden="true"><i style="width:${x.pct}%"></i></div></div><button class="btn sm primary" data-pt="${i}" type="button">Practise</button></div>`).join('')}</div>`
      : `<p class="muted">${tp.length ? 'Great work: every topic you practised is above 85%.' : 'Topic scores appear after you finish quizzes that have topics (at least 5 answers in a topic).'}</p>`}
      ${strong.length ? `<div class="stack gap6"><span class="label">Your strongest topics</span><div class="chips">${strong.map(x => `<span class="chip on kh">${esc(x.t)} <span class="mono">${x.pct}%</span></span>`).join('')}</div></div>` : ''}</section>
    <section class="card"><h2>Recent sessions</h2><div class="tablewrap"><table><thead><tr><th>When</th><th>Quiz</th><th>Mode</th><th class="num">Score</th></tr></thead><tbody>${log.slice(0, 8).map(l => {
      const pct = l.total ? Math.round(100 * l.ok / l.total) : 0, res = l.mode === 'exam' ? ((l.exam ? l.exam.pass : pct >= pass) ? ' <span class="badge good">Passed</span>' : ' <span class="badge bad">Failed</span>') : '';
      return `<tr><td>${esc(MQ.fmtDateTime(l.t))}</td><td>${esc(name(l.sid))}</td><td>${l.mode === 'exam' ? 'Exam' : 'Practice'}</td><td class="num">${l.ok} / ${l.total} <span class="muted">(${pct}%)</span>${res}</td></tr>`; }).join('')}</tbody></table></div></section>`}`;
    view.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { location.hash = '#/'; });
    view.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { location.hash = '#/s/' + b.dataset.open; });
    view.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { const x = weak[+b.dataset.pt]; S.preTopics = [x.t]; location.hash = '#/s/' + x.sid; });
    window.scrollTo({ top: 0 });
  }

  /* the questions of a subject, for showing memory tips outside a quiz: fresh copy first, the saved copy when offline */
  const qcache = {};
  async function questionsOf(sid) {
    if (S.subj && S.subj.subject.id === sid) return S.subj.questions || [];
    if (qcache[sid]) return qcache[sid];
    try { return (qcache[sid] = (await api('/subject/' + sid)).questions || []); }
    catch { try { const c = JSON.parse(MQ.store.get(cacheKey(sid)) || 'null'); return (c && c.questions) || []; } catch { return []; } }
  }
  /* ---------- my notes page: every note the student wrote, searchable, editable, with practise and download ---------- */
  function renderNotes() {
    renderNav();
    const subjects = S.me.subjects, sname = id => (subjects.find(x => x.id === id) || {}).name || id;
    const all = loadNotes(), rows = Object.entries(all).map(([k, v]) => { const i = k.lastIndexOf('|'); return { k, sid: k.slice(0, i), id: k.slice(i + 1), ...v }; }).sort((a, b) => (a.a < b.a ? 1 : -1));
    const bySubj = {}; for (const r of rows) bySubj[r.sid] = (bySubj[r.sid] || 0) + 1;
    view.innerHTML = `<section class="hero"><span class="label">My notes</span><h1>Your notes</h1><p class="sub">${rows.length ? `${rows.length} note${rows.length === 1 ? '' : 's'}. Only you can see them. They stay on this device until you delete them. Save a backup file to keep them forever.` : 'Write a note under any question after you answer it. It appears here.'}</p></section>
    ${!rows.length ? '<section class="card"><h2>No notes yet</h2><p class="muted">Start a practice quiz. After you answer a question, a "My note" box opens under the answer. Type anything you want to remember.</p><div><button class="btn primary" id="ngo" type="button">Go to the library</button></div></section>' : `
    <section class="card"><div class="field"><label for="nsearch">Search your notes</label><input id="nsearch" type="search" placeholder="Search by word, topic or quiz" autocomplete="off"></div>
      <div class="actions"><span class="muted" id="ncount">${rows.length} shown</span><span style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn sm" id="ndl" type="button">Download my notes</button></span></div>
      ${Object.keys(bySubj).length ? `<div class="stack gap6"><span class="label">Practise only the questions with notes</span><div class="chips">${Object.entries(bySubj).filter(([sid]) => subjects.some(x => x.id === sid)).map(([sid, n]) => `<button class="chip" type="button" data-prac="${esc(sid)}">${esc(sname(sid))} <span class="mono">${n}</span></button>`).join('')}</div></div>` : ''}</section>
    <div class="nlist">${rows.map(r => `<article class="card nrow" data-k="${esc(r.k)}" data-hay="${esc((sname(r.sid) + ' ' + (r.p || '') + ' ' + (r.s || '') + ' ' + r.t).toLowerCase())}">
      <div class="nmeta">${srcTag(r.sid)}<span class="tag">${esc(sname(r.sid))}</span><span class="muted kh">${esc(r.p || '')}</span><span class="muted">· ${esc(fmtDate(r.a))}</span></div>
      <p class="nstem kh">${esc(r.s || '')}${(r.s || '').length >= 170 ? '…' : ''}</p>
      <div data-tip="${esc(r.k)}"></div>
      <div class="notebox"><label for="nn-${esc(r.k)}">My note</label><textarea id="nn-${esc(r.k)}" data-nkey="${esc(r.k)}" maxlength="2000" rows="3">${esc(r.t)}</textarea><span class="muted saved" aria-live="polite"></span></div>
      <div class="actions"><span></span><button class="btn sm ghost" type="button" data-ndel="${esc(r.k)}">Delete this note</button></div></article>`).join('')}</div>`}
    <section class="card" aria-label="Keep your notes safe"><h2>Keep your notes forever</h2><p class="muted">Your notes are stored on this device, only for you. To keep them if you change phone or the browser is cleaned, save a backup file now and then. To get them back, press Restore and choose that file.</p>
      <div class="actions"><span></span><span style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn sm" id="nbk" type="button">Save a backup file</button><button class="btn sm" id="nrs" type="button">Restore from a backup</button></span></div><input type="file" id="nfile" accept=".json,application/json" hidden></section>`;
    const go = document.getElementById('ngo'); if (go) go.onclick = () => { location.hash = '#/'; };
    const bk = document.getElementById('nbk'); if (bk) bk.onclick = () => MQ.download('dr-medical-quiz-notes.json', JSON.stringify({ app: 'drmq-notes', v: 1, user: S.me.user.username || '', saved: new Date().toISOString(), notes: loadNotes() }), 'application/json');
    const rsb = document.getElementById('nrs'), nf = document.getElementById('nfile'); if (rsb) rsb.onclick = () => nf.click();
    if (nf) nf.onchange = async () => {
      const f = nf.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text()), inc = j && j.app === 'drmq-notes' && j.notes && typeof j.notes === 'object' ? j.notes : null; if (!inc) throw new Error('bad');
        const m = loadNotes(); let n = 0;
        for (const [k, v] of Object.entries(inc)) { if (!v || typeof v.t !== 'string' || !v.t.trim() || !k.includes('|')) continue; if (!m[k] || String(m[k].a || '') < String(v.a || '')) { m[k] = { t: v.t.slice(0, 2000), s: String(v.s || '').slice(0, 170), p: String(v.p || ''), a: String(v.a || new Date().toISOString()) }; n++; } }
        MQ.store.set(notesKey(), JSON.stringify(m)); toast(n + ' note' + (n === 1 ? '' : 's') + ' restored'); renderNotes();
      } catch { toast('That file is not a notes backup.'); }
    };
    /* the memory tip of every noted question, loaded after the page is shown (the quiz is fetched once per subject) */
    (async () => {
      for (const sid of [...new Set(rows.map(r => r.sid))].filter(id => subjects.some(x => x.id === id && x.access))) {
        const qs = await questionsOf(sid); if (location.hash !== '#/notes') return;
        const byId = new Map(qs.map(q => [String(q.id), q]));
        view.querySelectorAll('[data-tip]').forEach(el => { const k = el.dataset.tip; if (!k.startsWith(sid + '|')) return; const q = byId.get(k.slice(sid.length + 1)); if (q && q.mnemonic) el.innerHTML = mnemBox(q); });
      }
    })();
    view.querySelectorAll('textarea[data-nkey]').forEach(ta => {
      const saved = ta.parentElement.querySelector('.saved'); let tm;
      const save = () => { clearTimeout(tm); const m = loadNotes(), k = ta.dataset.nkey; if (!m[k]) return; if (!ta.value.trim()) { delete m[k]; saved.textContent = 'Note removed'; } else { m[k].t = ta.value.slice(0, 2000); m[k].a = new Date().toISOString(); saved.textContent = 'Saved ✓'; } MQ.store.set(notesKey(), JSON.stringify(m)); };
      ta.oninput = () => { clearTimeout(tm); saved.textContent = ''; tm = setTimeout(save, 500); }; ta.onchange = save;
    });
    view.querySelectorAll('[data-ndel]').forEach(b => b.onclick = () => { if (!confirm('Delete this note?')) return; const m = loadNotes(); delete m[b.dataset.ndel]; MQ.store.set(notesKey(), JSON.stringify(m)); renderNotes(); });
    view.querySelectorAll('[data-prac]').forEach(b => b.onclick = () => { S.preSource = 'notes'; location.hash = '#/s/' + b.dataset.prac; });
    const sr = document.getElementById('nsearch');
    if (sr) sr.oninput = () => { const t = sr.value.trim().toLowerCase(); let n = 0; view.querySelectorAll('.nrow').forEach(a => { const hit = !t || a.dataset.hay.includes(t); a.hidden = !hit; if (hit) n++; }); document.getElementById('ncount').textContent = n + ' shown'; };
    const dl = document.getElementById('ndl');
    if (dl) dl.onclick = () => MQ.download('my-notes.txt', rows.map(r => `[${sname(r.sid)} · ${r.p || 'General'}]\nQuestion: ${r.s || ''}\nNote: ${r.t}\n`).join('\n'), 'text/plain');
    window.scrollTo({ top: 0 });
  }

  /* ---------- device limit: a device that was removed is signed out while the app is open ---------- */
  function kicked(msg) {
    if (!S.me || S.me.user.role === 'guest') return;
    if (S.screen === 'quiz') saveResume(); // the quiz place is kept for the next sign-in
    if (S.quiz && S.quiz.timer) clearInterval(S.quiz.timer);
    MQ.clearToken(); S.me = null; S.subj = null; S.quiz = null; S.screen = null; S.tab = 'in';
    history.replaceState(null, '', location.pathname + location.search); // no hashchange, so the reason stays on screen
    renderNav(); renderLanding(msg); window.scrollTo({ top: 0 });
  }
  async function watchDevice(maxAge) {
    if (!S.me || S.me.user.role === 'guest' || !MQ.deviceCheck) return;
    try { await MQ.deviceCheck(maxAge); } catch (e) { if (e.status === 401) kicked(e.message); }
  }
  setInterval(() => { if (!document.hidden) watchDevice(60000); }, 120000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) watchDevice(20000); });

  /* ---------- routing and start ---------- */
  function route() {
    if (!S.cfg) return;
    if (!S.me) return renderLanding();
    if (S.screen === 'quiz') { saveResume(); if (canNote() && S.quiz && !S.quiz.finished) toast('Your place is saved.'); } // leaving a quiz in progress keeps its place
    keepStorage();
    view.classList.add('enter'); clearTimeout(S.enterT); S.enterT = setTimeout(() => view.classList.remove('enter'), 320); // a new screen slides in
    const h = location.hash.replace(/^#\/?/, ''); S.screen = null; S.quiz = null;
    if (h === 'account') return renderAccount();
    if ((h === 'exams' || h.startsWith('exams/')) && S.me.user.role !== 'guest') { renderExams(h.slice(6)); return window.scrollTo({ top: 0 }); }
    if (h === 'progress' && S.me.user.role !== 'guest') return renderProgress();
    if (h === 'notes' && S.me.user.role !== 'guest') return renderNotes();
    if (h.startsWith('s/')) return openSubject(h.slice(2));
    renderLibrary();
  }
  addEventListener('hashchange', route);
  addEventListener('hashchange', () => { if (!location.hash.startsWith('#/s/')) watchDevice(20000); }); // opening a quiz checks by itself
  (async function boot() {
    try { S.cfg = await api('/config'); MQ.applyConfig(S.cfg); document.querySelector('meta[name=theme-color]').content = '#0a2150'; } // the phone's status bar matches the app's top bar
    catch (e) { view.innerHTML = '<section class="card"><p>The app could not load. Check your internet connection and reload.</p></section>'; return; }
    if (MQ.getToken()) {
      try { S.me = await api('/me'); MQ.store.set('mq_me', JSON.stringify(S.me)); flushPending(); }
      catch (e) {
        if (e.status === 401) { MQ.clearToken(); S.flash = e.message; }
        else if (e.offline) { try { S.me = JSON.parse(MQ.store.get('mq_me') || 'null'); if (S.me) toast('Offline: showing your saved library'); } catch {} }
      }
    }
    route();
  })();
})();
