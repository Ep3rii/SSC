/** @import { Configuracoes, TemaDaClinica } from '../tipos' */
const { BRANCO, PRETO, ajustarAteContraste, misturar } = require('./cores-acessiveis');
const { PALETAS_PRONTAS, PALETA_PADRAO, PALETA_PERSONALIZADA } = require('./paletas-prontas');

// Contrastes mínimos da WCAG 2.1 AA: texto comum 4,5:1; botões e texto grande 3:1.
const CONTRASTE_DE_TEXTO = 4.5;
const CONTRASTE_DE_BOTAO = 3;
/** Fundo claro das telas (--nevoa), onde a cor principal aparece como texto. */
const FUNDO_CLARO = '#EEF3F8';

/** @param {Pick<Configuracoes, 'paleta' | 'cor_principal' | 'cor_destaque'>} configuracoes @returns {{ principal: string, destaque: string }} */
function coresEscolhidas({ paleta, cor_principal: principal, cor_destaque: destaque }) {
  const padrao = PALETAS_PRONTAS[PALETA_PADRAO];
  if (paleta === PALETA_PERSONALIZADA) return { principal: principal || padrao.principal, destaque: destaque || padrao.destaque };
  return PALETAS_PRONTAS[paleta] ?? padrao;
}

/**
 * Garante a leitura: a principal é texto sobre fundo claro; o destaque é fundo de botão com texto branco.
 * @param {{ principal: string, destaque: string }} cores
 * @returns {{ principal: string, destaque: string, ajustes: string[] }}
 */
function coresLegiveis({ principal, destaque }) {
  const ajustes = [];
  const principalLegivel = ajustarAteContraste(principal, FUNDO_CLARO, CONTRASTE_DE_TEXTO, 'escurecer');
  if (principalLegivel !== principal.toUpperCase()) ajustes.push(`Cor principal escurecida de ${principal} para ${principalLegivel}: textos ficariam difíceis de ler.`);
  const destaqueLegivel = ajustarAteContraste(destaque, BRANCO, CONTRASTE_DE_BOTAO, 'escurecer');
  if (destaqueLegivel !== destaque.toUpperCase()) ajustes.push(`Cor de destaque escurecida de ${destaque} para ${destaqueLegivel}: o texto branco dos botões ficaria difícil de ler.`);
  return { principal: principalLegivel, destaque: destaqueLegivel, ajustes };
}

/** @param {string} principal @param {string} destaque @returns {Record<string, string>} */
function variaveisDerivadas(principal, destaque) {
  const noite = misturar(principal, PRETO, 0.35);
  const destaqueClaro = misturar(destaque, BRANCO, 0.88);
  return {
    '--marinho': principal,
    '--noite': noite,
    '--verde': destaque,
    '--verde-escuro': misturar(destaque, PRETO, 0.15),
    '--verde-claro': destaqueClaro,
    '--verde-texto': ajustarAteContraste(destaque, BRANCO, CONTRASTE_DE_TEXTO, 'escurecer'),
    '--verde-texto-claro': ajustarAteContraste(destaque, destaqueClaro, CONTRASTE_DE_TEXTO, 'escurecer'),
    // realce sobre fundo escuro (TV e menu): o destaque clareado até ser legível na cor "noite"
    '--aqua': ajustarAteContraste(misturar(destaque, BRANCO, 0.35), noite, CONTRASTE_DE_TEXTO, 'clarear'),
  };
}

/**
 * Cores das telas a partir da paleta escolhida. A paleta padrão não muda nada: valem os tons
 * escolhidos à mão do guia de marca (web/shared/base.css).
 * @param {Pick<Configuracoes, 'paleta' | 'cor_principal' | 'cor_destaque'>} configuracoes
 * @returns {TemaDaClinica}
 */
function gerarTemaDaClinica(configuracoes) {
  if (configuracoes.paleta === PALETA_PADRAO || !configuracoes.paleta) return { variaveis: {}, ajustes: [] };
  const { principal, destaque, ajustes } = coresLegiveis(coresEscolhidas(configuracoes));
  return { variaveis: variaveisDerivadas(principal, destaque), ajustes };
}

/** @param {TemaDaClinica} tema @returns {string} folha de estilo carregada depois do base.css */
function cssDoTema({ variaveis }) {
  const declaracoes = Object.entries(variaveis).map(([nome, valor]) => `  ${nome}: ${valor};`);
  return `/* Aparência da clínica (Configurações › Aparência) */\n:root {\n${declaracoes.join('\n')}\n}\n`;
}

module.exports = { gerarTemaDaClinica, cssDoTema };
