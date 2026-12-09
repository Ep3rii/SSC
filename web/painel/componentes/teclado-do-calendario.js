/** @import { CalendarioAberto } from './calendario-do-campo.js' */
import { deIso, paraIso, somarDias, ultimoDiaDoMes } from './datas-iso.js';
import { fecharCalendario, focarDia, marcarCelula, trocarVista } from './calendario-do-campo.js';
import { focarVizinho } from './posicionar-painel.js';

/** @type {Record<string, number>} */
const PASSOS_NOS_DIAS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
/** @type {Record<string, number>} */
const PASSOS_NA_GRADE = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };

/** @param {string} iso @param {number} meses @returns {string} mesmo dia, limitado ao fim do mês */
function somarMeses(iso, meses) {
  const data = /** @type {Date} */ (deIso(iso));
  const alvo = new Date(data.getFullYear(), data.getMonth() + meses, 1, 12);
  alvo.setDate(Math.min(data.getDate(), ultimoDiaDoMes(alvo.getFullYear(), alvo.getMonth())));
  return paraIso(alvo);
}

/** @param {string} iso @param {string} tecla @returns {string | null} dia de destino */
function destinoNosDias(iso, tecla) {
  if (PASSOS_NOS_DIAS[tecla]) return somarDias(iso, PASSOS_NOS_DIAS[tecla]);
  if (tecla === 'PageUp' || tecla === 'PageDown') return somarMeses(iso, tecla === 'PageUp' ? -1 : 1);
  const diaDaSemana = /** @type {Date} */ (deIso(iso)).getDay();
  if (tecla === 'Home') return somarDias(iso, -diaDaSemana);
  return tecla === 'End' ? somarDias(iso, 6 - diaDaSemana) : null;
}

/**
 * Tab circula dentro do calendário (setas, mês, ano, dia, atalhos); quem fecha é o Esc.
 * @param {CalendarioAberto} calendario
 * @param {KeyboardEvent} evento
 * @returns {void}
 */
function circularComTab(calendario, evento) {
  evento.preventDefault();
  const naGrade = (/** @type {HTMLElement} */ botao) => botao.classList.contains('cal-dia') || botao.classList.contains('cal-celula');
  const itens = /** @type {HTMLElement[]} */ ([...calendario.painel.querySelectorAll('button:not(:disabled)')])
    .filter((botao) => !naGrade(botao) || botao.tabIndex === 0 || botao === document.activeElement);
  focarVizinho(itens, evento.shiftKey ? -1 : 1);
}

/** @param {CalendarioAberto} calendario @param {HTMLElement} celula @param {string} tecla @returns {boolean} tratou a tecla */
function moverNaGrade(calendario, celula, tecla) {
  if (!PASSOS_NA_GRADE[tecla]) return false;
  const celulas = /** @type {HTMLButtonElement[]} */ ([...calendario.painel.querySelectorAll('.cal-celula')]);
  const alvo = celulas[celulas.indexOf(/** @type {HTMLButtonElement} */ (celula)) + PASSOS_NA_GRADE[tecla]];
  if (alvo && !alvo.disabled) marcarCelula(calendario, alvo);
  return true;
}

/** @param {CalendarioAberto} calendario @param {KeyboardEvent} evento @returns {void} */
export function tratarTecladoDoCalendario(calendario, evento) {
  const focado = /** @type {HTMLElement | null} */ (document.activeElement);
  if (evento.key === 'Escape') {
    evento.preventDefault();
    evento.stopPropagation();
    // nos meses e anos o Esc volta aos dias; nos dias, fecha
    if (calendario.vista !== 'dias') trocarVista(calendario, 'dias');
    else fecharCalendario({ focar: true });
    return;
  }
  if (evento.key === 'Tab') return circularComTab(calendario, evento);
  if (focado?.classList.contains('cal-celula')) {
    if (moverNaGrade(calendario, focado, evento.key)) evento.preventDefault();
    return;
  }
  const destino = focado?.dataset.iso ? destinoNosDias(focado.dataset.iso, evento.key) : null;
  if (!destino) return;
  evento.preventDefault();
  focarDia(calendario, destino);
}
