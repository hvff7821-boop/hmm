/* ============================================================
   银龄智伴 · 拍照读字（js/ocr.js）
   功能：拍照 / 相册选图 → 识别文字 → 大字显示 + 语音朗读
   引擎：
     1) 本地免费 OCR：Tesseract.js 简体中文（chi_sim，best_int 模型约 1.7MB，
        引擎全部自托管在本站 vendor/ 目录，首次使用后由 Service Worker 缓存，
        之后离线可用）
     2) 可选 AI 增强：兼容 OpenAI 接口的视觉模型（默认智谱 glm-4v-flash，
        免费额度），需用户在页面里自己填密钥；失败自动回退本地识别
   隐私：照片只在本机 canvas 里压缩处理；
        没填 AI 密钥时照片完全不出手机；填了密钥才会把压缩图发给 AI 接口。
   ============================================================ */
(function () {
  'use strict';
  if (window.__yl_ocr) return;
  window.__yl_ocr = 1;

  /* 识别引擎全部自托管在本站 vendor/ 目录（约 9.8MB，其中中文模型 1.7MB）：
     同源加载无跨域限制，GitHub Pages 自带 CDN 与缓存，Service Worker
     会把引擎缓存下来，之后完全离线可用。
     注意：Worker 内部的 importScripts 不能用相对路径，这里统一转成绝对 URL。 */
  function abs(p) {
    try { return new URL(p, location.href).href; } catch (e) { return p; }
  }
  var CDN = {
    script: abs('./vendor/tesseract.min.js'),
    worker: abs('./vendor/worker.min.js'),
    core: abs('./vendor/'),
    lang: abs('./vendor/')
  };

  var AI_BASE_KEY = 'ylzb_ai_base';
  var AI_KEY_KEY = 'ylzb_ai_key';
  var AI_MODEL_KEY = 'ylzb_ai_model';
  var AI_DEFAULT_BASE = 'https://open.bigmodel.cn/api/paas/v4';
  var AI_DEFAULT_MODEL = 'glm-4v-flash';

  var _libLoading = null;
  var _worker = null;
  var _workerLang = '';
  var _lastText = '';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  /* ---------- AI 设置 ---------- */
  function aiBase() { return (ls(AI_BASE_KEY) || AI_DEFAULT_BASE).replace(/\/+$/, ''); }
  function aiKey() { return ls(AI_KEY_KEY) || ''; }
  function aiModel() { return ls(AI_MODEL_KEY) || AI_DEFAULT_MODEL; }
  function hasAI() { return !!aiKey(); }

  function renderAIState() {
    var el = $('aiState');
    if (!el) return;
    if (hasAI()) {
      el.textContent = '已开启 AI 认字（' + aiModel() + '）：拍照后优先用 AI，连不上自动换本地认字。';
    } else {
      el.textContent = '还没设置 AI 密钥：现在用手机本地认字，不用账号、不用联网。想认得更准，可以在下面粘贴免费的 AI 密钥。';
    }
    var input = $('aiKey');
    if (input && hasAI() && !input.value) input.value = aiKey();
  }
  window.ocrSaveAI = function () {
    var k = (($('aiKey') || {}).value || '').trim();
    if (!k) { toast('请先粘贴密钥'); return; }
    ls(AI_KEY_KEY, k);
    toast('已保存 AI 密钥'); speak('已保存，以后拍照认字更准了');
    renderAIState();
  };
  window.ocrClearAI = function () {
    ls(AI_KEY_KEY, '');
    if ($('aiKey')) $('aiKey').value = '';
    toast('已清除'); renderAIState();
  };

  /* ---------- 页面进出 ---------- */
  window.ocrPageOpen = function () {
    renderAIState();
    var stage = $('scanStage'), busy = $('scanBusy'), res = $('scanResult');
    if (stage) stage.style.display = 'block';
    if (busy) busy.style.display = 'none';
    if (res) res.style.display = 'none';
  };
  window.ocrCapture = function () {
    var input = $('scanCam');
    if (!input) return;
    if (typeof speak === 'function') speak('好的，请对准要读的字，拍一张');
    input.click();
  };
  window.ocrFromAlbum = function () {
    var input = $('scanAlbum');
    if (input) input.click();
  };
  window.ocrReset = function () {
    _lastText = '';
    window.ocrPageOpen();
  };

  function handleFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '')) { toast('请选一张照片'); return; }
    var fr = new FileReader();
    fr.onload = function () { window.ocrProcessDataURL(String(fr.result), file.name || '照片'); };
    fr.onerror = function () { toast('照片读不出来，再试一次'); };
    fr.readAsDataURL(file);
  }
  window.ocrFromAlbumFile = function (el) { handleFile(el && el.files && el.files[0]); if (el) el.value = ''; };
  window.ocrCamFile = function (el) { handleFile(el && el.files && el.files[0]); if (el) el.value = ''; };

  /* ---------- 图片预处理：缩放 + 灰度 + 提对比度 ---------- */
  function prepImage(srcDataUrl, maxEdge, gray, cb) {
    var img = new Image();
    img.onload = function () {
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      var scale = Math.min(1, maxEdge / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
      var cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      var cx = cv.getContext('2d');
      cx.drawImage(img, 0, 0, cw, ch);
      if (gray) {
        try {
          var im = cx.getImageData(0, 0, cw, ch), d = im.data;
          for (var i = 0; i < d.length; i += 4) {
            var g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
            g = (g - 128) * 1.35 + 118; // 对比度增强
            d[i] = d[i + 1] = d[i + 2] = g < 0 ? 0 : g > 255 ? 255 : g;
          }
          cx.putImageData(im, 0, 0);
        } catch (e) { /* 跨域图等极端情况直接用原图 */ }
      }
      cb(cv.toDataURL('image/jpeg', gray ? 0.92 : 0.72));
    };
    img.onerror = function () { cb(null); };
    img.src = srcDataUrl;
  }

  /* ---------- 本地 Tesseract 引擎（懒加载，失败自动重试一次） ---------- */
  function loadLib(cb) {
    if (window.Tesseract) return cb(null);
    if (!_libLoading) {
      _libLoading = new Promise(function (resolve) {
        var tried = 0;
        function inject() {
          tried++;
          var s = document.createElement('script');
          s.src = CDN.script + (CDN.script.indexOf('?') > 0 ? '&' : '?') + 'try=' + tried;
          s.onload = function () { resolve(null); };
          s.onerror = function () {
            s.parentNode && s.parentNode.removeChild(s);
            if (tried < 2) setTimeout(inject, 1500);
            else { _libLoading = null; resolve(new Error('引擎脚本下载失败，请检查网络后重试')); }
          };
          document.head.appendChild(s);
        }
        inject();
      });
    }
    _libLoading.then(function (err) { cb(err || null); });
  }

  function getWorker(onProgress) {
    return new Promise(function (resolve, reject) {
      loadLib(function (err) {
        if (err) { reject(new Error('引擎脚本下载失败，请检查网络后重试')); return; }
        if (_worker && _workerLang === 'chi_sim') { resolve(_worker); return; }
        var opts = {
          workerPath: CDN.worker,
          corePath: CDN.core,
          langPath: CDN.lang,
          logger: function (m) {
            if (m && m.status === 'recognizing text' && onProgress) {
              onProgress(Math.round((m.progress || 0) * 100));
            }
          }
        };
        try {
          window.Tesseract.createWorker('chi_sim', 1, opts).then(function (w) {
            _worker = w; _workerLang = 'chi_sim';
            resolve(w);
          }).catch(reject);
        } catch (e) { reject(e); }
      });
    });
  }

  function localRecognize(dataUrl, onDone) {
    setBusy('正在认字，请稍等几秒…');
    getWorker(function (pct) { setBusy('正在认字 ' + pct + '%…'); })
      .then(function (w) { return w.recognize(dataUrl); })
      .then(function (res) {
        var text = res && res.data && res.data.text ? String(res.data.text) : '';
        onDone(text, '手机本地认字（免费，未联网上传照片）');
      })
      .catch(function (e) {
        onDone(null, '本地认字没成功：' + (e && e.message ? e.message : '请重试'));
      });
  }

  /* ---------- AI 视觉识别（可选） ---------- */
  function aiRecognize(dataUrl) {
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 25000);
    var body = {
      model: aiModel(),
      temperature: 0.1,
      messages: [{
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: dataUrl } },
          { type: 'text', text: '请把图片里的所有文字，按原样整理成简体中文文本输出。只输出文字本身，不要任何解释、前缀或标点说明。' }
        ]
      }]
    };
    return fetch(aiBase() + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + aiKey() },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('AI 接口返回 ' + r.status);
      return r.json();
    }).then(function (j) {
      var c = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (typeof c === 'string') return c;
      if (Array.isArray(c)) {
        return c.map(function (p) { return (p && (p.text || '')) || ''; }).join('');
      }
      return '';
    });
  }

  /* ---------- 主流程 ---------- */
  function setBusy(t) { var b = $('scanBusyText'); if (b) b.textContent = t; }

  function showResult(text, note) {
    var stage = $('scanStage'), busy = $('scanBusy'), res = $('scanResult'), out = $('scanText'), noteEl = $('scanEngineNote');
    if (busy) busy.style.display = 'none';
    if (stage) stage.style.display = 'none';
    if (!res) return;
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!text) {
      res.style.display = 'block';
      if (out) out.textContent = '（没认出字来）';
      if (noteEl) noteEl.textContent = (note || '') + '。请离近一点、光线亮一点，字摆正再拍一张。';
      speak('没认出字来。请离近一点，光线亮一点，再拍一张');
      return;
    }
    _lastText = text;
    res.style.display = 'block';
    if (out) out.textContent = text;
    if (noteEl) noteEl.textContent = note || '';
    var head = text.length > 90 ? text.slice(0, 90) + '，后面的字您看屏幕' : text;
    speak('认好了，我念给您听：' + head);
    if (typeof careSend === 'function') { try { careSend({ t: 'ocr', n: text.length }); } catch (e) {} }
  }

  window.ocrProcessDataURL = function (dataUrl, sourceName) {
    if (!dataUrl) { toast('照片读不出来，再试一次'); return; }
    if (hasAI()) {
      setBusy('AI 正在看图，请稍等…');
      var stage = $('scanStage'), busy = $('scanBusy');
      if (stage) stage.style.display = 'none';
      if (busy) busy.style.display = 'block';
      prepImage(dataUrl, 1024, false, function (small) {
        if (!small) { localRecognize(dataUrl, showResult); return; }
        aiRecognize(small)
          .then(function (text) {
            if (text && text.trim()) showResult(text, 'AI 认字（' + aiModel() + '）');
            else localRecognize(dataUrl, showResult);
          })
          .catch(function () { localRecognize(dataUrl, showResult); });
      });
      return;
    }
    prepImage(dataUrl, 1600, true, function (full) {
      if (!full) { showResult(null, '照片处理失败'); return; }
      localRecognize(full, showResult);
    });
  };

  /* ---------- 结果操作 ---------- */
  window.ocrSpeakResult = function () {
    if (!_lastText) { toast('还没有识别结果'); return; }
    speak('我再念一遍：' + _lastText);
  };
  window.ocrCopy = function () {
    if (!_lastText) { toast('还没有识别结果'); return; }
    function ok() { toast('已复制'); speak('已复制'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(_lastText).then(ok, function () { fallbackCopy(); });
    } else fallbackCopy();
    function fallbackCopy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = _lastText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        ok();
      } catch (e) { toast('复制失败，请手动选择文字'); }
    }
  };

  /* ---------- 初始化 ---------- */
  function boot() {
    var cam = $('scanCam'), album = $('scanAlbum');
    if (cam) cam.addEventListener('change', function () { window.ocrCamFile(cam); });
    if (album) album.addEventListener('change', function () { window.ocrFromAlbumFile(album); });
    renderAIState();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
