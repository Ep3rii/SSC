/** @import { TelaDoPainel } from '../tipos-do-painel' */
import { escaparHtml } from '../../shared/escapar-html.js';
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
/** A última tela que chegou a ser desenhada: só a troca de tela mostra o carregamento (o redesenho ao vivo, não). */
let telaDesenhada = '';
// abaixo disso a tela já aparece pronta: esmaecer só piscaria
const ESMAECER_DEPOIS_MS = 150;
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

/**
 * O foco e o cursor de antes do redesenho, para devolver depois.
 * @param {HTMLElement} area @returns {{ chave: string | null, cursor: (number | null)[] | null }}
 */
function guardarFoco(area) {
  const focado = /** @type {HTMLInputElement | null} */ (document.activeElement);
  const chave = chaveDoFoco(area) || (focado === document.body ? chaveDoFocoAntesDaJanela() : null);
  // campo de texto focado (ex.: busca): o cursor continua no mesmo lugar
  const cursor = focado && area.contains(focado) && typeof focado.selectionStart === 'number' ? [focado.selectionStart, focado.selectionEnd] : null;
  return { chave, cursor };
}

/** @returns {Promise<void>} */
async function redesenhar() {
  const area = areaDeConteudo();
  pendencia.redesenhoAdiado = false;
  const { chave, cursor } = guardarFoco(area);
  const tela = telaAberta();
  if (!tela) return;
  const telaNova = tela.id !== telaDesenhada;
  const terminarCarregamento = telaNova ? marcarCarregamento(area) : () => {};
  try {
    await tela.desenhar();
    telaDesenhada = tela.id;
    devolverFoco(area, chave, cursor);
    if (!janelaAberta()) esquecerFocoAntesDaJanela();
  } catch (erro) {
    if (telaNova) mostrarFalhaDaTela(area, tela);
    tratarErro(erro);
  } finally {
    terminarCarregamento();
  }
}

/**
 * Na troca de tela, a área avisa o leitor de tela (aria-busy) e, se demorar, esmaece: a tela anterior não parece a nova.
 * @param {HTMLElement} area @returns {() => void} desfaz a marcação
 */
function marcarCarregamento(area) {
  area.setAttribute('aria-busy', 'true');
  const esmaecer = setTimeout(() => area.classList.add('trocando-de-tela'), ESMAECER_DEPOIS_MS);
  return () => {
    clearTimeout(esmaecer);
    area.setAttribute('aria-busy', 'false');
    area.classList.remove('trocando-de-tela');
  };
}

/**
 * A tela nova não carregou: em vez de deixar a anterior na área (parecendo a nova), o nome da tela e o "Tentar de novo".
 * @param {HTMLElement} area @param {TelaDoPainel} tela @returns {void}
 */
function mostrarFalhaDaTela(area, tela) {
  area.innerHTML = `
    <section class="falha-da-tela" role="alert">
      <h1>${escaparHtml(tela.nome)}</h1>
      <p>Não foi possível abrir esta tela. Confira se este computador está na rede da clínica e tente de novo.</p>
      <button type="button" class="btn" data-acao="aba" data-id="${escaparHtml(tela.id)}">Tentar de novo</button>
    </section>`;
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
