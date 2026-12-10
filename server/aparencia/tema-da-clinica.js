/** @import { Configuracoes, TemaDaClinica } from '../tipos' */
const { BRANCO, PRETO, ajustarAteContraste, misturar } = require('./cores-acessiveis');
const { PALETAS_PRONTAS, PALETA_PADRAO, PALETA_PERSONALIZADA } = require('./paletas-prontas');
const { gerarTonsEscuros } = require('./tema-escuro');

/** @typedef {{ principal: string, destaque: string, terciaria: string }} TresCores */
/** @typedef {Pick<Configuracoes, 'paleta' | 'cor_principal' | 'cor_destaque' | 'cor_terciaria'>} EscolhaDaPaleta */

// Contrastes mínimos da WCAG 2.1 AA: texto comum 4,5:1; botões, contornos e texto grande 3:1.
const CONTRASTE_DE_TEXTO = 4.5;
const CONTRASTE_DE_BOTAO = 3;
// A terciária também é texto sobre o próprio tom claro (selo "Chamada"): sobre o branco ela precisa
// de folga, pois o tom claro (88% de branco) tira até ~15% do contraste.
const CONTRASTE_DA_TERCIARIA = 5.3;
/** O fundo claro é a primária com 93% de branco: nunca fica mais escuro que este cinza (o da primária preta). */
const FUNDO_CLARO_MAIS_ESCURO = '#EDEDED';
/** Cinza neutro que, misturado à primária, dá os textos de apoio. */
const CINZA_NEUTRO = '#6B6B6B';

/** @param {EscolhaDaPaleta} configuracoes @returns {TresCores} */
function coresEscolhidas({ paleta, cor_principal: principal, cor_destaque: destaque, cor_terciaria: terciaria }) {
  const padrao = PALETAS_PRONTAS[PALETA_PADRAO];
  if (paleta !== PALETA_PERSONALIZADA) return PALETAS_PRONTAS[paleta] ?? padrao;
  return { principal: principal || padrao.principal, destaque: destaque || padrao.destaque, terciaria: terciaria || padrao.terciaria };
}

/**
 * Escurece a cor até o contraste pedido e explica o ajuste, se houve.
 * @param {string} cor @param {string} fundo @param {number} minimo @param {string} motivo @param {string[]} ajustes
 * @returns {string}
 */
function escurecerSePreciso(cor, fundo, minimo, motivo, ajustes) {
  const legivel = ajustarAteContraste(cor, fundo, minimo, 'escurecer');
  if (legivel !== cor.toUpperCase()) ajustes.push(`${motivo}: escurecida de ${cor} para ${legivel}.`);
  return legivel;
}

/**
 * Garante a leitura: a primária é texto sobre o fundo claro; secundária e terciária são fundos de botão com texto branco.
 * @param {TresCores} cores
 * @returns {TresCores & { ajustes: string[] }}
 */
function coresLegiveis({ principal, destaque, terciaria }) {
  /** @type {string[]} */
  const ajustes = [];
  return {
    principal: escurecerSePreciso(principal, FUNDO_CLARO_MAIS_ESCURO, CONTRASTE_DE_TEXTO, 'Cor primária (textos ficariam difíceis de ler)', ajustes),
    destaque: escurecerSePreciso(destaque, BRANCO, CONTRASTE_DE_BOTAO, 'Cor secundária (o texto branco dos botões ficaria difícil de ler)', ajustes),
    terciaria: escurecerSePreciso(terciaria, BRANCO, CONTRASTE_DA_TERCIARIA, 'Cor terciária (chamadas e links ficariam difíceis de ler)', ajustes),
    ajustes,
  };
}

/**
 * Fundo, bordas e textos de apoio puxam para a primária: nada de cinza-azulado do SSC numa paleta vinho.
 * @param {string} principal
 * @returns {Record<string, string>}
 */
function neutrosDaPrimaria(principal) {
  const nevoa = misturar(principal, BRANCO, 0.93);
  const noite = misturar(principal, PRETO, 0.35);
  return {
    '--marinho': principal,
    '--noite': noite,
    '--nevoa': nevoa,
    '--borda': misturar(principal, BRANCO, 0.86),
    '--borda-campo': ajustarAteContraste(misturar(principal, BRANCO, 0.55), BRANCO, CONTRASTE_DE_BOTAO, 'escurecer'),
    '--cinza': ajustarAteContraste(misturar(principal, CINZA_NEUTRO, 0.7), nevoa, CONTRASTE_DE_TEXTO, 'escurecer'),
    // textos claros sobre o fundo escuro da TV e do totem
    '--texto-no-escuro': ajustarAteContraste(misturar(principal, BRANCO, 0.8), noite, CONTRASTE_DE_TEXTO, 'clarear'),
  };
}

/** @param {string} destaque @param {string} noite @returns {Record<string, string>} */
function tonsDaSecundaria(destaque, noite) {
  const destaqueClaro = misturar(destaque, BRANCO, 0.88);
  return {
    '--verde': destaque,
    '--verde-escuro': misturar(destaque, PRETO, 0.15),
    '--verde-claro': destaqueClaro,
    '--verde-texto': ajustarAteContraste(destaque, BRANCO, CONTRASTE_DE_TEXTO, 'escurecer'),
    '--verde-texto-claro': ajustarAteContraste(destaque, destaqueClaro, CONTRASTE_DE_TEXTO, 'escurecer'),
    // realce sobre fundo escuro (TV e menu): o destaque clareado até ser legível na cor "noite"
    '--aqua': ajustarAteContraste(misturar(destaque, BRANCO, 0.35), noite, CONTRASTE_DE_TEXTO, 'clarear'),
  };
}

/** @param {string} terciaria @returns {Record<string, string>} */
const tonsDaTerciaria = (terciaria) => ({
  '--azul': terciaria,
  '--azul-escuro': misturar(terciaria, PRETO, 0.15),
  '--azul-claro': misturar(terciaria, BRANCO, 0.88),
});

/**
 * Cores das telas a partir da paleta escolhida. A paleta padrão não muda nada: valem os tons
 * escolhidos à mão do guia de marca (web/shared/base.css).
 * @param {EscolhaDaPaleta} configuracoes
 * @returns {TemaDaClinica}
 */
function gerarTemaDaClinica(configuracoes) {
  const { principal, destaque, terciaria, ajustes } = coresLegiveis(coresEscolhidas(configuracoes));
  const escuras = gerarTonsEscuros({ principal, destaque, terciaria });
  if (configuracoes.paleta === PALETA_PADRAO || !configuracoes.paleta) return { variaveis: {}, escuras, ajustes: [] };
  const neutros = neutrosDaPrimaria(principal);
  return { variaveis: { ...neutros, ...tonsDaSecundaria(destaque, neutros['--noite']), ...tonsDaTerciaria(terciaria) }, escuras, ajustes };
}

/** @param {Record<string, string>} variaveis @param {string} recuo @returns {string} */
const declaracoes = (variaveis, recuo) => Object.entries(variaveis).map(([nome, valor]) => `${recuo}${nome}: ${valor};`).join('\n');

/**
 * Folha carregada depois do base.css. O escuro vale quando a tela pede (data-tema="escuro") ou, sem escolha
 * (data-tema ausente: painel em "Automático"), quando o sistema está escuro. Só na tela: a impressão é sempre clara.
 * @param {TemaDaClinica} tema
 * @returns {string}
 */
function cssDoTema({ variaveis, escuras }) {
  const escuro = `${declaracoes(escuras, '    ')}\n    color-scheme: dark;`;
  return `/* Aparência da clínica (Configurações › Aparência) */\n:root {\n${declaracoes(variaveis, '  ')}\n}\n`
    + `@media screen {\n  html[data-tema="escuro"] {\n${escuro}\n  }\n}\n`
    + `@media screen and (prefers-color-scheme: dark) {\n  html:not([data-tema]) {\n${escuro}\n  }\n}\n`;
}

module.exports = { gerarTemaDaClinica, cssDoTema, coresEscolhidas };
