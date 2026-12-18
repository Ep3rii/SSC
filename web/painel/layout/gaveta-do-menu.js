import { elemento } from '../nucleo/elementos-da-pagina.js';

/** Até 800 px de largura, ou com a janela baixa (zoom de 200%), o menu vira uma gaveta, aberta pelo botão da barra do topo. */
export const TELA_ESTREITA = '(max-width: 800px), (max-height: 500px)';

/** @returns {{ lateral: HTMLElement, botao: HTMLElement, fundo: HTMLElement }} */
const partes = () => ({ lateral: elemento('#lateral'), botao: elemento('#btn-menu'), fundo: elemento('#fundo-gaveta') });
/** @returns {boolean} */
const gavetaAberta = () => partes().lateral.classList.contains('gaveta');

/** @returns {void} */
function abrirGaveta() {
  const { lateral, botao, fundo } = partes();
  lateral.classList.add('gaveta');
  fundo.hidden = false;
  botao.setAttribute('aria-expanded', 'true');
  /** @type {HTMLElement | null} */ (lateral.querySelector('.menu button.ativo') || lateral.querySelector('.menu button'))?.focus();
}

/** @param {{ focar?: boolean }} [opcoes] @returns {void} */
function fecharGaveta({ focar = false } = {}) {
  if (!gavetaAberta()) return;
  const { lateral, botao, fundo } = partes();
  lateral.classList.remove('gaveta');
  fundo.hidden = true;
  botao.setAttribute('aria-expanded', 'false');
  if (focar) botao.focus();
}

/** Tab não sai da gaveta aberta. @param {KeyboardEvent} evento @returns {void} */
function prenderTabNaGaveta(evento) {
  if (evento.key !== 'Tab' || !gavetaAberta()) return;
  const botoes = /** @type {HTMLElement[]} */ ([...partes().lateral.querySelectorAll('button:not([hidden]):not(:disabled)')]).filter((botao) => botao.offsetParent);
  const [primeiro, ultimo] = [botoes[0], botoes[botoes.length - 1]];
  const voltarAoFim = evento.shiftKey && document.activeElement === primeiro;
  const voltarAoInicio = !evento.shiftKey && document.activeElement === ultimo;
  if (!voltarAoFim && !voltarAoInicio) return;
  evento.preventDefault();
  (voltarAoFim ? ultimo : primeiro).focus();
}

/** @returns {void} */
export function iniciarGavetaDoMenu() {
  const { lateral, botao, fundo } = partes();
  const telaEstreita = matchMedia(TELA_ESTREITA);
  botao.addEventListener('click', () => (gavetaAberta() ? fecharGaveta() : abrirGaveta()));
  fundo.addEventListener('click', () => fecharGaveta());
  elemento('#fechar-gaveta').addEventListener('click', () => fecharGaveta({ focar: true }));
  // escolher uma tela, Trocar senha, Sair ou Instalar app fecha a gaveta
  lateral.addEventListener('click', (evento) => {
    const escolheu = /** @type {HTMLElement} */ (evento.target).closest('.menu button, .acoes-usuario button, #btn-app');
    if (telaEstreita.matches && escolheu) fecharGaveta();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape' || !gavetaAberta()) return;
    evento.stopPropagation();
    fecharGaveta({ focar: true });
  }, true);
  lateral.addEventListener('keydown', prenderTabNaGaveta);
  telaEstreita.addEventListener('change', () => fecharGaveta());
}
