/** @import { DadosDoFormulario } from '../tipos-do-painel' */
import { areaDeConteudo, elemento } from './elementos-da-pagina.js';
import { chaveDoFoco } from './chave-do-foco.js';
import { tratarErro } from './tratamento-de-erros.js';

const FOCAVEIS = 'button:not(:disabled), [href], input:not([type=hidden]):not(:disabled):not(.data-nativo):not(.seletor-nativo), '
  + 'select:not(:disabled):not(.seletor-nativo), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const PRIMEIRO_CAMPO = 'input:not([type=hidden]):not([readonly]):not(.data-nativo):not([type=checkbox]), .seletor-botao-campo, .data-botao, textarea';

const janela = {
  /** @type {((dados: DadosDoFormulario) => Promise<void>) | null} */
  aoConfirmar: null,
  obrigatoria: false,
  /** @type {HTMLElement | null} */
  focoAntes: null,
  /** @type {string | null} */
  chaveDoFocoAntes: null,
};

/** @returns {boolean} */
export const janelaAberta = () => !elemento('#modal').classList.contains('oculto');
/** @returns {boolean} janela que só fecha depois de cumprida (ex.: criar a própria senha) */
export const janelaObrigatoriaAberta = () => janela.obrigatoria;
/** Depois de fechada a janela, o redesenho devolve o foco ao que estava focado antes. @returns {string | null} */
export const chaveDoFocoAntesDaJanela = () => janela.chaveDoFocoAntes;
/** @returns {void} */
export const esquecerFocoAntesDaJanela = () => { janela.chaveDoFocoAntes = null; };

/**
 * semCancelar: janela só para ler (ex.: "Sobre o SSC"), com um único botão; ainda fecha com Esc.
 * perigo: ação que não tem volta (excluir, apagar, restaurar): o botão fica vermelho e o foco começa no Cancelar,
 * para um Enter apressado não confirmar.
 * @param {{ titulo: string, corpo: string, ok?: string, cancelar?: string, largo?: boolean, obrigatoria?: boolean, semCancelar?: boolean,
 *   perigo?: boolean, aoConfirmar: (dados: DadosDoFormulario) => Promise<void> }} opcoes
 * @returns {void}
 */
export function abrirJanela({ titulo, corpo, ok = 'Salvar', cancelar = 'Cancelar', aoConfirmar, largo = false, obrigatoria = false, semCancelar = false, perigo = false }) {
  if (!janelaAberta()) {
    janela.focoAntes = /** @type {HTMLElement | null} */ (document.activeElement);
    janela.chaveDoFocoAntes = chaveDoFoco(areaDeConteudo());
  }
  janela.obrigatoria = obrigatoria;
  elemento('#modal-form [data-acao="fecharModal"]').classList.toggle('oculto', obrigatoria || semCancelar);
  elemento('#modal-form').classList.toggle('largo', largo);
  elemento('#modal-titulo').textContent = titulo;
  elemento('#modal-corpo').innerHTML = corpo;
  elemento('#modal-ok').textContent = ok;
  elemento('#modal-ok').classList.toggle('perigo', perigo);
  elemento('#modal-form [data-acao="fecharModal"]').textContent = cancelar;
  janela.aoConfirmar = aoConfirmar;
  elemento('#modal').classList.remove('oculto');
  // seletores e campos de data viram botões logo depois de inseridos: o foco vai depois disso
  queueMicrotask(() => focarAoAbrir(perigo));
}

/**
 * O foco entra sempre na janela: no primeiro campo; numa confirmação de perigo, no Cancelar; sem campos, no botão
 * principal. Antes, uma janela só de texto deixava o foco atrás do véu, e o Tab percorria a página escondida.
 * @param {boolean} perigo @returns {void}
 */
function focarAoAbrir(perigo) {
  const cancelar = /** @type {HTMLElement} */ (elemento('#modal-form [data-acao="fecharModal"]'));
  const campo = /** @type {HTMLElement | null} */ (elemento('#modal-corpo').querySelector(PRIMEIRO_CAMPO));
  const comCancelar = !cancelar.classList.contains('oculto');
  const alvo = (perigo && comCancelar ? cancelar : campo) ?? (comCancelar ? cancelar : elemento('#modal-ok'));
  /** @type {HTMLElement} */ (alvo).focus();
}

/** @param {{ forcar?: boolean }} [opcoes] @returns {void} */
export function fecharJanela({ forcar = false } = {}) {
  if (!janelaAberta() || (janela.obrigatoria && !forcar)) return;
  janela.obrigatoria = false;
  elemento('#modal').classList.add('oculto');
  janela.aoConfirmar = null;
  const voltar = janela.focoAntes;
  janela.focoAntes = null;
  if (voltar?.isConnected) voltar.focus();
  document.dispatchEvent(new Event('ssc:janela-fechada'));
  document.dispatchEvent(new Event('ssc:painel-fechado'));
}

/** @param {HTMLFormElement} formulario @returns {DadosDoFormulario} caixas de marcar viram true/false */
function lerFormulario(formulario) {
  /** @type {DadosDoFormulario} */
  const dados = Object.fromEntries([...new FormData(formulario)].map(([nome, valor]) => [nome, String(valor)]));
  formulario.querySelectorAll('input[type=checkbox]').forEach((caixa) => {
    const marcar = /** @type {HTMLInputElement} */ (caixa);
    dados[marcar.name] = marcar.checked;
  });
  return dados;
}

/** @param {SubmitEvent} evento @returns {Promise<void>} */
async function confirmarJanela(evento) {
  evento.preventDefault();
  if (!janela.aoConfirmar) return;
  const botao = elemento('#modal-ok', document);
  /** @type {HTMLButtonElement} */ (botao).disabled = true;
  try {
    await janela.aoConfirmar(lerFormulario(/** @type {HTMLFormElement} */ (evento.target)));
    fecharJanela();
  } catch (erro) {
    tratarErro(erro);
  } finally {
    /** @type {HTMLButtonElement} */ (botao).disabled = false;
  }
}

/** Tab não sai da janela aberta. @param {KeyboardEvent} evento @returns {void} */
function prenderTab(evento) {
  if (evento.key !== 'Tab') return;
  const itens = /** @type {HTMLElement[]} */ ([...elemento('#modal-form').querySelectorAll(FOCAVEIS)]).filter((item) => item.offsetParent !== null);
  if (!itens.length) return;
  const [primeiro, ultimo] = [itens[0], itens[itens.length - 1]];
  const voltarAoFim = evento.shiftKey && document.activeElement === primeiro;
  const voltarAoInicio = !evento.shiftKey && document.activeElement === ultimo;
  if (!voltarAoFim && !voltarAoInicio) return;
  evento.preventDefault();
  (voltarAoFim ? ultimo : primeiro).focus();
}

/** @param {() => boolean} painelFlutuanteAberto seletor ou calendário por cima da janela: Esc fecha só ele @returns {void} */
export function iniciarJanelaModal(painelFlutuanteAberto) {
  elemento('#modal').addEventListener('keydown', prenderTab);
  elemento('#modal-form').addEventListener('submit', (evento) => confirmarJanela(/** @type {SubmitEvent} */ (evento)));
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && !painelFlutuanteAberto()) fecharJanela();
  });
}
