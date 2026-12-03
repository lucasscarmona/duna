/*
 * Duna: notificações (carregado pelo service worker do app).
 *
 * A mensagem chega cifrada do servidor; o navegador decifra e entrega aqui um
 * JSON { title, body, url, tag }. Tocar na notificação abre o Duna na tela
 * certa (ou traz para frente a janela que já estava aberta).
 */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const scope = self.registration.scope;
  event.waitUntil(
    self.registration.showNotification(data.title || 'Duna', {
      body: data.body || '',
      icon: new URL('icons/icon-192.png', scope).href,
      badge: new URL('icons/badge-96.png', scope).href,
      tag: data.tag || undefined,
      lang: 'pt-BR',
      data: { url: data.url || '' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const scope = self.registration.scope;
  // Só abre telas do próprio Duna: um endereço de fora vira a tela inicial.
  let target = new URL((event.notification.data && event.notification.data.url) || '', scope).href;
  if (!target.startsWith(scope)) target = scope;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => w.url.startsWith(scope));
      if (open) {
        await open.focus();
        if (open.url !== target && 'navigate' in open) {
          try {
            await open.navigate(target);
          } catch {
            // Janela que o service worker não controla: fica só em primeiro plano.
          }
        }
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
