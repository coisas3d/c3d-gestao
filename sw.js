// Recebe as notificações mesmo com o aplicativo fechado. Não guarda páginas: o aplicativo sempre abre a versão atual.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (ev) => ev.waitUntil(self.clients.claim()));
const janelas = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => !new URL(c.url).pathname.includes('/loja/'));
self.addEventListener('push', (ev) => {
  let d = {}; try { d = ev.data.json(); } catch { /* sem conteúdo */ }
  ev.waitUntil((async () => {
    await self.registration.showNotification(d.titulo || 'Coisas 3D', { body: d.texto || 'Abra o aplicativo para ver.', icon: 'img/icone-192.png', tag: d.marca || 'c3d', renotify: true, vibrate: [200, 100, 200], data: { tela: d.tela || 'vender' } });
    for (const c of await janelas()) c.postMessage({ c3d: 'chegou' });
  })());
});
self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  const tela = ev.notification.data?.tela || 'vender';
  ev.waitUntil((async () => {
    const [c] = await janelas();
    if (c) { try { c.postMessage({ c3d: 'abrir', tela }); await c.focus(); return; } catch { /* abre outra */ } }
    await self.clients.openWindow(`./?abrir=${tela}`);
  })());
});
