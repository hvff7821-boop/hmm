/* ============================================================
   银龄智伴 · 家庭看护中继（relay.js）
   极简 MQTT 3.1.1 over WebSocket 客户端，无第三方依赖
   用途：老人端把"用药/求助/血压/活动"事件发到公共中继，
        子女端订阅同一主题，实时看到。
   注意：只走本软件内部数据，不读取手机其他 App、不定位、不录音。
   ============================================================ */
(function (global) {
  'use strict';

  var BROKERS = [
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker.emqx.io:8084/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];

  function encLen(n) {
    var out = [];
    do {
      var d = n % 128; n = Math.floor(n / 128);
      if (n > 0) d = d | 0x80;
      out.push(d);
    } while (n > 0);
    return out;
  }
  function encStr(s) {
    var b = new TextEncoder().encode(s);
    return [b.length >> 8, b.length & 255].concat(Array.prototype.slice.call(b));
  }
  function pkt(type, flags, body) {
    var head = [(type << 4) | (flags || 0)];
    var len = encLen(body.length);
    return new Uint8Array(head.concat(len, body));
  }

  function Mqtt(opt) {
    this.url = opt.url;
    this.clientId = opt.clientId;
    this.onMessage = opt.onMessage || function () {};
    this.onStatus = opt.onStatus || function () {};
    this.ws = null;
    this.buf = new Uint8Array(0);
    this.connected = false;
    this.subs = [];
    this.pingTimer = null;
    this.closedByUser = false;
    this.retry = 0;
    var self = this;
    this._ping = function () {
      if (!self.connected) return;
      try { self.ws.send(pkt(12, 0, [])); } catch (e) {}
    };
  }

  Mqtt.prototype.connect = function () {
    var self = this;
    this.onStatus('connecting');
    var ws;
    try {
      ws = new WebSocket(this.url, 'mqtt');
    } catch (e) { this.onStatus('fail'); return; }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = function () {
      // CONNECT：cleanSession=1, keepalive=60
      var vh = [].concat(encStr('MQTT'), [4, 0x02, 0, 60]);
      var payload = encStr(self.clientId);
      ws.send(pkt(1, 0, vh.concat(payload)));
    };
    ws.onmessage = function (ev) {
      var data = new Uint8Array(ev.data);
      self.buf = concat(self.buf, data);
      self._drain();
    };
    ws.onerror = function () { self.onStatus('fail'); };
    ws.onclose = function () {
      self.connected = false;
      clearInterval(self.pingTimer);
      if (self.closedByUser) { self.onStatus('closed'); return; }
      self.onStatus('offline');
      var wait = Math.min(2000 * Math.pow(1.6, self.retry++), 30000);
      setTimeout(function () { self.connect(); }, wait);
    };
  };

  function concat(a, b) {
    var out = new Uint8Array(a.length + b.length);
    out.set(a, 0); out.set(b, a.length);
    return out;
  }

  Mqtt.prototype._drain = function () {
    while (this.buf.length > 1) {
      var mul = 1, len = 0, i = 1, b;
      do {
        if (i >= this.buf.length) return;
        b = this.buf[i++];
        len += (b & 127) * mul;
        mul *= 128;
      } while (b & 128);
      var total = i + len;
      if (this.buf.length < total) return;
      var type = this.buf[0] >> 4;
      var body = this.buf.subarray(i, total);
      this.buf = this.buf.subarray(total);
      this._handle(type, body);
    }
  };

  Mqtt.prototype._handle = function (type, body) {
    var self = this;
    if (type === 2) { // CONNACK
      if (body[1] === 0) {
        this.connected = true;
        this.retry = 0;
        this.onStatus('online');
        this.subs.forEach(function (t) { self._sub(t); });
        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(this._ping, 45000);
      } else {
        this.onStatus('fail');
      }
    } else if (type === 3) { // PUBLISH
      var qos = (body[0] & 6) >> 1;
      var p = 0;
      var tlen = (body[p] << 8) | body[p + 1]; p += 2;
      var topic = new TextDecoder().decode(body.subarray(p, p + tlen)); p += tlen;
      if (qos > 0) {
        var pid = (body[p] << 8) | body[p + 1]; p += 2;
        this.ws.send(new Uint8Array([0x40, 0x02, pid >> 8, pid & 255]));
      }
      var payload = new TextDecoder().decode(body.subarray(p));
      this.onMessage(topic, payload);
    } else if (type === 13) { // PINGRESP
      // ok
    }
  };

  Mqtt.prototype._sub = function (topic) {
    if (!this.connected) return;
    var body = [0, 1].concat(encStr(topic), [0]);
    this.ws.send(pkt(8, 2, body));
  };

  Mqtt.prototype.subscribe = function (topic) {
    if (this.subs.indexOf(topic) < 0) this.subs.push(topic);
    this._sub(topic);
  };

  Mqtt.prototype.publish = function (topic, text, retain) {
    if (!this.connected) return false;
    var body = encStr(topic).concat(Array.prototype.slice.call(new TextEncoder().encode(text)));
    this.ws.send(pkt(3, retain ? 1 : 0, body));
    return true;
  };

  Mqtt.prototype.close = function () {
    this.closedByUser = true;
    clearInterval(this.pingTimer);
    if (this.ws) {
      try { this.ws.send(new Uint8Array([0xE0, 0x00])); } catch (e) {}
      try { this.ws.close(); } catch (e) {}
    }
  };

  /* ---------- 家庭看护封装 ---------- */
  var CODE_KEY = 'familyCode';

  function makeCode() {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var s = '';
    for (var i = 0; i < 8; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  }
  function normCode(s) {
    return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }
  function prettyCode(s) {
    s = normCode(s);
    return s.slice(0, 4) + '-' + s.slice(4);
  }

  function Relay(opt) {
    this.code = normCode(opt.code);
    this.role = opt.role; // 'elder' | 'family'
    this.onEvent = opt.onEvent || function () {};
    this.onStatus = opt.onStatus || function () {};
    this.connected = false;
    this.mqtt = null;
    this.brokerIdx = 0;
    this.tries = 0;
    this.fixedIdx = null;
    this.today = new Date().toDateString();
    this.recent = {};
    this.pending = [];
    this._start();
  }

  Relay.prototype._start = function () {
    var self = this;
    var base = 'ylzb/v1/' + this.code;
    var url = BROKERS[(this.fixedIdx != null ? this.fixedIdx : this.brokerIdx) % BROKERS.length];
    var mq = new Mqtt({
      url: url,
      clientId: 'ylzb_' + this.role + '_' + Math.random().toString(36).slice(2, 10),
      onMessage: function (topic, payload) {
        try {
          var ev = JSON.parse(payload);
          if (ev && ev.t) self.onEvent(ev);
        } catch (e) {}
      },
      onStatus: function (s) {
        self.connected = (s === 'online');
        if (s === 'online') {
          self.fixedIdx = self.brokerIdx % BROKERS.length;
          self.mqtt.subscribe(base + (self.role === 'elder' ? '/req' : '/ev'));
          // 上线后补发积压事件
          var q = self.pending.splice(0);
          q.forEach(function (e) { self.mqtt.publish(base + '/ev', JSON.stringify(e)); });
          if (self.role === 'family') {
            self.mqtt.publish(base + '/req', JSON.stringify({ t: 'req', ts: Date.now() }));
          }
        }
        if (s === 'fail' || s === 'offline') {
          // 换下一个中继再试
          self.brokerIdx = (self.brokerIdx + 1) % BROKERS.length;
          if (self.tries++ < BROKERS.length * 2) {
            setTimeout(function () { self._restart(); }, 1200);
          }
        }
        self.onStatus(s);
      }
    });
    this.mqtt = mq;
    mq.connect();
  };

  Relay.prototype._restart = function () {
    try { if (this.mqtt) this.mqtt.close(); } catch (e) {}
    this._start();
  };

  Relay.prototype.send = function (ev) {
    ev.ts = ev.ts || Date.now();
    ev.code = this.code;
    var base = 'ylzb/v1/' + this.code;
    var ok = this.mqtt && this.mqtt.publish(base + '/ev', JSON.stringify(ev), ev.t === 'snap');
    if (!ok) { this.pending.push(ev); if (this.pending.length > 50) this.pending.shift(); }
    return ok;
  };

  Relay.prototype.askSnapshot = function () {
    if (this.mqtt) {
      this.mqtt.publish('ylzb/v1/' + this.code + '/req', JSON.stringify({ t: 'req', ts: Date.now() }));
    }
  };

  Relay.prototype.close = function () { if (this.mqtt) this.mqtt.close(); };

  global.YLRelay = {
    Relay: Relay,
    makeCode: makeCode,
    normCode: normCode,
    prettyCode: prettyCode,
    CODE_KEY: CODE_KEY,
    BROKERS: BROKERS
  };
})(window);
