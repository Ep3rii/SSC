/** @import { TelaDoPainel } from '../tipos-do-painel' */
import { areaDeConteudo } from './elementos-da-pagina.js';
import { chaveDoFoco } from './chave-do-foco.js';
import { estadoDoPainel } from './estado-do-painel.js';
import { chaveDoFocoAntesDaJanela, esquecerFocoAntesDaJanela, janelaAberta } from './janela-modal.js';
import { tratarErro } from './tratamento-de-erros.js';

/** @type {TelaDoPainel[]} */
let telas = [];
// Os redesenhos entram em fila: um redesenho da tela anterior que ainda esteja carregando
// nunca escreve por cima do da tela nova (o último pedido é sempre o último a escrever).
let filaDeRedesenhos = Promise.resolve();
const pendencia = { redesenhoAdiado: false, cliqueEmAndamento: false };
/** O que pode estar aberto por cima da tela, além das janelas. */
const verificadores = { painelFlutuanteAberto: () => false, telaBloqueada: () => false };

/** @param {TelaDoPainel[]} lista @param {typeof verificadores} novosVerificadores @returns {void} */
export function registrarTelas(lista, novosVerificadores) {
  telas = lista;
  Object.assign(verificadores, novosVerificadores);
}

/** @returns {TelaDoPainel | undefined} */
export const telaAberta = () => telas.find(({ id }) => id === estadoDoPainel.telaAtual);
/** @returns {TelaDoPainel[]} */
export const telasRegistradas = () => telas;

/** @returns {Promise<void>} */
export function renderizar() {
  filaDeRedesenhos = filaDeRedesenhos.then(redesenhar, redesenhar);
  return filaDeRedesenhos;
}

/** @returns {Promise<void>} */
async function redesenhar() {
  const area = areaDeConteudo();
  pendencia.redesenhoAdiado = false;
  const focado = /** @type {HTMLInputElement | null} */ (document.activeElement);
  const chave = chaveDoFoco(area) || (focado === document.body ? chaveDoFocoAntesDaJanela() : null);
  // campo de texto focado (ex.: busca): o cursor continua no mesmo lugar
  const cursor = focado && area.contains(focado) && typeof focado.selectionStart === 'number' ? [focado.selectionStart, focado.selectionEnd] : null;
  try {
    await telaAberta()?.desenhar();
    devolverFoco(area, chave, cursor);
    if (!janelaAberta()) esquecerFocoAntesDaJanela();
  } catch (erro) {
    tratarErro(erro);
  }
}

/** @param {HTMLElement} area @param {string | null} chave @param {(number | null)[] | null} cursor @returns {void} */
function devolverFoco(area, chave, cursor) {
  const atual = document.activeElement;
  const focoPerdido = !atual || atual === document.body || !atual.isConnected;
  if (!chave || !focoPerdido) return;
  const alvo = /** @type {HTMLInputElement | null} */ (area.querySelector(chave));
  alvo?.focus({ preventScroll: true });
  if (alvo && cursor && typeof alvo.setSelectionRange === 'function') alvo.setSelectionRange(cursor[0], cursor[1]);
}

/** Seletor, calendário, menu de local ou janela abertos: a atualização automática espera. @returns {boolean} */
function algoAbertoPorCima() {
  const menuDoLocal = document.getElementById('menu-local');
  return verificadores.painelFlutuanteAberto() || janelaAberta() || Boolean(menuDoLocal && !menuDoLocal.classList.contains('oculto'));
}

/**
 * O pedido pode ter sido agendado na tela anterior: se a pessoa já foi para uma tela que não é ao vivo
 * (ex.: Emitir senha), redesenhar apagaria o que ela está digitando.
 * @returns {void}
 */
export function atualizarAoVivo() {
  if (verificadores.telaBloqueada() || !telaAberta()?.aoVivo) return;
  if (algoAbertoPorCima()) {
    pendencia.redesenhoAdiado = true;
    return;
  }
  renderizar();
}

/** @returns {void} */
function redesenharQuandoLivre() {
  if (!pendencia.redesenhoAdiado || !estadoDoPainel.usuario || !telaAberta()?.aoVivo) return;
  // o painel flutuante fecha no mousedown e o clique só acontece no mouseup: espera o clique terminar
  if (algoAbertoPorCima() || pendencia.cliqueEmAndamento) {
    setTimeout(redesenharQuandoLivre, 150);
    return;
  }
  renderizar();
}

/** @returns {void} */
export function iniciarRedesenhoAdiado() {
  document.addEventListener('pointerdown', () => { pendencia.cliqueEmAndamento = true; }, true);
  document.addEventListener('pointerup', () => setTimeout(() => { pendencia.cliqueEmAndamento = false; }, 0), true);
  document.addEventListener('ssc:painel-fechado', () => setTimeout(redesenharQuandoLivre, 300));
}
