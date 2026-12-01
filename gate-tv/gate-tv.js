/* GATE TV — video monitor module for the GATE intranet portal.
   Same logic as the video library on the R&E·NET site (networks.html#videos):
   play/pause, seek, volume, BG/EN subtitles (.srt or .vtt, drawn in our own overlay), full screen.
   Usage on any page:
     <link rel="stylesheet" href="gate-tv/gate-tv.css">
     <div class="gate-tv" data-videos="gate-tv/videos.json"></div>
     <script src="gate-tv/gate-tv.js" defer></script>
   Optional: data-lang="en" (start language), data-theme="light" (list colours for a light page).
   The portal can switch the language with GateTV.setLang('bg' | 'en').
   Paths inside videos.json are relative to the JSON file itself. */
(function () {
  'use strict';
  const IC = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>',
    vol: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    mute: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6z" fill="currentColor"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v4h14v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    grip: '<svg viewBox="0 0 24 24"><g fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g></svg>',
    bin: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 10.5v6M13.5 10.5v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    run: '<svg viewBox="0 0 24 24"><path d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z" fill="currentColor"/></svg>',
    full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  };
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  /* SRT or VTT -> [{a, b, t}] */
  const ts = x => { const p = x.trim().replace(',', '.').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  const parse = txt => txt.replace(/^﻿/, '').replace(/\r/g, '').split(/\n{2,}/).map(b => {
    const ls = b.split('\n'), k = ls.findIndex(l => l.includes('-->')); if (k < 0) return null;
    const [a, z] = ls[k].split('-->'); return { a: ts(a), b: ts(z.trim().split(/\s+/)[0]), t: ls.slice(k + 1).join('\n').replace(/<[^>]+>/g, '') };
  }).filter(Boolean);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function mount(root) {
    if (root.__gtv) return root.__gtv;
    let lang = root.dataset.lang === 'en' ? 'en' : 'bg';
    const L = (bg, en) => lang === 'en' ? en : bg;
    const T = x => x && typeof x === 'object' ? (x[lang] || x.bg || x.en || '') : (x || '');
    root.classList.add('gtv');
    root.innerHTML = `
      <div class="vpTop">
        <div class="vpKick" data-t="Телевизия на Институт GATE|GATE Institute Television"></div>
        <div class="vpTools">
          <button type="button" class="vpLink vpFaint" data-a="admin">${IC.lock}<span data-t="Служебен вход|Staff login"></span></button>
          <select class="vpCatSel" hidden></select>
        </div>
      </div>
      <div class="vpSide">
        <div class="vpList"></div>
        <div class="vpFoot">
          <button type="button" class="vpLink vpFaint" data-a="ext">${IC.up}<span data-t="Качи външен файл|Open an external file"></span></button>
          <input type="file" class="vpExtIn" accept="video/*,.srt,.vtt" multiple hidden>
        </div>
      </div>
      <h2 class="vpHeading">GATE <span class="tvOr">TV</span></h2>
      <div class="vpCtl">
        <div class="vpTheme" role="group"><button type="button" data-th="light">${IC.sun}</button><button type="button" data-th="dark">${IC.moon}</button></div>
        ${root.dataset.langSwitch === 'off' ? '' : '<div class="vpLang" role="group" aria-label="Language"><button type="button" data-lg="bg">BG</button><button type="button" data-lg="en">EN</button></div>'}
      </div>
      <div class="vp tv off" tabindex="0">
        <div class="vpStage">
          <video playsinline preload="metadata"></video>
          <div class="vpSub" aria-live="polite"></div>
          <button class="vpBig" type="button">▶</button>
          <div class="vpOff"><span data-t="Изберете клип от списъка вляво|Choose a clip from the list on the left"></span></div>
          <div class="vpToast"></div>
          <div class="vpDrop" data-t="Пуснете тук видео (MP4/WebM) и/или субтитри (.srt / .vtt)|Drop a video (MP4/WebM) and/or subtitles (.srt / .vtt) here"></div>
        </div>
        <div class="vpBar">
          <button class="vpBtn" type="button" data-a="play">${IC.play}</button>
          <span class="vpTime">0:00 / 0:00</span>
          <div class="vpSeekBox"><input class="vpSeek" type="range" min="0" max="1000" value="0"><small class="vpCopy">© 2026 GATE Institute. All rights reserved.</small></div>
          <button class="vpBtn" type="button" data-a="mute">${IC.vol}</button>
          <div class="vpVolBox"><input class="vpVol" type="range" min="0" max="1" step="0.05" value="1"><small class="vpVolPct">100%</small></div>
          <div class="vpCC"><button class="vpBtn vpCCBtn" type="button" data-a="cc">CC</button><div class="vpMenu" data-m="cc" hidden></div></div>
          <div class="vpCC"><button class="vpBtn vpSpdBtn" type="button" data-a="spd">${IC.run}</button><div class="vpMenu vpSpdMenu" data-m="spd" hidden>
            <b class="vpSpdVal">1×</b>
            <div class="vpSpdWrap"><input class="vpSpd" type="range" min="0.5" max="2" step="0.05" value="1">
              <div class="vpSpdTicks">${[2, 1.5, 1, 0.5].map(r => `<button type="button" data-r="${r}" style="top:${150 - (7 + (r - 0.5) / 1.5 * 136)}px">${r}×</button>`).join('')}</div></div>
          </div></div>
          <button class="vpBtn" type="button" data-a="full">${IC.full}</button>
        </div>
        <span class="tvBrand" role="img" aria-label="GATE"></span><span class="tvLed"></span>
      </div>`;
    const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
    const tvEl = $('.vp'), v = $('video'), sub = $('.vpSub'), seek = $('.vpSeek'), vol = $('.vpVol'), menu = $('[data-m="cc"]'), spdMenu = $('[data-m="spd"]'), listEl = $('.vpList'),
      bPlay = $('[data-a="play"]'), bMute = $('[data-a="mute"]'), bCC = $('[data-a="cc"]'), bSpd = $('[data-a="spd"]'), bFull = $('[data-a="full"]'), bBig = $('.vpBig'),
      volPct = $('.vpVolPct'), toast = $('.vpToast');
    let toastT; const say = t => { toast.textContent = t; toast.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('show'), 900); };

    const texts = () => {
      $$('.vpLang button').forEach(b => { const on = b.dataset.lg === lang; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      $$('[data-t]').forEach(e => { const [bg, en] = e.dataset.t.split('|'); e.textContent = L(bg, en); });
      const lab = [[bPlay, 'Пусни / пауза', 'Play / pause'], [bBig, 'Пусни', 'Play'], [bMute, 'Звук', 'Mute'], [bCC, 'Субтитри', 'Subtitles'], [bSpd, 'Скорост', 'Speed'], [$('[data-th="light"]'), 'Светъл фон', 'Light background'], [$('[data-th="dark"]'), 'Тъмен фон', 'Dark background'], [bFull, 'Цял екран', 'Full screen'], [seek, 'Превъртане', 'Seek'], [vol, 'Сила на звука', 'Volume']];
      lab.forEach(([e, bg, en]) => e.setAttribute('aria-label', L(bg, en)));
    };

    let list = [], cur = null, cues = { bg: null, en: null }, track = 'off', userTrack = false;
    const showSub = () => {
      const cs = track !== 'off' && cues[track]; if (!cs) { sub.innerHTML = ''; return; }
      const t = v.currentTime, c = cs.find(q => t >= q.a && t <= q.b);
      sub.innerHTML = c ? `<span>${esc(c.t).replace(/\n/g, '<br>')}</span>` : '';
    };
    const menuHtml = () => {
      const opts = [['off', L('Без субтитри', 'Off')], ...['bg', 'en'].filter(l => cur && cur.subs && cur.subs[l]).map(l => [l, l === 'bg' ? 'Български' : 'English'])];
      menu.innerHTML = opts.map(([k, t]) => `<button type="button" data-k="${k}" class="${k === track ? 'on' : ''}">${t}</button>`).join('');
      bCC.classList.toggle('on', track !== 'off');
      bCC.disabled = opts.length < 2;
    };
    const setTrack = k => { track = k; menuHtml(); showSub(); };
    const spd = root.querySelector('.vpSpd'), spdVal = root.querySelector('.vpSpdVal');
    const spdHtml = () => {
      const r = v.playbackRate;
      spd.value = r; spd.style.setProperty('--p', ((r - 0.5) / 1.5 * 100) + '%');
      spdVal.textContent = (Math.round(r * 100) / 100) + '×';
      spdVal.title = L('Нормална скорост (1×)', 'Normal speed (1×)');
      bSpd.classList.toggle('on', Math.abs(r - 1) > 0.001);
    };
    const setRate = r => { r = Math.min(2, Math.max(0.5, Math.round(r * 20) / 20)); v.playbackRate = r; spdHtml(); say(r + '×'); };

    /* seeking in a large clip needs HTTP range requests. If the server does not answer them (206),
       the clip still starts streaming at once, and the whole file is fetched in the background;
       when it arrives, the player switches to the local copy at the same moment and seeking works everywhere. */
    const blobs = {};
    const ensureSeekable = item => {
      if (item.local || blobs[item.src]) return;
      blobs[item.src] = 'checking';
      fetch(item.src, { headers: { Range: 'bytes=0-1' } }).then(r => {
        if (r.status === 206) { blobs[item.src] = 'range'; r.body && r.body.cancel && r.body.cancel(); return; }
        if (r.body && r.body.cancel) r.body.cancel();
        return fetch(item.src).then(x => x.blob()).then(b => {
          const url = URL.createObjectURL(b); blobs[item.src] = url;
          if (cur === item) { const t = v.currentTime, playing = !v.paused; v.src = url; v.currentTime = t; if (playing) v.play().catch(() => {}); }
        });
      }).catch(() => { delete blobs[item.src]; });
    };
    const load = (item, autoplay) => {
      const wasOff = tvEl.classList.contains('off'); tvEl.classList.remove('off');
      if (wasOff) { tvEl.classList.remove('switchOn'); void tvEl.offsetWidth; tvEl.classList.add('switchOn'); }
      cur = item; cues = { bg: null, en: null };
      const rate = v.playbackRate;
      const b = blobs[item.src]; v.src = b && b.startsWith && b.startsWith('blob:') ? b : item.src;
      v.playbackRate = rate;
      if (item.poster) v.poster = item.poster; else v.removeAttribute('poster');
      $$('.vpItem').forEach(b => b.classList.toggle('on', b.dataset.id === item.id));
      ['bg', 'en'].forEach(l => { const u = item.subs && item.subs[l], txt = item.localSubs && item.localSubs[l]; if (txt) cues[l] = parse(txt); else if (u) fetch(u).then(r => r.ok ? r.text() : '').then(t => { if (cur === item) { cues[l] = parse(t); showSub(); } }).catch(() => {}); });
      if (!userTrack) track = 'off';
      if (track !== 'off' && !(item.subs && item.subs[track])) track = 'off';
      menuHtml(); sub.innerHTML = ''; seek.value = 0;
      if (autoplay) v.play().catch(() => {});
    };
    const ui = () => {
      const p = !v.paused && !v.ended;
      bPlay.innerHTML = p ? IC.pause : IC.play; bBig.hidden = p; tvEl.classList.toggle('playing', p);
      bMute.innerHTML = v.muted || v.volume === 0 ? IC.mute : IC.vol;
      $('.vpTime').textContent = `${fmt(v.currentTime)} / ${fmt(v.duration)}`;
      if (v.duration) { seek.value = Math.round(v.currentTime / v.duration * 1000); seek.style.setProperty('--p', (v.currentTime / v.duration * 100) + '%'); }
      vol.style.setProperty('--p', ((v.muted ? 0 : v.volume) * 100) + '%');
      volPct.textContent = Math.round((v.muted ? 0 : v.volume) * 100) + '%';
    };
    const toggle = () => { if (!cur) return; v.paused || v.ended ? v.play().catch(() => {}) : v.pause(); };
    bPlay.addEventListener('click', toggle); bBig.addEventListener('click', toggle); v.addEventListener('click', toggle);
    ['play', 'pause', 'ended', 'loadedmetadata', 'volumechange', 'durationchange'].forEach(e => v.addEventListener(e, ui));
    v.addEventListener('play', () => { if (cur) ensureSeekable(cur); listEl.classList.add('picked'); });
    v.addEventListener('timeupdate', () => { ui(); showSub(); });
    seek.addEventListener('input', () => { if (v.duration) { v.currentTime = seek.value / 1000 * v.duration; showSub(); } });
    vol.addEventListener('input', () => { v.volume = +vol.value; v.muted = v.volume === 0; });
    bMute.addEventListener('click', () => { if (v.muted || v.volume === 0) { v.muted = false; if (v.volume === 0) v.volume = .6; vol.value = v.volume; } else v.muted = true; });
    bCC.addEventListener('click', e => { e.stopPropagation(); spdMenu.hidden = true; menu.hidden = !menu.hidden; });
    menu.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; userTrack = true; setTrack(b.dataset.k); menu.hidden = true; });
    bSpd.addEventListener('click', e => { e.stopPropagation(); menu.hidden = true; spdHtml(); spdMenu.hidden = !spdMenu.hidden; });
    spdMenu.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button[data-r]'); if (b) setRate(+b.dataset.r); else if (e.target === spdVal) setRate(1); });
    spd.addEventListener('input', () => setRate(+spd.value));
    v.addEventListener('ratechange', spdHtml);
    document.addEventListener('click', e => { if (!e.target.closest || !e.target.closest('.vpCC')) { menu.hidden = true; spdMenu.hidden = true; } });

    /* drop a video and/or .srt/.vtt subtitles straight onto the monitor; local files stay only in this browser window.
       Subtitle language: from the file name (name.bg.srt / name.en.srt), otherwise Cyrillic text = BG, else EN. */
    const addFiles = files => {
      files = [...files];
      const vids = files.filter(f => /^video\//.test(f.type) || /\.(mp4|webm|ogv|mov|m4v)$/i.test(f.name));
      const subF = files.filter(f => /\.(srt|vtt)$/i.test(f.name));
      const added = vids.map((f, i) => {
        const it = { id: 'local-' + Date.now() + '-' + i, src: URL.createObjectURL(f), t: f.name.replace(/\.[^.]+$/, ''), local: true, subs: {}, localSubs: {},
          d: { bg: 'локален файл — само в този прозорец', en: 'local file — this window only' } };
        list.push(it); return it;
      });
      Promise.all(subF.map(f => f.text().then(txt => {
        const m = f.name.match(/\.(bg|en)\.(srt|vtt)$/i), l = m ? m[1].toLowerCase() : (/[Ѐ-ӿ]/.test(txt) ? 'bg' : 'en');
        const base = f.name.replace(/(\.(bg|en))?\.(srt|vtt)$/i, '');
        const it = added.find(a => a.t === base) || added[0] || cur; if (!it) return null;
        it.subs = Object.assign({}, it.subs, { [l]: 'local' }); it.localSubs = Object.assign({}, it.localSubs, { [l]: txt });
        return [it, l];
      }))).then(res => {
        const got = res.filter(Boolean);
        if (added.length) { drawList(); listEl.classList.add('picked'); load(added[0], true); }
        else got.forEach(([it, l]) => { if (it === cur) cues[l] = parse(it.localSubs[l]); });
        if (got.length) { userTrack = true; setTrack(got[got.length - 1][1]); say(got[got.length - 1][1] === 'bg' ? 'Български' : 'English'); }
        fitList();
      });
    };
    let dragN = 0;
    const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    tvEl.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); dragN++; tvEl.classList.add('dragging'); });
    tvEl.addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    tvEl.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; tvEl.classList.remove('dragging'); } });
    tvEl.addEventListener('drop', e => { e.preventDefault(); dragN = 0; tvEl.classList.remove('dragging'); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });

    /* full screen: the browser's Fullscreen API where it is allowed; otherwise (embedded views, iOS, blocked)
       a "big screen" mode that fills the window. Esc or the same button leaves either. */
    const setBig = on => { tvEl.classList.toggle('big', on); document.documentElement.classList.toggle('gtvBigOn', on); };
    bFull.addEventListener('click', () => {
      if (document.fullscreenElement || document.webkitFullscreenElement) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      if (tvEl.classList.contains('big')) return setBig(false);
      const req = tvEl.requestFullscreen || tvEl.webkitRequestFullscreen;
      let p; try { p = req && req.call(tvEl); } catch (e) { p = null; }
      if (p && p.catch) p.catch(() => setBig(true));
      else if (!req) setBig(true);
      setTimeout(() => { if (!document.fullscreenElement && !document.webkitFullscreenElement && !tvEl.classList.contains('big')) setBig(true); }, 350);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && tvEl.classList.contains('big')) setBig(false); });
    /* keyboard while the player has focus: space/k play, ←/→ 5 s, ↑/↓ volume, m mute, c subtitles, f full screen */
    tvEl.addEventListener('keydown', e => {
      if (e.target.matches('input[type=range]') && /Arrow/.test(e.key)) return;
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
      else if (k === 'arrowright') v.currentTime = Math.min(v.duration || 0, v.currentTime + 5);
      else if (k === 'arrowleft') v.currentTime = Math.max(0, v.currentTime - 5);
      else if (k === 'arrowup') { e.preventDefault(); v.volume = Math.min(1, v.volume + .1); vol.value = v.volume; }
      else if (k === 'arrowdown') { e.preventDefault(); v.volume = Math.max(0, v.volume - .1); vol.value = v.volume; }
      else if (k === 'm') bMute.click();
      else if (k === 'c') { const ks = ['off', ...['bg', 'en'].filter(l => cur && cur.subs && cur.subs[l])]; userTrack = true; setTrack(ks[(ks.indexOf(track) + 1) % ks.length]); }
      else if (k === 'f') bFull.click();
    });

    /* title with an optional part in brackets drawn in the clip's own colour (optionally on its own line) */
    const vTitle = x => { const one = str => { const m = String(str).match(/^(.*?)\s*\((.+)\)\s*$/); return m ? `${esc(m[1])} <span class="vpNet${x.nl ? ' nl' : ''}"${x.c ? ` style="color:${esc(x.c)}"` : ''}>(${esc(m[2])})</span>` : esc(str); };
      return one(T(x.t)); };
    let cats = [];
    const catName = id => { const c = id && cats.find(k => k.id === id); return c ? (c[lang] || c.en || c.id) : ''; };
    /* category filter above the list: All + the categories from videos.json; external (local) files always stay visible */
    let catSel = '';
    const catSelEl = $('.vpCatSel');
    const drawCatSel = () => {
      catSelEl.hidden = !cats.length;
      if (catSel && !cats.some(c => c.id === catSel)) catSel = '';
      catSelEl.setAttribute('aria-label', L('Категория', 'Category'));
      catSelEl.innerHTML = `<option value="">${L('Всички', 'All')}</option>` + cats.map(c => `<option value="${esc(c.id)}"${c.id === catSel ? ' selected' : ''}>${esc(c[lang] || c.en || c.id)}</option>`).join('');
      catSelEl.classList.toggle('on', !!catSel);
    };
    catSelEl.addEventListener('change', () => { catSel = catSelEl.value; catSelEl.classList.toggle('on', !!catSel); drawList(); listEl.scrollTop = 0; });
    const drawList = () => {
      if (!list.length) { listEl.innerHTML = `<div class="vpEmpty">${L('Скоро тук ще има видеа.', 'Videos coming soon.')}</div>`; return; }
      const shown = catSel ? list.filter(x => x.cat === catSel || x.local) : list;
      if (!shown.length) { listEl.innerHTML = `<div class="vpEmpty">${L('Още няма клипове в тази категория.', 'No clips in this category yet.')}</div>`; return; }
      listEl.innerHTML = shown.map(x => `<button type="button" class="vpItem${cur && x.id === cur.id ? ' on' : ''}" data-id="${esc(x.id)}"><span class="vpThumb">${x.poster ? `<img src="${esc(x.poster)}" alt="" loading="lazy">` : `<video src="${esc(x.src)}#t=1" preload="metadata" muted playsinline></video>`}<i>${IC.play}</i></span><span class="vpMeta">${catName(x.cat) ? `<em class="vpCat">${esc(catName(x.cat))}</em>` : ''}<b>${vTitle(x)}</b>${x.d ? `<small>${esc(T(x.d))}</small>` : ''}</span></button>`).join('');
    };
    listEl.addEventListener('click', e => { const b = e.target.closest('.vpItem'); if (!b) return; const it = list.find(x => x.id === b.dataset.id); listEl.classList.add('picked'); if (it && it !== cur) load(it, true); });
    /* the list on the left is never taller than the TV; with more clips it scrolls */
    /* the side column (filter, list, external file) is exactly as tall as the TV; with more clips the list scrolls */
    const fitList = () => { const sd = root.querySelector('.vpSide'); sd.style.height = innerWidth > 900 ? tvEl.offsetHeight + 'px' : ''; };
    new ResizeObserver(fitList).observe(tvEl); fitList();

    /* light / dark background (sun and moon); the viewer's choice is remembered in this browser.
       The host page hears about it through the "gatetv:theme" event (detail = 'light' | 'dark'). */
    const setTheme = (th, byUser) => {
      th = th === 'dark' ? 'dark' : 'light'; root.dataset.theme = th;
      $$('.vpTheme button').forEach(b => { const on = b.dataset.th === th; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      if (byUser) { try { localStorage.setItem('gatetv.theme', th); } catch (e) {} }
      root.dispatchEvent(new CustomEvent('gatetv:theme', { detail: th, bubbles: true }));
    };
    $$('.vpTheme button').forEach(b => b.addEventListener('click', () => setTheme(b.dataset.th, true)));
    /* BG / EN above the sun and moon; the host page hears about it through "gatetv:lang" */
    $$('.vpLang button').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.lg === lang) return;
      api.setLang(b.dataset.lg);
      root.dispatchEvent(new CustomEvent('gatetv:lang', { detail: lang, bubbles: true }));
    }));
    let savedTheme = null; try { savedTheme = localStorage.getItem('gatetv.theme'); } catch (e) {}
    setTheme(savedTheme || root.dataset.theme || 'light');

    /* "open an external file" under the list: same as dropping files onto the monitor */
    const extIn = $('.vpExtIn');
    $('[data-a="ext"]').addEventListener('click', () => extIn.click());
    extIn.addEventListener('change', () => { if (extIn.files.length) addFiles(extIn.files); extIn.value = ''; });

    const src = root.dataset.videos;
    const base = src ? new URL(src, location.href) : null, abs = u => u && base ? new URL(u, base).href : u;
    const loadPlaylist = () => {
      if (!base) { drawList(); return Promise.resolve(); }
      return fetch(base.href, { cache: 'no-cache' }).then(r => r.json()).then(D => {
        cats = (D.categories || []).filter(c => c && c.id); drawCatSel();
        const remote = (D.videos || []).filter(x => x && x.src).map((x, i) => Object.assign({}, x, {
          id: String(x.id || i), src: abs(x.src), poster: abs(x.poster),
          subs: Object.fromEntries(Object.entries(x.subs || {}).map(([k, u]) => [k, abs(u)])),
        }));
        list = remote.concat(list.filter(x => x.local));
        if (cur && !cur.local) { const same = list.find(x => x.id === cur.id); if (same) cur = same; }
        drawList(); fitList();
      }).catch(() => drawList());
    };

    /* ---------- staff login (padlock): upload videos and subtitles, set their order ---------- */
    const apiUrl = root.dataset.api ? new URL(root.dataset.api, location.href).href : base ? new URL('api.php', base).href : null;
    const call = (a, json) => fetch(apiUrl + '?a=' + a, { method: json === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: json === undefined ? {} : { 'Content-Type': 'application/json' }, body: json === undefined ? undefined : JSON.stringify(json) })
      .then(async r => { let d = {}; try { d = await r.json(); } catch (e) {} if (!r.ok) throw Object.assign(new Error(d.error || ('HTTP ' + r.status)), { status: r.status }); return d; });
    const upload = (file, name, onp) => new Promise((res, rej) => {
      const x = new XMLHttpRequest(); x.open('POST', apiUrl + '?a=upload&name=' + encodeURIComponent(name)); x.withCredentials = true;
      x.upload.onprogress = e => { if (e.lengthComputable && onp) onp(e.loaded / e.total); };
      x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch (e) {} if (x.status < 300 && d.path) res(d); else rej(Object.assign(new Error(d.error || ('HTTP ' + x.status)), { status: x.status })); };
      x.onerror = () => rej(new Error(L('няма връзка със сървъра', 'no connection to the server'))); x.send(file);
    });
    /* a still from about 1 s into the clip becomes its poster */
    const makePoster = file => new Promise(res => {
      const u = URL.createObjectURL(file), vv = document.createElement('video'); let done = false;
      const fin = b => { if (done) return; done = true; URL.revokeObjectURL(u); vv.removeAttribute('src'); res(b); };
      vv.muted = true; vv.playsInline = true; vv.preload = 'auto'; vv.src = u;
      vv.onloadedmetadata = () => { vv.currentTime = Math.min(1, (vv.duration || 2) / 10); };
      vv.onseeked = () => { try { const w = 640, h = Math.round(w * (vv.videoHeight || 360) / (vv.videoWidth || 640)), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(vv, 0, 0, w, h); c.toBlob(b => fin(b), 'image/jpeg', .82); } catch (e) { fin(null); } };
      vv.onerror = () => fin(null); setTimeout(() => fin(null), 15000);
    });
    const BGL = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya' };
    const slug = s => (String(s).toLowerCase().replace(/[а-я]/g, c => BGL[c] || '').normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'clip');
    const extOf = n => (String(n).match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();

    let adm = null;
    const openAdmin = () => {
      if (!apiUrl) return alert(L('Модулът няма зададен videos.json.', 'The module has no videos.json set.'));
      if (!adm) {
        const el = document.createElement('div'); el.className = 'gtvAdm'; el.hidden = true;
        el.innerHTML = `<div class="gaBox" role="dialog" aria-modal="true"><header><span class="gaLock">${IC.lock}</span><b>GATE TV</b><span class="gaSub2"></span><button type="button" class="gaX">×</button></header><div class="gaBody"></div></div>`;
        document.body.appendChild(el);
        adm = { el, body: el.querySelector('.gaBody'), items: [], saveT: 0, drag: -1 };
        el.addEventListener('mousedown', e => { if (e.target === el) closeAdmin(); });
        el.querySelector('.gaX').addEventListener('click', closeAdmin);
        el.addEventListener('keydown', e => { if (e.key === 'Escape') closeAdmin(); });
      }
      adm.el.querySelector('.gaSub2').textContent = L('Служебен вход', 'Staff login');
      adm.el.querySelector('.gaX').setAttribute('aria-label', L('Затвори', 'Close'));
      adm.el.hidden = false; document.documentElement.classList.add('gtvBigOn'); v.pause();
      adm.body.innerHTML = `<p class="gaHint">…</p>`;
      call('me').then(d => d.admin ? showMain() : showLogin()).catch(() => showLogin(L('Няма връзка със сървъра (api.php).', 'No connection to the server (api.php).')));
    };
    /* yes/no question drawn inside the panel (browser confirm() dialogs are blocked in embedded views and some portals) */
    const ask = (text, yes) => new Promise(res => {
      const old = adm.el.querySelector('.gaAsk'); if (old) old.remove();
      const d = document.createElement('div'); d.className = 'gaAsk';
      d.innerHTML = `<div class="gaAskIn" role="alertdialog" aria-modal="true"><p>${esc(text)}</p><div class="gaAskBtns"><button type="button" class="gaBtn" data-no>${L('Отказ', 'Cancel')}</button><button type="button" class="gaBtn gaDanger" data-yes>${esc(yes)}</button></div></div>`;
      adm.el.querySelector('.gaBox').appendChild(d); d.querySelector('[data-no]').focus();
      const done = ok => { d.remove(); res(ok); };
      d.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('[data-yes]')) done(true); else if (e.target.closest('[data-no]') || e.target === d) done(false); });
      d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } });
    });
    const closeAdmin = async () => {
      if (!adm || adm.el.hidden) return;
      if (adm.items.some(x => x._up) && !(await ask(L('Още се качва файл. Ако затворите, качването ще спре. Да затворя ли все пак?', 'A file is still uploading. Closing stops the upload. Close anyway?'), L('Затвори', 'Close')))) return;
      adm.el.hidden = true; document.documentElement.classList.remove('gtvBigOn'); loadPlaylist();
    };
    $('[data-a="admin"]').addEventListener('click', openAdmin);
    /* the padlock appears only where api.php really answers (PHP host); on static hosting such as GitHub Pages it stays hidden */
    { const lk = $('[data-a="admin"]'); lk.style.visibility = 'hidden';
      if (apiUrl) call('me').then(d => { if (d && typeof d.admin === 'boolean') lk.style.visibility = ''; }).catch(() => {}); }

    const showLogin = msg => {
      adm.body.innerHTML = `<form class="gaLogin"><label for="gaPw">${L('Парола', 'Password')}</label>
        <div class="gaRowF"><input id="gaPw" type="password" autocomplete="current-password" required><button class="gaBtn gaPrimary" type="submit">${L('Вход', 'Log in')}</button></div>
        <p class="gaErr">${msg ? esc(msg) : ''}</p></form>`;
      const f = adm.body.querySelector('form'), pw = f.querySelector('input');
      setTimeout(() => pw.focus(), 30);
      f.addEventListener('submit', e => {
        e.preventDefault(); const b = f.querySelector('button'); b.disabled = true; f.querySelector('.gaErr').textContent = '';
        call('login', { password: pw.value }).then(showMain).catch(err => {
          b.disabled = false; pw.select();
          f.querySelector('.gaErr').textContent = err.status === 401 ? L('Грешна парола.', 'Wrong password.') : L('Грешка: ', 'Error: ') + err.message;
        });
      });
    };
    const showMain = () => {
      adm.body.innerHTML = `<div class="gaTools"><label class="gaBtn gaPrimary">${IC.up}<span>${L('Качи видео', 'Upload video')}</span><input type="file" accept="video/*" multiple hidden></label>
          <span class="gaStatus"></span><button type="button" class="gaBtn gaOut">${L('Изход', 'Log out')}</button></div>
        <p class="gaHint">${L('Подредете клиповете, като ги влачите за ⠿ или със стрелките. Към всеки клип може да качите субтитри BG и EN (.srt или .vtt). Промените се запазват автоматично.', 'Order the clips by dragging the ⠿ handle or with the arrows. Each clip can have BG and EN subtitles (.srt or .vtt). Changes are saved automatically.')}</p>
        <ol class="gaList"></ol>`;
      adm.body.querySelector('.gaOut').addEventListener('click', () => call('logout', {}).finally(() => showLogin()));
      const vin = adm.body.querySelector('.gaTools input');
      vin.addEventListener('change', () => { addVideos([...vin.files]); vin.value = ''; });
      fetch(base.href, { cache: 'no-cache' }).then(r => r.json()).then(D => { adm.cats = (D.categories || []).filter(c => c && c.id); adm.items = (D.videos || []).filter(x => x && x.src); drawAdm(); }).catch(() => { adm.items = []; drawAdm(); });
    };
    const status = (t, cls) => { const s = adm.body.querySelector('.gaStatus'); if (s) { s.textContent = t; s.className = 'gaStatus' + (cls ? ' ' + cls : ''); } };
    const clean = x => Object.fromEntries(Object.entries(x).filter(([k]) => k[0] !== '_'));
    const save = () => {
      clearTimeout(adm.saveT); status(L('Запазване…', 'Saving…'));
      return call('save', { videos: adm.items.filter(x => !x._up && !x._err && x.src).map(clean) })
        .then(() => status(L('Запазено ✓', 'Saved ✓'), 'ok'))
        .catch(err => { if (err.status === 401) showLogin(L('Сесията изтече — влезте отново.', 'Session expired — please log in again.')); else status(L('Не е запазено: ', 'Not saved: ') + err.message, 'bad'); throw err; });
    };
    const saveSoon = () => { clearTimeout(adm.saveT); status(L('Промени…', 'Changes…')); adm.saveT = setTimeout(() => save().catch(() => {}), 700); };
    const dropFiles = paths => { paths = paths.filter(Boolean); if (paths.length) call('delete', { paths }).catch(() => {}); };

    const drawAdm = () => {
      const ol = adm.body.querySelector('.gaList'); if (!ol) return;
      if (!adm.items.length) { ol.innerHTML = `<li class="gaEmpty">${L('Още няма качени клипове.', 'No clips uploaded yet.')}</li>`; return; }
      ol.innerHTML = adm.items.map((x, i) => {
        const t = x.t && typeof x.t === 'object' ? x.t : { bg: x.t || '', en: x.t || '' };
        const th = x.poster ? `<img src="${esc(abs(x.poster))}" alt="">` : x.src ? `<video src="${esc(abs(x.src))}#t=1" preload="metadata" muted></video>` : '';
        const sub = l => x.subs && x.subs[l]
          ? `<span class="gaSubOn"><label title="${L('Смени', 'Replace')}">${l.toUpperCase()} ✓<input type="file" accept=".srt,.vtt" hidden data-sub="${l}"></label><button type="button" data-unsub="${l}" title="${L('Махни', 'Remove')}">×</button></span>`
          : `<label class="gaSubAdd">+ ${l.toUpperCase()}<input type="file" accept=".srt,.vtt" hidden data-sub="${l}"></label>`;
        const busy = x._up || x._err;
        return `<li class="gaRow${x._up ? ' up' : ''}${x._err ? ' err' : ''}" data-i="${i}">
          <span class="gaGrip" title="${L('Влачете, за да преместите', 'Drag to move')}">${IC.grip}</span><span class="gaNo">${i + 1}</span>
          <span class="gaTh">${th}</span>
          <div class="gaTitles">
            ${(adm.cats || []).length ? `<select data-cat class="gaCat${x.cat ? '' : ' empty'}" ${busy ? 'disabled' : ''} aria-label="${L('Категория', 'Category')}"><option value="">${L('— изберете категория —', '— choose a category —')}</option>${adm.cats.map(c => `<option value="${esc(c.id)}"${x.cat === c.id ? ' selected' : ''}>${esc(c[lang] || c.en || c.id)}</option>`).join('')}</select>` : '<span></span>'}
            <small class="gaSubHead">${busy ? '' : L('Субтитри', 'Subtitles')}</small>
            <input data-tl="bg" value="${esc(t.bg)}" placeholder="${L('Заглавие на български', 'Title in Bulgarian')}" ${busy ? 'disabled' : ''}><span class="gaSubCell">${busy ? '' : sub('bg')}</span>
            <input data-tl="en" value="${esc(t.en)}" placeholder="${L('Заглавие на английски', 'Title in English')}" ${busy ? 'disabled' : ''}><span class="gaSubCell">${busy ? '' : sub('en')}</span>
            ${x._up ? `<div class="gaProg"><i style="width:${Math.round((x._p || 0) * 100)}%"></i><em>${esc(x._msg || '')}</em></div>` : ''}${x._err ? `<div class="gaErr">${esc(x._err)}</div>` : ''}</div>
          <div class="gaMove"><button type="button" data-mv="-1" ${i === 0 || busy ? 'disabled' : ''} aria-label="${L('Нагоре', 'Up')}">↑</button><button type="button" data-mv="1" ${i === adm.items.length - 1 || busy ? 'disabled' : ''} aria-label="${L('Надолу', 'Down')}">↓</button><button type="button" class="gaDel" data-del ${x._up ? 'disabled' : ''} aria-label="${L('Изтрий', 'Delete')}">${IC.bin}</button></div>
        </li>`;
      }).join('');
    };
    const move = (from, to) => { if (to < 0 || to >= adm.items.length || from === to) return; const [x] = adm.items.splice(from, 1); adm.items.splice(to, 0, x); drawAdm(); saveSoon(); };
    const rowOf = e => { const li = e.target.closest('.gaRow'); return li ? { li, i: +li.dataset.i, x: adm.items[+li.dataset.i] } : null; };

    /* uploads run one after another; a clip is added to the playlist only when its video (and poster) are on the server */
    let queue = Promise.resolve();
    const addVideos = files => files.forEach(f => {
      const name = f.name.replace(/\.[^.]+$/, ''), id = slug(name) + '-' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4);
      const x = { id, src: '', t: { bg: name, en: name }, subs: {}, _up: true, _p: 0, _msg: L('чака…', 'waiting…') };
      adm.items.push(x); drawAdm();
      const prog = p => { x._p = p; x._msg = Math.round(p * 100) + '%'; const li = adm.body.querySelector(`.gaRow[data-i="${adm.items.indexOf(x)}"] .gaProg`); if (li) { li.querySelector('i').style.width = Math.round(p * 100) + '%'; li.querySelector('em').textContent = x._msg; } };
      queue = queue.then(() => upload(f, id + (extOf(f.name) || '.mp4'), prog)
        .then(d => { x.src = d.path; x._msg = L('кадър за корица…', 'poster frame…'); drawAdm(); return makePoster(f); })
        .then(b => b ? upload(b, id + '.jpg').then(d => { x.poster = d.path; }).catch(() => {}) : null)
        .then(() => { delete x._up; delete x._msg; delete x._p; drawAdm(); return save(); })
        .catch(err => { if (err.status === 401) return showLogin(L('Сесията изтече — влезте отново.', 'Session expired — please log in again.')); delete x._up; x._err = L('Не се качи: ', 'Upload failed: ') + err.message; drawAdm(); }));
    });

    document.addEventListener('input', e => {
      if (!adm || !adm.el.contains(e.target) || !e.target.dataset.tl) return;
      const r = rowOf(e); if (!r) return;
      if (!r.x.t || typeof r.x.t !== 'object') r.x.t = { bg: r.x.t || '', en: r.x.t || '' };
      r.x.t[e.target.dataset.tl] = e.target.value; saveSoon();
    });
    document.addEventListener('change', e => {
      if (!adm || !adm.el.contains(e.target) || !('cat' in e.target.dataset)) return;
      const r = rowOf(e); if (!r) return;
      r.x.cat = e.target.value; e.target.classList.toggle('empty', !e.target.value); saveSoon();
    });
    document.addEventListener('change', e => {
      if (!adm || !adm.el.contains(e.target) || !e.target.dataset.sub) return;
      const r = rowOf(e), l = e.target.dataset.sub, f = e.target.files[0]; if (!r || !f) return;
      if (!/\.(srt|vtt)$/i.test(f.name)) return status(L('Субтитрите трябва да са .srt или .vtt', 'Subtitles must be .srt or .vtt'), 'bad');
      status(L('Качване на субтитри…', 'Uploading subtitles…'));
      upload(f, r.x.id + '.' + l + extOf(f.name)).then(d => {
        const old = r.x.subs && r.x.subs[l]; r.x.subs = Object.assign({}, r.x.subs, { [l]: d.path }); drawAdm();
        return save().then(() => dropFiles([old]));
      }).catch(err => { if (err.status === 401) showLogin(L('Сесията изтече — влезте отново.', 'Session expired — please log in again.')); else status(L('Не се качи: ', 'Upload failed: ') + err.message, 'bad'); });
    });
    document.addEventListener('click', async e => {
      if (!adm || !adm.el.contains(e.target) || e.target.closest('.gaAsk')) return;
      const r = rowOf(e); if (!r) return;
      const mv = e.target.closest('[data-mv]'), un = e.target.closest('[data-unsub]'), del = e.target.closest('[data-del]');
      if (mv) move(r.i, r.i + +mv.dataset.mv);
      else if (un) {
        const l = un.dataset.unsub;
        if (!(await ask(L(`Да махна ли ${l.toUpperCase()} субтитрите на този клип?`, `Remove the ${l.toUpperCase()} subtitles of this clip?`), L('Махни', 'Remove')))) return;
        const old = r.x.subs[l]; r.x.subs = Object.assign({}, r.x.subs); delete r.x.subs[l]; drawAdm(); save().then(() => dropFiles([old])).catch(() => {});
      } else if (del) {
        const nm = r.x.t && typeof r.x.t === 'object' ? (r.x.t[lang] || r.x.t.bg) : r.x.t;
        if (!r.x._err && !(await ask(L(`Да изтрия ли клипа „${nm}“ заедно с файловете му? Това не може да се върне.`, `Delete the clip “${nm}” and its files? This cannot be undone.`), L('Изтрий', 'Delete')))) return;
        const at = adm.items.indexOf(r.x); if (at < 0) return;
        adm.items.splice(at, 1); drawAdm();
        const files = [r.x.src, r.x.poster, ...Object.values(r.x.subs || {})];
        save().then(() => dropFiles(files)).catch(() => {});
      }
    });
    /* drag to reorder: only from the ⠿ handle, so the title fields stay easy to edit */
    document.addEventListener('mousedown', e => { if (!adm || !adm.el.contains(e.target)) return; const g = e.target.closest('.gaGrip'); if (g) g.closest('.gaRow').draggable = true; });
    document.addEventListener('dragstart', e => { if (!adm || !adm.el.contains(e.target)) return; const r = rowOf(e); if (!r || !r.li.draggable) return; adm.drag = r.i; r.li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(r.i)); });
    document.addEventListener('dragover', e => {
      if (!adm || adm.drag < 0 || !adm.el.contains(e.target)) return; const r = rowOf(e); if (!r) return; e.preventDefault();
      adm.body.querySelectorAll('.gaRow').forEach(li => li.classList.remove('over-top', 'over-bot'));
      const bb = r.li.getBoundingClientRect(); r.li.classList.add(e.clientY < bb.top + bb.height / 2 ? 'over-top' : 'over-bot');
    });
    document.addEventListener('drop', e => {
      if (!adm || adm.drag < 0 || !adm.el.contains(e.target)) return; const r = rowOf(e); if (!r) return; e.preventDefault();
      const bb = r.li.getBoundingClientRect(); let to = r.i + (e.clientY < bb.top + bb.height / 2 ? 0 : 1); const from = adm.drag;
      if (from < to) to--; adm.drag = -1; move(from, to); drawAdm();
    });
    document.addEventListener('dragend', () => { if (!adm) return; adm.drag = -1; adm.body.querySelectorAll('.gaRow').forEach(li => { li.draggable = false; li.classList.remove('dragging', 'over-top', 'over-bot'); }); });

    const api = {
      setLang(l) { lang = l === 'en' ? 'en' : 'bg'; root.dataset.lang = lang; texts(); drawCatSel(); drawList(); menuHtml(); spdHtml(); if (adm && !adm.el.hidden) openAdmin(); },
      get video() { return v; }, openAdmin, reload: loadPlaylist,
    };
    root.__gtv = api;
    texts(); menuHtml(); spdHtml(); ui();
    loadPlaylist();
    return api;
  }

  const GateTV = {
    mount,
    mountAll() { return [...document.querySelectorAll('.gate-tv,[data-gate-tv]')].map(mount); },
    setLang(l) { document.querySelectorAll('.gtv').forEach(r => r.__gtv && r.__gtv.setLang(l)); },
  };
  window.GateTV = GateTV;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', GateTV.mountAll); else GateTV.mountAll();
})();
