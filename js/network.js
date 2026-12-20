/**
 * network.js
 * Real network state from the browser (online/offline + Network Information
 * API), gated by the HorizonOS Wi-Fi switch. When Wi-Fi is off, every online
 * feature in the OS treats the device as offline.
 */
export class NetworkService {
  constructor({ isWifiEnabled = () => true, onChange = null } = {}) {
    this._isWifiEnabled = isWifiEnabled;
    this._onChange = onChange;
    this._listeners = new Set();
    this._lastSig = '';
    this._onOnline = () => this._changed('online');
    this._onOffline = () => this._changed('offline');
    this._onConn = () => this._changed('connection');
    try { window.addEventListener('online', this._onOnline); } catch (_) { /* ignore */ }
    try { window.addEventListener('offline', this._onOffline); } catch (_) { /* ignore */ }
    try {
      const c = this._connection();
      if (c && typeof c.addEventListener === 'function') c.addEventListener('change', this._onConn);
    } catch (_) { /* optional API */ }
  }

  _connection() {
    return navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
  }

  isWifiOn() { try { return !!this._isWifiEnabled(); } catch (_) { return false; } }
  isOnline() { return navigator.onLine !== false; }
  isConnected() { return this.isWifiOn() && this.isOnline(); }
  canUse() { return this.isConnected(); }

  getInfo() {
    const on = this.isWifiOn();
    const online = this.isOnline();
    const c = this._connection();
    const connected = on && online;
    const type = String(c?.type || '').toLowerCase();
    const effectiveType = String(c?.effectiveType || '').toLowerCase();
    const downlink = Number(c?.downlink);
    const rtt = Number(c?.rtt);
    let label = 'Off';
    let detail = 'Wi-Fi is off';
    if (on && !online) { label = 'Not connected'; detail = 'This device is offline'; }
    else if (on) {
      label = type === 'cellular' ? 'Mobile data' : type === 'ethernet' ? 'Ethernet' : 'Wi-Fi';
      const bits = [];
      if (effectiveType) bits.push(effectiveType.toUpperCase());
      else bits.push('Online');
      if (Number.isFinite(downlink) && downlink > 0) bits.push(`${downlink.toFixed(1)} Mbps`);
      if (Number.isFinite(rtt) && rtt > 0) bits.push(`${Math.round(rtt)} ms`);
      detail = bits.join(' · ');
    }
    return {
      enabled: on, online, connected, label, detail, type: type || (online ? 'wifi' : 'none'),
      effectiveType, downlink: Number.isFinite(downlink) ? downlink : 0, rtt: Number.isFinite(rtt) ? rtt : 0,
    };
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _changed(source = 'api') {
    const info = this.getInfo();
    const sig = `${info.enabled}|${info.online}|${info.type}|${info.effectiveType}|${info.downlink}|${info.rtt}`;
    this._listeners.forEach((fn) => { try { fn(info, source); } catch (_) { /* ignore */ } });
    if (source === 'api') return;
    if (sig !== this._lastSig) {
      this._lastSig = sig;
      if (typeof this._onChange === 'function') { try { this._onChange(info, source); } catch (_) { /* ignore */ } }
    }
  }

  /** Call after the HorizonOS Wi-Fi switch changes. */
  notify() {
    const info = this.getInfo();
    const sig = `${info.enabled}|${info.online}|${info.type}|${info.effectiveType}`;
    this._lastSig = sig;
    this._listeners.forEach((fn) => { try { fn(info, 'wifi'); } catch (_) { /* ignore */ } });
    if (typeof this._onChange === 'function') { try { this._onChange(info, 'wifi'); } catch (_) { /* ignore */ } }
    return info;
  }
}

export default NetworkService;
