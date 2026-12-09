/** @import { Vista } from './vistas-do-calendario.js' */
import { deIso, dentroDoLimite, hojeEmIso, mesPermitido, paraIso, somarDias, ultimoDiaDoMes } from './datas-iso.js';
import { posicionarPainelFlutuante, tamanhoDoRem } from './posicionar-painel.js';
import { ANOS_POR_PAGINA, rodapeDeAtalhos, vistaDeAnos, vistaDeDias, vistaDeMeses } from './vistas-do-calendario.js';
import { tratarTecladoDoCalendario } from './teclado-do-calendario.js';

// na página de anos, o ano atual/escolhido fica na 2ª linha: 4 antes e 7 depois
const ANOS_ANTES = 4;
const VISTAS = { dias: vistaDeDias, meses: vistaDeMeses, anos: vistaDeAnos };

/**
 * @typedef {{ campo: HTMLInputElement, botao: HTMLElement, painel: HTMLElement, mes: Date,
 *   vista: 'dias' | 'meses' | 'anos', anoInicial: number, origemDosAnos: 'dias' | 'meses',
 *   aoEscolher: (iso: string) => void }} CalendarioAberto
 */

/** @type {CalendarioAberto | null} */
let aberto = null;

/** @returns {boolean} a tela não deve ser redesenhada por baixo dele */
export const calendarioAberto = () => Boolean(aberto);
/** @returns {CalendarioAberto | null} */
export const calendarioAtual = () => aberto;

/** @param {CalendarioAberto} calendario @returns {void} */
export function desenharCalendario(calendario) {
  const { campo, painel, mes, vista, anoInicial } = calendario;
  const limites = { min: campo.min, max: campo.max };
  /** @type {Vista} */
  const { cabeca, corpo, anuncio } = VISTAS[vista]({ limites, valor: campo.value, mes, anoInicial });
  painel.dataset.vista = vista;
  painel.innerHTML = `<div class="cal-cabeca">${cabeca}</div><span class="sr-only" aria-live="polite">${anuncio}</span>${corpo}${rodapeDeAtalhos(limites)}`;
  if (vista !== 'dias') return;
  // sempre há um dia alcançável pelo Tab na vista de dias
  const alvo = /** @type {HTMLElement | null} */ (painel.querySelector('.cal-dia.selecionado:not(:disabled)') || painel.querySelector('.cal-dia:not(.fora):not(:disabled)'));
  if (alvo) alvo.tabIndex = 0;
}

/** Tabindex móvel: só a célula ativa entra no ciclo do Tab. @param {CalendarioAberto} calendario @param {HTMLElement | null} celula @returns {void} */
export function marcarCelula(calendario, celula) {
  if (!celula) return;
  calendario.painel.querySelectorAll('.cal-celula').forEach((outra) => { /** @type {HTMLElement} */ (outra).tabIndex = -1; });
  celula.tabIndex = 0;
  celula.focus();
}

/** @param {CalendarioAberto} calendario @returns {void} */
export function focarCelula(calendario) {
  const seletores = ['.cal-celula.selecionado:not(:disabled)', '.cal-celula.hoje:not(:disabled)', '.cal-celula:not(:disabled)'];
  const celula = seletores.map((seletor) => calendario.painel.querySelector(seletor)).find(Boolean);
  marcarCelula(calendario, /** @type {HTMLElement | null} */ (celula ?? null));
}

/** O dia escolhido, se estiver no mês visível; senão hoje; senão o 1º dia permitido. @param {CalendarioAberto} calendario @returns {string} */
export function diaParaFocar({ campo, mes }) {
  const prefixo = paraIso(mes).slice(0, 8);
  /** @param {string} iso */
  const visivelEPermitido = (iso) => iso.startsWith(prefixo.slice(0, 7)) && dentroDoLimite(campo, iso);
  const candidatos = [campo.value, hojeEmIso()];
  const dias = Array.from({ length: ultimoDiaDoMes(mes.getFullYear(), mes.getMonth()) }, (_, posicao) => `${prefixo}${String(posicao + 1).padStart(2, '0')}`);
  return [...candidatos, ...dias].find((iso) => iso && visivelEPermitido(iso)) ?? paraIso(mes);
}

/** @param {CalendarioAberto} calendario @param {string} iso @returns {void} */
export function focarDia(calendario, iso) {
  if (!dentroDoLimite(calendario.campo, iso)) return;
  const dia = /** @type {Date} */ (deIso(iso));
  calendario.vista = 'dias';
  const outroMes = dia.getMonth() !== calendario.mes.getMonth() || dia.getFullYear() !== calendario.mes.getFullYear();
  if (outroMes || !calendario.painel.querySelector('.cal-dia')) {
    calendario.mes = new Date(dia.getFullYear(), dia.getMonth(), 1, 12);
    desenharCalendario(calendario);
  }
  const alvo = /** @type {HTMLButtonElement | null} */ (calendario.painel.querySelector(`.cal-dia[data-iso="${iso}"]`));
  if (!alvo || alvo.disabled) return;
  calendario.painel.querySelectorAll('.cal-dia').forEach((outro) => { /** @type {HTMLElement} */ (outro).tabIndex = -1; });
  alvo.tabIndex = 0;
  alvo.focus();
}

/** @param {CalendarioAberto} calendario @param {number} ano @returns {number} página centrada, respeitando min/max */
function paginaDeAnos({ campo }, ano) {
  const maiorInicio = campo.max ? Number(campo.max.slice(0, 4)) - ANOS_POR_PAGINA + 1 : Infinity;
  const menorInicio = campo.min ? Number(campo.min.slice(0, 4)) : -Infinity;
  return Math.max(Math.min(ano - ANOS_ANTES, maiorInicio), menorInicio);
}

/** @param {CalendarioAberto} calendario @param {'dias' | 'meses' | 'anos'} vista @returns {void} */
export function trocarVista(calendario, vista) {
  if (vista === 'anos') {
    calendario.origemDosAnos = calendario.vista === 'meses' ? 'meses' : 'dias';
    calendario.anoInicial = paginaDeAnos(calendario, calendario.mes.getFullYear());
  }
  calendario.vista = vista;
  desenharCalendario(calendario);
  if (vista === 'dias') focarDia(calendario, diaParaFocar(calendario));
  else focarCelula(calendario);
}

/** @param {{ focar?: boolean }} [opcoes] @returns {void} */
export function fecharCalendario({ focar = false } = {}) {
  if (!aberto) return;
  aberto.painel.remove();
  aberto.botao.setAttribute('aria-expanded', 'false');
  if (focar) aberto.botao.focus();
  aberto = null;
  document.dispatchEvent(new Event('ssc:painel-fechado'));
}

/** Escolher ano mantém o mês, quando ele é permitido nesse ano. @param {CalendarioAberto} calendario @param {number} ano @returns {void} */
function escolherAno(calendario, ano) {
  const mesAtual = calendario.mes.getMonth();
  const primeiroPermitido = [...Array(12).keys()].find((outro) => mesPermitido(calendario.campo, ano, outro)) ?? mesAtual;
  const mes = mesPermitido(calendario.campo, ano, mesAtual) ? mesAtual : primeiroPermitido;
  calendario.mes = new Date(ano, mes, 1, 12);
  trocarVista(calendario, calendario.origemDosAnos);
}

/**
 * O botão de navegação foi recriado: devolve o foco a ele, ou à grade se ficou desabilitado.
 * @param {CalendarioAberto} calendario
 * @param {HTMLElement} navegacao
 * @returns {void}
 */
function navegar(calendario, navegacao) {
  const { anos, passo } = navegacao.dataset;
  if (anos !== undefined) calendario.anoInicial += Number(anos) * ANOS_POR_PAGINA;
  else calendario.mes = new Date(calendario.mes.getFullYear(), calendario.mes.getMonth() + Number(passo), 1, 12);
  desenharCalendario(calendario);
  const chave = anos !== undefined ? `[data-anos="${anos}"]` : `[data-passo="${passo}"]`;
  const novo = /** @type {HTMLElement | null} */ (calendario.painel.querySelector(`.cal-nav${chave}:not(:disabled)`));
  if (novo) return novo.focus();
  return calendario.vista === 'dias' ? focarDia(calendario, diaParaFocar(calendario)) : focarCelula(calendario);
}

/** @param {HTMLElement} alvo @returns {string | null} data escolhida por um dia ou atalho */
function dataEscolhida(alvo) {
  const atalho = /** @type {HTMLElement | null} */ (alvo.closest('.cal-atalho'));
  const hoje = hojeEmIso();
  if (atalho) return { hoje, ontem: somarDias(hoje, -1), amanha: somarDias(hoje, 1) }[atalho.dataset.ir ?? ''] ?? null;
  const dia = /** @type {HTMLButtonElement | null} */ (alvo.closest('.cal-dia'));
  return dia && !dia.disabled ? dia.dataset.iso ?? null : null;
}

/** @param {CalendarioAberto} calendario @param {MouseEvent} evento @returns {void} */
function tratarClique(calendario, evento) {
  const alvo = /** @type {HTMLElement} */ (evento.target);
  const navegacao = /** @type {HTMLButtonElement | null} */ (alvo.closest('.cal-nav'));
  if (navegacao) return navegacao.disabled ? undefined : navegar(calendario, navegacao);
  const titulo = /** @type {HTMLElement | null} */ (alvo.closest('.cal-titulo[data-vista]'));
  if (titulo) return trocarVista(calendario, /** @type {'dias' | 'meses' | 'anos'} */ (titulo.dataset.vista));
  const mes = /** @type {HTMLButtonElement | null} */ (alvo.closest('[data-mes-escolhido]:not(:disabled)'));
  if (mes) {
    calendario.mes = new Date(calendario.mes.getFullYear(), Number(mes.dataset.mesEscolhido), 1, 12);
    return trocarVista(calendario, 'dias');
  }
  const ano = /** @type {HTMLButtonElement | null} */ (alvo.closest('[data-ano-escolhido]:not(:disabled)'));
  if (ano) return escolherAno(calendario, Number(ano.dataset.anoEscolhido));
  const iso = dataEscolhida(alvo);
  if (!iso) return undefined;
  fecharCalendario({ focar: true });
  return calendario.aoEscolher(iso);
}

/** @param {HTMLInputElement} campo @returns {Date} mês da data escolhida; sem data, o de hoje (ou o limite mais próximo) */
function mesInicial(campo) {
  const hoje = hojeEmIso();
  const foraDoLimite = !campo.value && !dentroDoLimite(campo, hoje);
  const limiteMaisProximo = campo.min && hoje < campo.min ? campo.min : campo.max;
  const base = deIso(campo.value) ?? (foraDoLimite ? deIso(limiteMaisProximo) : null) ?? new Date();
  return new Date(base.getFullYear(), base.getMonth(), 1, 12);
}

/** @param {HTMLElement} botao @param {HTMLElement} painel @returns {void} */
function posicionarCalendario(botao, painel) {
  const limites = botao.getBoundingClientRect();
  const largura = Math.min(20 * tamanhoDoRem(), window.innerWidth - 16);
  // dentro de janela, alinha pela direita do botão; nas telas, pela esquerda
  const esquerda = botao.closest('.modal-caixa') ? limites.right - largura : limites.left;
  painel.style.maxHeight = '';
  posicionarPainelFlutuante(limites, painel, { largura, esquerda, alturaMinima: 200, alturaParaAbrirEmbaixo: painel.scrollHeight });
}

/** @param {HTMLInputElement} campo @param {HTMLElement} botao @param {(iso: string) => void} aoEscolher @returns {void} */
export function abrirCalendario(campo, botao, aoEscolher) {
  fecharCalendario();
  const painel = document.createElement('div');
  painel.className = 'data-painel';
  painel.setAttribute('role', 'dialog');
  painel.setAttribute('aria-label', botao.dataset.rotulo ? `Escolher ${botao.dataset.rotulo.toLowerCase()}` : 'Escolher data');
  document.body.appendChild(painel);
  const calendario = { campo, botao, painel, mes: mesInicial(campo), vista: /** @type {const} */ ('dias'), anoInicial: 0, origemDosAnos: /** @type {const} */ ('dias'), aoEscolher };
  aberto = calendario;
  desenharCalendario(calendario);
  posicionarCalendario(botao, painel);
  botao.setAttribute('aria-expanded', 'true');
  focarDia(calendario, diaParaFocar(calendario));
  painel.addEventListener('click', (evento) => tratarClique(calendario, evento));
  painel.addEventListener('keydown', (evento) => tratarTecladoDoCalendario(calendario, evento));
}
