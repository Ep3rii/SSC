/** @import { GrupoDoMenu, TelaDoPainel } from '../tipos-do-painel' */
import { TELA_ESTREITA } from './gaveta-do-menu.js';
import { escaparHtml } from '../../shared/escapar-html.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';
import { estadoDoPainel, perfilDoNivel, usuarioTemPerfil } from '../nucleo/estado-do-painel.js';
import { desenharIcone } from '../nucleo/icones.js';

/** @param {(TelaDoPainel | GrupoDoMenu)[]} itens telas e separadores, na ordem do menu @returns {void} */
export function montarMenu(itens) {
  const permitidos = itens.filter((item) => usuarioTemPerfil(perfilDoNivel(item.nivel)));
  elemento('#menu').innerHTML = permitidos.map((item, posicao) => {
    if ('grupo' in item) return posicao ? `<div class="grupo" role="separator" title="${escaparHtml(item.grupo)}"></div>` : '';
    const nome = escaparHtml(item.nome);
    const ativo = item.id === estadoDoPainel.telaAtual ? 'ativo' : '';
    // aria-current: o leitor de tela diz qual é a tela aberta (antes, só a cor marcava)
    return `<button data-acao="aba" data-id="${item.id}" class="${ativo}" title="${nome}" aria-label="${nome}"${ativo ? ' aria-current="page"' : ''}>${desenharIcone(item.id)}<span class="rotulo">${nome}</span></button>`;
  }).join('');
}

/** Recolhido mostra só os ícones; abre com o mouse em cima (0,3 s), pelo teclado ou tocando no símbolo. @returns {void} */
export function iniciarMenuRecolhivel() {
  const lateral = elemento('#lateral');
  const telaEstreita = matchMedia(TELA_ESTREITA);
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let temporizador;
  const abrir = () => { if (!telaEstreita.matches) lateral.classList.add('aberta'); };
  const fechar = () => {
    clearTimeout(temporizador);
    lateral.classList.remove('aberta');
  };
  lateral.addEventListener('mouseenter', () => {
    clearTimeout(temporizador);
    if (!telaEstreita.matches) temporizador = setTimeout(abrir, 300);
  });
  lateral.addEventListener('mouseleave', fechar);
  lateral.addEventListener('focusin', (evento) => { if (/** @type {HTMLElement} */ (evento.target).matches(':focus-visible')) abrir(); });
  lateral.addEventListener('focusout', (evento) => { if (!lateral.contains(/** @type {Node | null} */ (evento.relatedTarget))) fechar(); });
  elemento('.marca', lateral).addEventListener('click', () => { if (!telaEstreita.matches) lateral.classList.toggle('aberta'); });
}
