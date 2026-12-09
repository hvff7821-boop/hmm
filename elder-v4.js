/* 银龄智伴 v4 老人端增强：图标 / 报平安 / 附近定位 */
(function () {
  if (window.__yl_v4) return;
  window.__yl_v4 = 1;

  var style = document.createElement("style");
  style.textContent =
    ".checkin-bar{margin:0 0 16px}" +
    ".checkin-btn{width:100%;display:flex;align-items:center;gap:14px;padding:18px;border-radius:22px;border:3px solid #7BC99A;background:linear-gradient(135deg,#E8F8EF,#D4F0E0);box-shadow:0 8px 20px rgba(15,156,88,.16);text-align:left}" +
    ".checkin-btn:active{transform:scale(.98)}" +
    ".ci-ico{font-size:2.4rem;line-height:1}" +
    ".ci-txt{display:flex;flex-direction:column;gap:3px}" +
    ".ci-txt b{font-size:1.3rem;font-weight:900;color:#0B7A45}" +
    ".ci-txt small{font-size:1rem;color:#2E6B4A;font-weight:600}" +
    ".checkin-btn.done{border-color:#0F9C58;background:linear-gradient(135deg,#C8F0D8,#A8E6C0)}" +
    ".func .ico.emoji{font-size:2.8rem;line-height:1;width:80px;height:80px;border-radius:22px;display:grid;place-items:center;margin-bottom:14px;background:rgba(255,255,255,.25)}";
  document.head.appendChild(style);

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) {
      return null;
    }
  }

  window.checkInSafe = function () {
    store("checkin_" + todayKey(), String(Date.now()));
    if (typeof careSend === "function") careSend({ t: "checkin", ok: 1, msg: "今日报平安" });
    var btn = document.querySelector(".checkin-btn");
    if (btn) {
      btn.classList.add("done");
      var b = btn.querySelector(".ci-txt b");
      var s = btn.querySelector(".ci-txt small");
      if (b) b.textContent = "今日已报平安";
      if (s) s.textContent = "家人已经看到，谢谢您";
    }
    if (typeof toast === "function") toast("已报平安，家人会看到");
    if (typeof speak === "function") speak("已报平安，家人会看到您很好");
  };

  window.openNearbyMap = function (keyword) {
    keyword = keyword || "药店";
    var tip = document.getElementById("nearbyMapTip");
    if (tip) tip.textContent = "正在获取您的位置…请稍等几秒";
    if (typeof speak === "function") speak("正在定位，请稍等");
    function openWith(lat, lng) {
      var url =
        "https://uri.amap.com/search?keyword=" +
        encodeURIComponent(keyword) +
        "&coordinate=" +
        lng +
        "," +
        lat +
        "&callnative=1&src=yinlingzhiban";
      if (tip) tip.textContent = "已按您当前定位打开「" + keyword + "」。";
      window.location.href = url;
    }
    function fail(msg) {
      if (tip) tip.textContent = msg || "定位失败。请打开定位权限，或打电话给家人。";
      if (typeof speak === "function") speak("定位失败，请打开定位权限，或打电话给家人");
      if (typeof toast === "function") toast(msg || "定位失败");
    }
    if (!navigator.geolocation) {
      fail("当前手机不支持定位");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        openWith(pos.coords.latitude, pos.coords.longitude);
      },
      function (err) {
        var m = "定位失败";
        if (err && err.code === 1) m = "您拒绝了定位权限，请在设置中允许，或打电话给家人";
        else if (err && err.code === 2) m = "暂时拿不到位置，请到信号好的地方再试";
        else if (err && err.code === 3) m = "定位超时，请再点一次";
        fail(m);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  };

  window.findNearby = function () {
    var box = document.getElementById("nearbyResult");
    if (!box) return;
    var sosBtn = document.querySelector(".sos");
    if (sosBtn) sosBtn.style.display = "none";
    var family = typeof getFamilyPhone === "function" ? getFamilyPhone() : "";
    var esc =
      typeof window.esc === "function"
        ? window.esc
        : function (s) {
            return String(s || "");
          };
    box.innerHTML =
      '<div class="nearby-card">' +
      '<h3 style="font-size:1.35rem;font-weight:900">需要找药店或医院？</h3>' +
      '<p style="font-size:1.08rem;line-height:1.6;margin:10px 0 16px">最稳妥是打电话给家人。要自己去，点「找附近药店」，会用您现在的位置打开地图。</p>' +
      '<div class="nearby-actions">' +
      (family
        ? '<a class="btn big btn-blue" href="tel:' +
          esc(family) +
          '" style="font-size:1.28rem;padding:20px;min-height:64px">打电话给家人</a>'
        : '<button class="btn big btn-blue" onclick="setFamilyPhone&&setFamilyPhone()" style="font-size:1.2rem;padding:20px;width:100%;min-height:64px">先设置家人电话</button>') +
      '<button class="btn big" onclick="openNearbyMap(\'药店\')" style="font-size:1.2rem;padding:18px;min-height:60px;width:100%;background:linear-gradient(145deg,#2f9e65,#24804f)">找附近药店</button>' +
      '<button class="btn big" onclick="openNearbyMap(\'医院\')" style="font-size:1.15rem;padding:18px;min-height:58px;width:100%;background:linear-gradient(145deg,#6c8cff,#5070e8)">找附近医院</button>' +
      '<a class="btn big" href="tel:120" style="font-size:1.15rem;padding:16px;min-height:56px;background:linear-gradient(145deg,#ff5b5b,#d92e2e)">紧急情况打 120</a>' +
      '</div><div id="nearbyMapTip" class="tip" style="font-size:1rem;margin-top:14px">点「找附近药店」后请允许定位。</div></div>';
    if (typeof speak === "function") speak("需要找地方，优先打电话给家人。");
  };

  function patchHome() {
    var grid = document.querySelector(".grid");
    if (!grid) return false;
    if (document.getElementById("checkinBar")) return true;

    var bar = document.createElement("div");
    bar.className = "checkin-bar";
    bar.id = "checkinBar";
    bar.innerHTML =
      '<button class="checkin-btn" onclick="checkInSafe()"><span class="ci-ico">💚</span><span class="ci-txt"><b>今日报平安</b><small>点一下，家人就知道您很好</small></span></button>';
    grid.parentNode.insertBefore(bar, grid);

    var map = [
      { emoji: "💬", desc: "像家人一样说话" },
      { emoji: "💊", desc: "到点大声提醒", rename: "吃药提醒" },
      { emoji: "🛡️", desc: "识别可疑信息", rename: "防诈骗" },
      { emoji: "🆘", desc: "一键打电话" },
      { emoji: "🌤️", desc: "今天冷不冷" },
      { emoji: "📍", desc: "药店和医院" },
    ];
    var btns = grid.querySelectorAll(".func");
    btns.forEach(function (btn, i) {
      if (!map[i]) return;
      var ico = btn.querySelector(".ico");
      if (ico) {
        ico.classList.add("emoji");
        ico.innerHTML = map[i].emoji;
      }
      var nm = btn.querySelector(".name");
      if (nm && map[i].rename) nm.textContent = map[i].rename;
      var ds = btn.querySelector(".desc");
      if (ds) ds.textContent = map[i].desc;
    });

    if (store("checkin_" + todayKey())) {
      var btn = document.querySelector(".checkin-btn");
      if (btn) {
        btn.classList.add("done");
        var b = btn.querySelector(".ci-txt b");
        var s = btn.querySelector(".ci-txt small");
        if (b) b.textContent = "今日已报平安";
        if (s) s.textContent = "家人已经看到";
      }
    }
    return true;
  }

  function tryPatch() {
    if (patchHome()) return;
    setTimeout(tryPatch, 200);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tryPatch);
  else tryPatch();
})();
