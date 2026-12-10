// Menu do usuário: Claro, Escuro ou Automático (segue o Windows). Vale só para este computador.
import { escolherModoDoPainel, modoDoPainel } from '../../shared/modo-claro-escuro.js';
import { registrarAcoes } from '../nucleo/acoes-de-clique.js';

/** @returns {void} */
function marcarEscolha() {
  const atual = modoDoPainel();
  document.querySelectorAll('.escolha-de-tema [data-modo]').forEach((botao) => {
    botao.setAttribute('aria-checked', String(/** @type {HTMLElement} */ (botao).dataset.modo === atual));
  });
}

/** Aplica a escolha guardada antes de desenhar o painel (inclusive o login). @returns {void} */
export function iniciarEscolhaDeTema() {
  escolherModoDoPainel(modoDoPainel());
  marcarEscolha();
  registrarAcoes({
    tema: ({ modo }) => {
      escolherModoDoPainel(modo ?? 'automatico');
      marcarEscolha();
    },
  });
}
