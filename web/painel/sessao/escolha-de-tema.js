// Modo do painel: Claro, Escuro ou Automático (segue o Windows). Vale só para este computador.
// Fica num ícone no canto do menu (sol, lua ou A), que abre as três opções.
import { TELA_ESTREITA } from '../layout/gaveta-do-menu.js';
import { escolherModoDoPainel, modoDoPainel } from '../../shared/modo-claro-escuro.js';
import { registrarAcoes } from '../nucleo/acoes-de-clique.js';
import { ligarMenuSuspenso } from '../nucleo/menu-suspenso.js';

const TRACO = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
/** @type {Record<string, { nome: string, icone: string }>} */
const MODOS = {
  claro: {
    nome: 'Claro',
    icone: `<svg viewBox="0 0 24 24" ${TRACO}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  },
  escuro: { nome: 'Escuro', icone: `<svg viewBox="0 0 24 24" ${TRACO}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>` },
  automatico: { nome: 'Automático', icone: '<span class="letra-modo" aria-hidden="true">A</span>' },
};

/** O ícone do canto mostra o modo escolhido; as opções marcam qual é. @returns {void} */
function marcarEscolha() {
  const atual = modoDoPainel();
  document.querySelectorAll('.escolha-de-tema [data-modo]').forEach((botao) => {
    botao.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (botao).dataset.modo === atual));
  });
  const botao = document.getElementById('botao-tema');
  if (!botao) return;
  botao.dataset.modo = atual;
  botao.innerHTML = MODOS[atual].icone;
  botao.setAttribute('aria-label', `Modo do painel: ${MODOS[atual].nome}. Trocar`);
  botao.title = `Modo: ${MODOS[atual].nome}`;
}

/** Aplica a escolha guardada antes de desenhar o painel (inclusive o login). @returns {void} */
export function iniciarEscolhaDeTema() {
  escolherModoDoPainel(modoDoPainel());
  document.querySelectorAll('.icone-modo').forEach((lugar) => { lugar.innerHTML = MODOS[/** @type {HTMLElement} */ (lugar).dataset.icone ?? '']?.icone ?? ''; });
  marcarEscolha();
  const botao = document.getElementById('botao-tema');
  const opcoes = document.getElementById('opcoes-de-tema');
  if (botao && opcoes) ligarMenuSuspenso(botao, opcoes, { aoAbrir: abrirMenuLateral });
  registrarAcoes({
    tema: ({ modo }) => {
      escolherModoDoPainel(modo ?? 'automatico');
      marcarEscolha();
    },
  });
}

/** Tocar no ícone com o menu recolhido (tela de toque larga) abre o menu, para as opções caberem. @returns {void} */
export function abrirMenuLateral() {
  if (!matchMedia(TELA_ESTREITA).matches) document.getElementById('lateral')?.classList.add('aberta');
}
