/* ============================================================
   银龄智伴 · 定位工具（v3.0）
   解决两个真实问题：
   1) 手机 GPS 给的是 WGS-84（国际坐标），高德/腾讯地图要 GCJ-02（火星坐标），
      国内两者固定相差 300~600 米 —— 不转换就会"差几百米"。
   2) 单次 getCurrentPosition 可能拿到 WiFi/基站粗定位，或 1 分钟前的旧点。
      这里多次采样，取误差最小的一个。
   ============================================================ */
(function (root) {
  'use strict';

  var PI = Math.PI;
  var A = 6378245.0;            // 克拉索夫斯基椭球长半轴
  var EE = 0.00669342162296594323;

  function outOfChina(lng, lat) {
    return !(lng > 73.66 && lng < 135.05 && lat > 3.86 && lat < 53.55);
  }

  function transformLat(x, y) {
    var r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    r += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
    r += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3;
    r += (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
    return r;
  }

  function transformLng(x, y) {
    var r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    r += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
    r += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3;
    r += (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
    return r;
  }

  // WGS-84 -> GCJ-02
  function wgs84ToGcj02(lng, lat) {
    if (outOfChina(lng, lat)) return [lng, lat];
    var dLat = transformLat(lng - 105.0, lat - 35.0);
    var dLng = transformLng(lng - 105.0, lat - 35.0);
    var radLat = lat / 180.0 * PI;
    var magic = Math.sin(radLat);
    magic = 1 - EE * magic * magic;
    var sqrtMagic = Math.sqrt(magic);
    dLat = (dLat * 180.0) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI);
    dLng = (dLng * 180.0) / (A / sqrtMagic * Math.cos(radLat) * PI);
    return [lng + dLng, lat + dLat];
  }

  // GCJ-02 -> WGS-84（粗略反解，够日常用）
  function gcj02ToWgs84(lng, lat) {
    var g = wgs84ToGcj02(lng, lat);
    return [lng * 2 - g[0], lat * 2 - g[1]];
  }

  // 两点间球面距离（米）
  function distance(lng1, lat1, lng2, lat2) {
    var R = 6371000;
    var dLat = (lat2 - lat1) * PI / 180;
    var dLng = (lng2 - lng1) * PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * PI / 180) * Math.cos(lat2 * PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /* 多次采样取最准的一次
     opts.minAccuracy  达到这个误差（米）就提前收工，默认 25
     opts.maxMs        最多等多久，默认 10000
     opts.need         至少拿到几个点才罢休（不够就用最好的那个） */
  function getBestPosition(opts) {
    opts = opts || {};
    var minAcc = opts.minAccuracy || 25;
    var maxMs = opts.maxMs || 10000;
    return new Promise(function (resolve, reject) {
      if (!navigator.geolocation) { reject(new Error('unsupported')); return; }
      var best = null, done = false, wid = null, timer = null, samples = 0;

      function finish(err) {
        if (done) return;
        done = true;
        if (wid !== null) { try { navigator.geolocation.clearWatch(wid); } catch (e) {} }
        if (timer) clearTimeout(timer);
        if (best) resolve(best);
        else reject(err || new Error('no-position'));
      }

      timer = setTimeout(function () { finish(); }, maxMs);

      // 兜底：watch 有时迟迟不回第一个点（尤其 iOS 首次定位），
      // 2.5 秒还没动静就再单独要一次，谁先到用谁。
      setTimeout(function () {
        if (done || best) return;
        try {
          navigator.geolocation.getCurrentPosition(function (p2) {
            if (done || !p2 || !p2.coords) return;
            if (!best || (p2.coords.accuracy || 1e9) < best.coords.accuracy) best = p2;
            samples++;
          }, function () {}, { enableHighAccuracy: true, maximumAge: 0, timeout: maxMs });
        } catch (e) {}
      }, 2500);

      try {
        wid = navigator.geolocation.watchPosition(function (pos) {
          if (done || !pos || !pos.coords) return;
          var acc = pos.coords.accuracy;
          if (!isFinite(acc) || acc <= 0) return;
          samples++;
          if (!best || acc < best.coords.accuracy) best = pos;
          if (acc <= minAcc) finish();
        }, function (err) {
          if (!best) finish(err);
        }, { enableHighAccuracy: true, maximumAge: 0, timeout: maxMs });
      } catch (e) {
        navigator.geolocation.getCurrentPosition(
          function (p) { if (!done) { done = true; resolve(p); } },
          function (e2) { if (!done) { done = true; reject(e2); } },
          { enableHighAccuracy: true, maximumAge: 0, timeout: maxMs }
        );
      }
    });
  }

  // 误差分级：给人话，不给人看数字
  function accuracyLevel(m) {
    if (!m && m !== 0) return { level: 'unknown', text: '精度未知', good: false };
    if (m <= 20) return { level: 'high', text: '很准（误差约 ' + Math.round(m) + ' 米）', good: true };
    if (m <= 50) return { level: 'ok', text: '比较准（误差约 ' + Math.round(m) + ' 米）', good: true };
    if (m <= 150) return { level: 'low', text: '偏差较大（误差约 ' + Math.round(m) + ' 米）', good: false };
    return { level: 'bad', text: '不准（误差约 ' + Math.round(m) + ' 米）', good: false };
  }

  // 生成高德地图链接（坐标已是 GCJ-02）
  function amapMarker(lng, lat, name) {
    return 'https://uri.amap.com/marker?position=' + lng + ',' + lat +
      '&name=' + encodeURIComponent(name || '我的位置') +
      '&src=yinlingzhiban&coordinate=gaode&callnative=0';
  }

  root.YLGeo = {
    wgs84ToGcj02: wgs84ToGcj02,
    gcj02ToWgs84: gcj02ToWgs84,
    distance: distance,
    getBestPosition: getBestPosition,
    accuracyLevel: accuracyLevel,
    amapMarker: amapMarker
  };
})(typeof window !== 'undefined' ? window : this);
