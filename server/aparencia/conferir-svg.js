// Logo em SVG: um SVG é um documento e pode carregar script. Dentro de <img> o navegador nunca o executa,
// mas aberto direto pelo endereço ele rodaria como página do SSC (e leria a sessão de quem abriu).
// Duas barreiras: este filtro recusa no envio o que pode executar ou buscar algo fora do arquivo, e a
// rota serve o logo com CSP "sandbox" (server/aparencia/rotas-de-aparencia.js).

/** Elementos que executam código, embutem outros documentos ou trocam atributos por animação. */
const ELEMENTOS_PROIBIDOS = /<\s*(?:[\w-]+:)?(?:script|foreignObject|iframe|embed|object|audio|video|set|animate\w*|handler|listener)\b/i;
const EVENTOS = /\son[a-z]+\s*=/i;
/**
 * Entidades podem esconder conteúdo e travar o leitor de XML ("billion laughs"). O DOCTYPE simples,
 * sem declarações internas, é comum em SVG exportado pelo Illustrator e é inofensivo.
 */
const DECLARACOES = /<!ENTITY|<!DOCTYPE[^>]*\[/i;
const PROTOCOLOS_PERIGOSOS = /(?:java|vb)script\s*:|data\s*:\s*text\/html/i;
const LINKS = /(?:xlink:)?href\s*=\s*(["'])(.*?)\1/gis;
const LINK_PERMITIDO = /^(?:#[\w.:-]+|data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+)$/;
const ENDERECOS_EM_CSS = /url\(\s*(["']?)(.*?)\1\s*\)/gis;
const INICIO_DO_SVG = /^\uFEFF?\s*(?:<\?xml[^>]*\?>\s*)?(?:(?:<!--[\s\S]*?-->|<!DOCTYPE svg[^>[]*>)\s*)*<svg[\s>]/i;

/** @param {string} texto @returns {boolean} */
const pareceSvg = (texto) => /^\uFEFF?\s*(?:<\?xml|<!--|<svg)/i.test(texto);

/** @param {string} texto @returns {string | null} o primeiro problema encontrado, ou null se o SVG serve */
function problemaNoSvg(texto) {
  if (!INICIO_DO_SVG.test(texto) || !/<\/svg\s*>\s*$|\/>\s*$/i.test(texto.trim())) return 'O arquivo não é um SVG: ele deve começar com <svg> e terminar com </svg>.';
  if (DECLARACOES.test(texto)) return 'SVG com entidades (<!ENTITY>) não é aceito: exporte o logo sem elas.';
  if (ELEMENTOS_PROIBIDOS.test(texto)) return 'SVG com script, animação ou conteúdo embutido não é aceito: exporte o logo como desenho simples.';
  if (EVENTOS.test(texto) || PROTOCOLOS_PERIGOSOS.test(texto)) return 'SVG com eventos ou links de script não é aceito.';
  if (/@import/i.test(texto)) return 'SVG que carrega estilos de fora (@import) não é aceito.';
  const links = [...texto.matchAll(LINKS)].map(([, , destino]) => destino.trim());
  const enderecos = [...texto.matchAll(ENDERECOS_EM_CSS)].map(([, , destino]) => destino.trim());
  const externo = [...links, ...enderecos].find((destino) => !LINK_PERMITIDO.test(destino));
  if (externo !== undefined) return `SVG com link para fora do arquivo não é aceito (recebido "${externo.slice(0, 60)}"): embuta as imagens no próprio SVG.`;
  return null;
}

module.exports = { pareceSvg, problemaNoSvg };
