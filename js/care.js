/* ============================================================
   银龄智伴 · 家人看护接线（js/care.js）—— 老人端
   开启后把"报平安 / 吃药 / 血压 / 求助 / 活跃"事件发到家庭中继，
   子女在 family.html 输入家庭码即可实时看到。
   边界：只发本软件内的数据；不读其他 App、不定位、不录音。
   通道：js/relay.js（MQTT over WebSocket，公共中继，零服务器）。
   ============================================================ */
(function () {
  'use strict';
  if (window.__yl_care) return;
  window.__yl_care = 1;

  var relay = null;
  var hbTimer = null;

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function code() { return String(ls('familyCode') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
  function isOn() { return ls('careOn') === '1' && code().length === 8; }
  function $(id) { return document.getElementById(id); }
  function toastFn(m) { if (typeof window.toast === 'function') window.toast(m); }
  function speakFn(m) { if (typeof window.speak === 'function') window.speak(m); }

  function setStatus(txt, bad) {
    var el = $('careStatus');
    if (el) { el.textContent = txt; el.style.color = bad ? '#C53030' : '#0D8A4E'; }
  }

  /* ---------- 发送 ---------- */
  function send(ev) {
    ev = ev || {};
    ev.ts = Date.now();
    if (relay) { try { relay.send(ev); } catch (e) {} }
  }

  function pushSnap() {
    if (!relay) return;
    var log = {}, bp = null, checked = false, sos = 0, chat = 0;
    try { log = JSON.parse(ls('medLog') || '{}')[todayKey()] || {}; } catch (e) {}
    try { var bl = JSON.parse(ls('bp') || '[]'); bp = bl && bl[0] ? bl[0] : null; } catch (e) {}
    try { checked = !!ls('checkin_' + todayKey()); } catch (e) {}
    try { sos = +(ls('sosCount_' + todayKey()) || 0); } catch (e) {}
    try { chat = +(ls('chatCount_' + todayKey()) || 0); } catch (e) {}
    var meds = typeof window.getMeds === 'function' ? window.getMeds() : [];
    var contacts = typeof window.getContacts === 'function' ? window.getContacts() : [];
    send({ t: 'snap', checkin: checked, meds: meds, medLog: log, bp: bp, sos: sos, chat: chat, contacts: contacts });
  }

  /* ---------- 中继 ---------- */
  function start() {
    if (!window.YLRelay) { setTimeout(start, 300); return; }
    if (relay) { try { relay.close(); } catch (e) {} }
    relay = new YLRelay.Relay({
      code: code(),
      role: 'elder',
      onStatus: function (s) {
        if (s === 'online') { setStatus('已连接家人看板'); pushSnap(); }
        else if (s === 'connecting') setStatus('连接中…');
        else if (s === 'offline') setStatus('断线重连中…', true);
        else if (s === 'fail') setStatus('连接失败，自动换线路重试', true);
        else if (s === 'closed') setStatus('已关闭');
      },
      onEvent: function (ev) {
        if (!ev || !ev.t) return;
        if (ev.t === 'req') { pushSnap(); return; }
        if (ev.t === 'meds_set' && Array.isArray(ev.list) && ev.list.length && typeof window.setMeds === 'function') {
          window.setMeds(ev.list.slice(0, 12));
          if (typeof window.renderMeds === 'function') window.renderMeds();
          if (typeof window.refreshHome === 'function') window.refreshHome();
          send({ t: 'meds', n: ev.list.length });
          toastFn('家人更新了您的药单');
          speakFn('家人更新了您的药单，点开吃药提醒看看');
        }
      }
    });
    clearInterval(hbTimer);
    hbTimer = setInterval(function () { send({ t: 'active' }); }, 5 * 60 * 1000);
    send({ t: 'active' });
  }

  /* ---------- 对外接口 ---------- */
  window.careSend = function (ev) {
    if (!isOn()) return;
    send(ev);
  };

  window.carePageOpen = function () { renderCare(); };

  window.careTurnOn = function () {
    if (!window.YLRelay) { toastFn('看护模块还没准备好，请再点一次'); return; }
    if (code().length !== 8) ls('familyCode', YLRelay.makeCode());
    ls('careOn', '1');
    start();
    renderCare();
    toastFn('已开启家人看护');
    speakFn('已开启家人看护。家人输入这个码就能看到您今天好不好');
  };
  window.careTurnOff = function () {
    ls('careOn', '0');
    if (relay) { try { relay.close(); } catch (e) {} }
    relay = null;
    clearInterval(hbTimer);
    renderCare();
    toastFn('已关闭家人看护');
    speakFn('家人看护已关闭');
  };
  window.careCopyCode = function () {
    var url = familyUrl();
    function ok() { toastFn('已复制家人网址'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(ok, function () { fb(); });
    } else fb();
    function fb() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        ok();
      } catch (e) { toastFn('复制失败，请记下屏幕上的家庭码'); }
    }
  };

  function familyUrl() {
    try {
      var base = location.origin + location.pathname.replace(/index\.html.*$/, '');
      return base + 'family.html?code=' + code();
    } catch (e) { return 'family.html?code=' + code(); }
  }

  function renderCare() {
    var c = code();
    var on = isOn();
    var codeEl = $('careCode');
    if (codeEl) codeEl.textContent = c ? (c.slice(0, 4) + ' ' + c.slice(4)) : '未生成';
    var onBtn = $('careOnBtn'), offBtn = $('careOffBtn'), copyBtn = $('careCopyBtn');
    if (onBtn) onBtn.style.display = on ? 'none' : 'block';
    if (offBtn) offBtn.style.display = on ? 'block' : 'none';
    if (copyBtn) copyBtn.style.display = on ? 'block' : 'none';
    var urlEl = $('careUrl');
    if (urlEl) urlEl.textContent = on ? ('家人网址：' + familyUrl()) : '';
    if (on) setStatus(relay && relay.connected ? '已连接家人看板' : '连接中…');
    else setStatus('未开启', true);
  }

  /* ---------- 把老人端动作自动同步给家人 ---------- */
  function wrap(name, make) {
    var orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function () {
      var args = arguments;
      var r = orig.apply(this, args);
      try { var ev = make(args, r); if (ev) window.careSend(ev); } catch (e) {}
      return r;
    };
  }

  function bumpSos(num) {
    var k = 'sosCount_' + todayKey();
    var n = 0;
    try { n = +(ls(k) || 0); } catch (e) {}
    ls(k, String(n + 1));
    window.careSend({ t: 'sos', num: num || '' });
  }

  function boot() {
    if (isOn()) start();
    wrap('checkIn', function () { return { t: 'checkin' }; });
    wrap('takeOne', function (a) { return { t: 'med', key: String(a[0] || '') }; });
    wrap('takeAll', function () { return { t: 'med', all: 1 }; });
    wrap('saveBpRecord', function (a, ok) { return ok ? { t: 'bp', h: a[0], l: a[1] } : null; });
    wrap('sendMsg', function () { return { t: 'chat' }; });
    wrap('dialContact', function (a) { bumpSos(String(a[0] || '')); return null; });
    // SOS 大按钮与电话链接（<a href="tel:…">）统一记录
    var sosPage = $('p-sos');
    if (sosPage) {
      sosPage.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== sosPage) {
          if (t.tagName === 'A' && /^tel:/.test(t.getAttribute('href') || '')) { bumpSos((t.getAttribute('href') || '').replace('tel:', '')); break; }
          if (t.tagName === 'BUTTON' && /tel:/.test(t.getAttribute('onclick') || '')) { bumpSos('120'); break; }
          t = t.parentNode;
        }
      }, true);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
