/** @import { RequestHandler } from 'express' */

// 'unsafe-inline' só em estilos, para atributos style (larguras de barras); nenhum script embutido é permitido.
// media-src blob: o painel abre o vídeo escolhido, ainda no computador, para ler a duração antes de enviar.
const POLITICA_DE_CONTEUDO = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self'",
  "media-src 'self' blob:", "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

const CABECALHOS_FIXOS = {
  'Content-Security-Policy': POLITICA_DE_CONTEUDO,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/**
 * HSTS só quando o servidor é exclusivamente HTTPS: com o HTTP também no ar, quebraria TVs e totens sem o certificado.
 * @param {{ somenteHttps: boolean }} opcoes
 * @returns {RequestHandler}
 */
function aplicarCabecalhosDeSeguranca({ somenteHttps }) {
  return (requisicao, resposta, proximo) => {
    resposta.set(CABECALHOS_FIXOS);
    if (somenteHttps) resposta.set('Strict-Transport-Security', 'max-age=15552000');
    if (requisicao.path.startsWith('/api/')) resposta.set('Cache-Control', 'no-store');
    // o service worker precisa sempre da versão atual
    if (requisicao.path === '/sw.js') resposta.set('Cache-Control', 'no-cache');
    proximo();
  };
}

module.exports = { aplicarCabecalhosDeSeguranca };
