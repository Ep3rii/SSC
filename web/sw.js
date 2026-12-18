// Service worker do SSC (PWA). Fica na raiz do site para controlar todas as telas.
// Estratégia "rede primeiro": o servidor está na rede local, então sempre se busca a versão atual;
// o cache só é usado quando o servidor não responde (queda de rede, servidor reiniciando).
// A API, o tempo real e o certificado NUNCA passam pelo cache: nada de dados de pacientes guardados.
/// <reference lib="webworker" />

const servico = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

/** Mudar o nome descarta o cache das versões anteriores. */
const NOME_DO_CACHE = 'ssc-app-v12';
/** Guardados já na instalação: a página "sem conexão" precisa de todos eles para funcionar offline. */
const ARQUIVOS_ESSENCIAIS = [
  '/offline.html',
  '/shared/offline.js',
  '/shared/base.css',
  '/aparencia.css',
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
const NUNCA_GUARDAR = ['/api/', '/socket.io', '/certificado/'];

/** @param {URL} endereco @returns {boolean} */
const deveIrSempreARede = (endereco) => endereco.origin !== servico.location.origin || NUNCA_GUARDAR.some((inicio) => endereco.pathname.startsWith(inicio));

/** @param {Request} pedido @param {Response} resposta @returns {void} */
function guardarCopia(pedido, resposta) {
  if (!resposta.ok || resposta.type !== 'basic') return;
  const copia = resposta.clone();
  caches.open(NOME_DO_CACHE).then((cache) => cache.put(pedido, copia)).catch(() => {});
}

/** Sem servidor: a versão guardada; para uma tela nunca aberta, a página "sem conexão". @param {Request} pedido @returns {Promise<Response>} */
async function respostaSemRede(pedido) {
  const navegacao = pedido.mode === 'navigate';
  const guardada = await caches.match(pedido, { ignoreSearch: navegacao });
  if (guardada) return guardada;
  if (navegacao) return (await caches.match('/offline.html')) ?? Response.error();
  return Response.error();
}

/** @param {Request} pedido @returns {Promise<Response>} */
async function redePrimeiro(pedido) {
  try {
    const resposta = await fetch(pedido);
    guardarCopia(pedido, resposta);
    return resposta;
  } catch {
    return respostaSemRede(pedido);
  }
}

servico.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(NOME_DO_CACHE).then((cache) => cache.addAll(ARQUIVOS_ESSENCIAIS)).then(() => servico.skipWaiting()));
});

servico.addEventListener('activate', (evento) => {
  const anteriores = (/** @type {string[]} */ nomes) => nomes.filter((nome) => nome.startsWith('ssc-') && nome !== NOME_DO_CACHE);
  evento.waitUntil(caches.keys()
    .then((nomes) => Promise.all(anteriores(nomes).map((nome) => caches.delete(nome))))
    .then(() => servico.clients.claim()));
});

servico.addEventListener('fetch', (evento) => {
  const { request: pedido } = evento;
  if (pedido.method !== 'GET' || deveIrSempreARede(new URL(pedido.url))) return;
  evento.respondWith(redePrimeiro(pedido));
});
