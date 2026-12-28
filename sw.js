/* 银龄智伴 PWA Service Worker
   职责：离线缓存 + 系统级定时提醒（页面关闭也能到点弹通知）
   v3.2：HTML 网络优先；位置分享改为分享链接（微信才会出现在分享面板）
       静态资源仍「缓存优先」，保证离线可用。
   v5.6：恢复完整老人端；预缓存加入 weather/care/ocr/get.html。
*/
const CACHE = 'ylzb-v49';
const SHELL = [
  './', './index.html', './family.html', './get.html',
  './js/geo.js', './js/relay.js', './js/care.js', './js/ocr.js',
  './weather.js', './install.html',
  './assets/qr-app.png', './assets/qr-family.png',
  './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './icons/splash-750x1334.png', './icons/splash-828x1792.png',
  './icons/splash-1125x2436.png', './icons/splash-1170x2532.png',
  './icons/splash-1179x2556.png', './icons/splash-1284x2778.png',
  './icons/splash-1290x2796.png'
];
const TAG_PREFIX = 'ylzb-remind-';

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isHTML(req, url) {
  return req.mode === 'navigate' ||
    /\.html$/.test(url.pathname) ||
    url.pathname.endsWith('/');
}

// 页面：网络优先（最多等 3 秒），拿不到再用缓存
function networkFirst(req) {
  return new Promise(resolve => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      caches.match(req).then(hit => resolve(hit || caches.match('./index.html')))
        .catch(() => resolve(undefined));
    }, 3000);

    fetch(req).then(res => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      resolve(res);
    }).catch(() => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      caches.match(req).then(hit => resolve(hit || caches.match('./index.html')))
        .catch(() => resolve(undefined));
    });
  });
}

// 静态资源：缓存优先，失败再走网络
function cacheFirst(req) {
  return caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
    }
    return res;
  }).catch(() => hit));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(isHTML(req, url) ? networkFirst(req) : cacheFirst(req));
});

// 点击通知：聚焦或打开应用
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) if ('focus' in c) return c.focus().then(() => c.navigate ? c.navigate(target) : null);
      return self.clients.openWindow(target);
    })
  );
});

// 清除本应用已排队的提醒（含尚未触发的 TimestampTrigger 通知）
async function clearQueued() {
  try {
    const all = await self.registration.getNotifications();
    for (const n of all) {
      if (n.tag && n.tag.indexOf(TAG_PREFIX) === 0) n.close();
    }
  } catch (e) {}
}

/* 根据提醒清单排未来 7 天的系统通知
   payload: { reminders: [{id,name,dose,time:'08:00'}], days: 7 }
*/
async function scheduleReminders(reminders, days) {
  await clearQueued();
  const supportsTrigger = typeof TimestampTrigger !== 'undefined';
  // 不支持系统级定时触发的浏览器：绝不能在这里直接弹（会瞬间刷屏）。
  // 交给页面内的 setInterval 在应用打开时提醒。
  if (!supportsTrigger) return { scheduled: 0, systemTrigger: false };
  let count = 0;
  const now = new Date();
  for (let d = 0; d < (days || 7); d++) {
    for (const r of (reminders || [])) {
      if (!/^\d{2}:\d{2}$/.test(r.time || '')) continue;
      const [hh, mm] = r.time.split(':').map(Number);
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, hh, mm, 0);
      if (at.getTime() <= Date.now() + 1000) continue;
      const options = {
        body: r.name + ' · ' + r.dose + '（到点提醒，不用打卡）',
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag: TAG_PREFIX + r.id + '-' + at.getTime(),
        requireInteraction: true,
        data: { url: './?go=health' }
      };
      try {
        options.showTrigger = new TimestampTrigger(at.getTime());
        await self.registration.showNotification('⏰ 银龄智伴提醒', options);
        count++;
      } catch (e) {}
    }
  }
  return { scheduled: count, systemTrigger: supportsTrigger };
}

self.addEventListener('message', e => {
  const data = e.data || {};
  if (data.type === 'SCHEDULE_REMINDERS') {
    e.waitUntil(
      scheduleReminders(data.reminders, data.days).then(result => {
        if (data.channel) data.channel.postMessage(result);
        return result;
      })
    );
  } else if (data.type === 'CLEAR_REMINDERS') {
    e.waitUntil(clearQueued());
  }
});

// 后台周期同步（Android Chrome 支持）：每天刷新一次排程
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'reminder-sync') return;
  e.waitUntil(
    self.clients.matchAll({ includeUncontrolled: true }).then(clients => {
      if (!clients.length) return Promise.resolve();
      return new Promise(resolve => {
        const ch = new MessageChannel();
        ch.port1.onmessage = () => resolve();
        clients[0].postMessage({ type: 'RESYNC_REQUEST' }, [ch.port2]);
        setTimeout(resolve, 8000);
      });
    })
  );
});
