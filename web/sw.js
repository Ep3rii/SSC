// Service worker do SSC (PWA).
// Estratégia "rede primeiro": o servidor está na rede local, então sempre se busca a versão atual;
// o cache só é usado quando o servidor não responde (queda de rede, servidor reiniciando).
// A API, o tempo real e o certificado NUNCA passam pelo cache.
const CACHE = 'ssc-app-v3';
const ESSENCIAIS = [
  '/offline.html',
  '/shared/base.css',
  '/shared/escapar-html.js',
  '/shared/erro-api.js',
  '/shared/cliente-da-api.js',
  '/shared/avisos-na-tela.js',
  '/shared/formatos-de-data.js',
  '/shared/selo-de-status.js',
  '/shared/relogio-na-tela.js',
  '/shared/erros-no-console.js',
  '/shared/pwa.js',
  '/shared/fontes/poppins-400.woff2',
  '/shared/fontes/poppins-500.woff2',
  '/shared/fontes/poppins-700.woff2',
  '/shared/marca/ssc-simbolo-cor.svg',
  '/shared/marca/ssc-logo-horizontal-cor.svg',
  '/shared/pwa/icone-192.png',
  '/favicon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('ssc-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

const nuncaCachear = (url) => url.origin !== self.location.origin
  || url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io') || url.pathname.startsWith('/certificado/');

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (nuncaCachear(url)) return;
  e.respondWith((async () => {
    try {
      const resp = await fetch(req);
      if (resp.ok && resp.type === 'basic') {
        const copia = resp.clone();
        caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
      }
      return resp;
    } catch {
      const guardada = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (guardada) return guardada;
      if (req.mode === 'navigate') return caches.match('/offline.html');
      return Response.error();
    }
  })());
});
