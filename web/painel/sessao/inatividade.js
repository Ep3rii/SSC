// Bloqueio do painel por inatividade.
// Conta o tempo sem teclado, mouse ou toque (atualizações automáticas da tela não contam como uso).
// Um minuto antes do limite mostra um aviso; no limite, encerra a sessão no servidor e cobre a tela
// com o pedido de senha do mesmo usuário. O servidor também aplica o limite (cabeçalho X-SSC-Ocioso),
// então a sessão vence mesmo se esta página parar de funcionar.
/** @import { UsuarioDoPainel } from '../tipos-do-painel' */
import { chamarApi, sinaisDeUso, tokenDaSessao } from '../../shared/cliente-da-api.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';
import { desbloquearComSenha } from './desbloqueio.js';

const MINUTO_MS = 60_000;
const VERIFICAR_A_CADA_MS = 5000;
const EVENTOS_DE_USO = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'];

/**
 * @typedef {{ usuario: () => UsuarioDoPainel | null, aoBloquear: () => void,
 *   aoDesbloquear: (usuario: UsuarioDoPainel) => void, aoTrocarUsuario: () => void }} ReacoesDoBloqueio
 */

const contagem = { ultimoUso: Date.now(), ultimoEnvio: Date.now(), limiteMin: 15, ativa: false, bloqueada: false, avisada: false };
/** @type {ReacoesDoBloqueio | null} */
let reacoes = null;

sinaisDeUso.segundosSemUso = () => Math.floor((Date.now() - contagem.ultimoUso) / 1000);
sinaisDeUso.aoEnviarPedido = () => { contagem.ultimoEnvio = Date.now(); };

/** @param {boolean} visivel @returns {void} */
const mostrarAvisoDeBloqueio = (visivel) => {
  elemento('#aviso-inatividade').classList.toggle('oculto', !visivel);
};

/** @returns {void} */
function registrarUso() {
  if (contagem.bloqueada) return;
  contagem.ultimoUso = Date.now();
  if (!contagem.avisada) return;
  contagem.avisada = false;
  mostrarAvisoDeBloqueio(false);
}

/** @returns {void} */
function verificarInatividade() {
  if (!contagem.ativa || contagem.bloqueada) return;
  const restante = contagem.limiteMin * MINUTO_MS - (Date.now() - contagem.ultimoUso);
  if (restante <= 0) {
    bloquearTela();
    return;
  }
  if (restante <= MINUTO_MS && !contagem.avisada) {
    contagem.avisada = true;
    mostrarAvisoDeBloqueio(true);
  }
  // em uso, mas sem falar com o servidor (ex.: preenchendo um formulário): avisa que a sessão segue em uso
  const usoSemPedido = contagem.ultimoUso > contagem.ultimoEnvio && Date.now() - contagem.ultimoEnvio > MINUTO_MS;
  if (usoSemPedido) chamarApi('/auth/atividade', { metodo: 'POST' }).catch(() => {});
}

/** @returns {boolean} */
export const telaBloqueada = () => contagem.bloqueada;
/** @param {number | undefined} minutos @returns {void} */
export function definirLimite(minutos) {
  contagem.limiteMin = Number(minutos) || 15;
}

/** Liga a contagem depois do login. @param {number | undefined} minutos @param {ReacoesDoBloqueio} novasReacoes @returns {void} */
export function iniciarInatividade(minutos, novasReacoes) {
  reacoes = novasReacoes;
  definirLimite(minutos);
  Object.assign(contagem, { ultimoUso: Date.now(), ultimoEnvio: Date.now(), avisada: false, ativa: true, bloqueada: false });
}

/** @returns {void} */
export function pararInatividade() {
  Object.assign(contagem, { ativa: false, bloqueada: false, avisada: false });
  mostrarAvisoDeBloqueio(false);
  elemento('#tela-bloqueio').classList.add('oculto');
  elemento('#tela-app').inert = false;
  document.documentElement.classList.remove('bloqueado');
}

/** @param {{ avisarServidor?: boolean }} [opcoes] false quando o próprio servidor já encerrou a sessão @returns {Promise<void>} */
export async function bloquearTela({ avisarServidor = true } = {}) {
  if (contagem.bloqueada || !contagem.ativa || !reacoes) return;
  contagem.bloqueada = true;
  mostrarAvisoDeBloqueio(false);
  if (avisarServidor && tokenDaSessao.ler()) await chamarApi('/auth/bloquear', { metodo: 'POST' }).catch(() => {});
  tokenDaSessao.apagar();
  reacoes.aoBloquear();
  mostrarTelaDeBloqueio(reacoes.usuario());
}

/** @param {UsuarioDoPainel | null} usuario @returns {void} */
function mostrarTelaDeBloqueio(usuario) {
  const partesDoNome = String(usuario?.nome || '').trim().split(/\s+/);
  const iniciais = (partesDoNome[0]?.[0] || '') + (partesDoNome.length > 1 ? partesDoNome[partesDoNome.length - 1][0] : '');
  elemento('#bloqueio-iniciais').textContent = iniciais.toUpperCase();
  elemento('#bloqueio-nome').textContent = usuario?.nome || '';
  const formulario = /** @type {HTMLFormElement} */ (elemento('#form-bloqueio'));
  /** @type {HTMLInputElement} */ (formulario.elements.namedItem('usuario')).value = usuario?.usuario || '';
  /** @type {HTMLInputElement} */ (formulario.elements.namedItem('senha')).value = '';
  elemento('#bloqueio-erro').textContent = '';
  elemento('#tela-app').inert = true;
  document.documentElement.classList.add('bloqueado');
  elemento('#tela-bloqueio').classList.remove('oculto');
  /** @type {HTMLInputElement} */ (formulario.elements.namedItem('senha')).focus();
}

/** @param {UsuarioDoPainel} usuario @returns {void} */
function liberarTela(usuario) {
  Object.assign(contagem, { bloqueada: false, ultimoUso: Date.now(), ultimoEnvio: Date.now() });
  elemento('#tela-bloqueio').classList.add('oculto');
  elemento('#tela-app').inert = false;
  document.documentElement.classList.remove('bloqueado');
  reacoes?.aoDesbloquear(usuario);
}

/** @returns {void} */
export function iniciarControleDeInatividade() {
  for (const evento of EVENTOS_DE_USO) document.addEventListener(evento, registrarUso, { passive: true, capture: true });
  setInterval(verificarInatividade, VERIFICAR_A_CADA_MS);
  elemento('#form-bloqueio').addEventListener('submit', (evento) => {
    evento.preventDefault();
    desbloquearComSenha(/** @type {HTMLFormElement} */ (evento.target), liberarTela);
  });
  elemento('#bloqueio-trocar').addEventListener('click', () => {
    pararInatividade();
    reacoes?.aoTrocarUsuario();
  });
}
