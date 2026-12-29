import { centerRequest, resetNativeDeviceSync } from './notificationClient';

/** Leagă telefonul sau browserul de cont. Se cheamă direct din apăsarea butonului: permisiunea se cere înaintea oricărei așteptări. */
export async function conecteazaDispozitivul(center: { pushConfigured: boolean; publicKey: string }) {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const instalata = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
  if (!window.isSecureContext) throw Error('Deschide aplicația la adresa care începe cu https. O găsești în Administrare → Găzduire și stocare.');
  if (ios && !instalata) throw Error('Pe iPhone și iPad: în Safari apasă Partajare → Adaugă pe ecranul principal, deschide aplicația din pictograma nouă, apoi activează notificările.');
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) throw Error('Browserul acesta nu primește notificări. Încearcă Chrome, Edge, Firefox sau Safari, actualizate.');
  if (!center.pushConfigured) throw Error('Serverul nu este pregătit pentru telefoane. Repornește Craftelis de pe server și încearcă din nou.');
  if (await Notification.requestPermission() !== 'granted') throw Error('Notificările sunt blocate pentru această adresă. Le permiți din setările browserului sau ale telefonului.');
  const registration = await navigator.serviceWorker.register('/notifications-sw.js', { scope: '/' }); await navigator.serviceWorker.ready;
  const cheie = Uint8Array.from(atob(center.publicKey.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(center.publicKey.length / 4) * 4, '=')), c => c.charCodeAt(0));
  let abonament = await registration.pushManager.getSubscription(); const veche = abonament?.options.applicationServerKey;
  if (abonament && veche && btoa(String.fromCharCode(...new Uint8Array(veche))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== center.publicKey) { await abonament.unsubscribe(); abonament = null; }
  abonament ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cheie.buffer });
  const r = await centerRequest('device', { subscription: abonament.toJSON(), label: navigator.userAgent.slice(0, 100) }); localStorage.setItem('notification-device', r.id); resetNativeDeviceSync();
}
/** „Chrome pe Android” în locul textului tehnic trimis de browser. */
export function numeDispozitiv(v = '') {
  const b = /Edg\//.test(v) ? 'Edge' : /Firefox/.test(v) ? 'Firefox' : /SamsungBrowser/.test(v) ? 'Samsung Internet' : /Chrome|CriOS/.test(v) ? 'Chrome' : /Safari/.test(v) ? 'Safari' : '', s = /iPhone/.test(v) ? 'iPhone' : /iPad/.test(v) ? 'iPad' : /Android/.test(v) ? 'Android' : /Windows/.test(v) ? 'Windows' : /Mac OS/.test(v) ? 'Mac' : /Linux/.test(v) ? 'Linux' : '';
  return b && s ? `${b} pe ${s}` : b || s || v || 'Dispozitiv';
}
/** Propunem conectarea numai unde poate reuși; „Nu acum” o ascunde o lună. */
export function dispozitivLegat() {
  if (!window.isSecureContext || !('Notification' in window) || !('PushManager' in window) || Notification.permission === 'denied') return true;
  return !!localStorage.getItem('notification-device') && Notification.permission === 'granted' || Date.now() < Number(localStorage.getItem('notification-device-amanat') || 0);
}
export const amanaDispozitivul = () => localStorage.setItem('notification-device-amanat', String(Date.now() + 30 * 864e5));
