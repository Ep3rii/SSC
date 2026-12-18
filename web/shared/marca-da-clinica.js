// Marca da clínica nas telas: o logo dela ocupa o lugar do logo do SSC, que passa a aparecer só na
// assinatura discreta (.assinatura-ssc). Cada tela usa o próprio logo, ou o geral (/api/config: logos).
// As cores vêm de /aparencia.css, recarregada quando mudam.

import { ajustarPlacaDoLogo } from './placa-do-logo.js';

const LOGO_DO_SSC = '/shared/marca/ssc-simbolo-cor.svg';
/** @type {string | null} */
let logoAtual = null;

/** @returns {string} logo da clínica, ou o símbolo do SSC */
export const logoOuSimboloDoSsc = () => logoAtual ?? LOGO_DO_SSC;

/** @typedef {{ logo_da_clinica?: string | null, logos?: Record<string, string | null> }} MarcaNaConfiguracao */

/**
 * Cada imagem marcada com data-logo-da-clinica guarda o próprio logo do SSC para voltar a ele.
 * Com um valor (ex.: data-logo-da-clinica="impressao"), a imagem usa o logo daquela tela.
 * @param {MarcaNaConfiguracao} configuracao @param {string | null} logoDaTela
 * @returns {void}
 */
function trocarImagens(configuracao, logoDaTela) {
  document.querySelectorAll('img[data-logo-da-clinica]').forEach((elemento) => {
    const imagem = /** @type {HTMLImageElement} */ (elemento);
    const outraTela = imagem.dataset.logoDaClinica;
    const logo = outraTela ? (configuracao.logos?.[outraTela] ?? configuracao.logo_da_clinica ?? null) : logoDaTela;
    imagem.dataset.logoDoSsc ||= imagem.getAttribute('src') ?? '';
    imagem.src = logo ?? imagem.dataset.logoDoSsc;
    imagem.alt = logo ? 'Logo da clínica' : 'SSC';
  });
  ajustarPlacasDosLogos();
}

/**
 * Os logos sobre os fundos escuros da TV (data-fundo-do-logo) ganham a placa branca só se precisarem. A tela chama de
 * novo quando o estilo, o tema ou as cores mudam: o fundo atrás do logo muda junto.
 * @returns {void}
 */
export function ajustarPlacasDosLogos() {
  document.querySelectorAll('img[data-fundo-do-logo]').forEach((elemento) => {
    ajustarPlacaDoLogo(/** @type {HTMLImageElement} */ (elemento), elemento.getAttribute('alt') === 'Logo da clínica');
  });
}

/** A barra do navegador (e do app instalado) acompanha a cor primária da paleta. @returns {void} */
function pintarBarraDoNavegador() {
  const primaria = getComputedStyle(document.documentElement).getPropertyValue('--marinho').trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && primaria) meta.setAttribute('content', primaria);
}

/** O endereço muda a cada versão: força o navegador a buscar as cores novas. @returns {void} */
function recarregarCores() {
  const folha = /** @type {HTMLLinkElement | null} */ (document.querySelector('link[data-aparencia]'));
  if (!folha) return;
  folha.addEventListener('load', () => {
    pintarBarraDoNavegador();
    ajustarPlacasDosLogos();
  }, { once: true });
  folha.href = `/aparencia.css?v=${Date.now()}`;
}

/**
 * @param {MarcaNaConfiguracao} configuracao a de /api/config
 * @param {{ tela?: 'painel' | 'tv' | 'totem' | 'inicio' | 'celular', recarregarCores?: boolean }} [opcoes]
 *   tela: qual logo próprio usar; recarregarCores: true quando a configuração mudou com a tela aberta
 * @returns {void}
 */
export function aplicarMarcaDaClinica(configuracao, opcoes = {}) {
  logoAtual = (opcoes.tela && configuracao.logos?.[opcoes.tela]) || configuracao.logo_da_clinica || null;
  document.documentElement.classList.toggle('com-logo-da-clinica', Boolean(logoAtual));
  trocarImagens(configuracao, logoAtual);
  if (opcoes.recarregarCores) recarregarCores();
  else pintarBarraDoNavegador();
}
