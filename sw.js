// Guarda la app en el teléfono para que abra aunque no haya señal.
// Abre lo guardado y, si hay internet, baja la versión nueva para la próxima vez.
// No toca los envíos a la hoja de Google (van a otra dirección).
const CACHE = 'muestreo-corte';
const ARCHIVOS = ['./', 'index.html', 'logica.js', 'datos.js', 'preguntas.js', 'ayudantes.js', 'ayudantes.css', 'capas/panda-boca.webp', 'capas/panda-cabeza.webp', 'capas/panda-cuerpo.webp', 'capas/panda-mano.webp', 'capas/panda-parpados.webp', 'capas/zorro-boca.webp', 'capas/zorro-cabeza.webp', 'capas/zorro-cola.webp', 'capas/zorro-cuerpo.webp', 'capas/zorro-mano.webp', 'capas/zorro-parpados.webp', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

// En github.io varias apps comparten dirección: no se borra lo guardado por las otras.
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const red = fetch(req).then(async r => {
    if (r.ok) {
      const copia = r.clone();
      await (await caches.open(CACHE)).put(req, copia);
    }
    return r;
  });
  e.waitUntil(red.catch(() => {}));
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })
    .then(g => g || red.catch(() => (req.mode === 'navigate' ? c.match('index.html') : Response.error())))));
});
