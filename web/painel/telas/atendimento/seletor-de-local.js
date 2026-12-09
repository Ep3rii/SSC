import { escaparHtml } from '../../../shared/escapar-html.js';
import { estadoDoPainel, localDesteComputador, profissionaisDoConsultorio } from '../../nucleo/estado-do-painel.js';
import { desenharIcone } from '../../nucleo/icones.js';

/** @param {'guiche' | 'consultorio'} tipo @param {string} titulo @param {string} dica @returns {string} */
function grupoDeLocais(tipo, titulo, dica) {
  const locais = estadoDoPainel.locais.filter((local) => local.tipo === tipo && local.ativo);
  if (!locais.length) return '';
  const botoes = locais.map((local) => {
    const detalhe = tipo === 'guiche' ? 'Recepção' : (profissionaisDoConsultorio(local.id) || local.profissional || 'Consultório');
    const atual = local.id === estadoDoPainel.localId;
    return `<button type="button" class="opcao-local ${atual ? 'atual' : ''}" data-acao="escolherLocal" data-id="${local.id}" ${atual ? 'aria-current="true"' : ''}>
          ${desenharIcone(tipo === 'guiche' ? 'guiche' : 'locais')}
          <span><strong>${escaparHtml(local.nome)}</strong><small>${escaparHtml(detalhe)}</small></span>
        </button>`;
  }).join('');
  return `<div class="grupo-local">
      <div class="grupo-titulo">${titulo}<span>${dica}</span></div>
      <div class="opcoes-local">${botoes}</div>
    </div>`;
}

/** @returns {string} guichês e consultórios ativos, para escolher o local deste computador */
export function opcoesDeLocal() {
  return grupoDeLocais('guiche', 'Guichês', 'chamam as senhas do totem') + grupoDeLocais('consultorio', 'Consultórios', 'chamam as senhas emitidas no painel');
}

/** @returns {string} botão com o local atual, que abre a lista de locais */
export function seletorDeLocal() {
  const local = localDesteComputador();
  return `<div class="seletor-local">
    <button type="button" class="seletor-botao" id="btn-local" aria-haspopup="true" aria-expanded="false" title="Trocar o local deste computador">
      ${desenharIcone(local?.tipo === 'guiche' ? 'guiche' : 'locais')}
      <span>${local ? escaparHtml(local.nome) : 'Escolher meu local'}</span>
      ${desenharIcone('abaixo')}
    </button>
    <div class="seletor-menu oculto" id="menu-local">${opcoesDeLocal()}</div>
  </div>`;
}

/** @param {boolean} abrir @returns {void} */
function alternarMenuDeLocal(abrir) {
  const botao = document.getElementById('btn-local');
  const menu = document.getElementById('menu-local');
  if (!botao || !menu) return;
  menu.classList.toggle('oculto', !abrir);
  botao.setAttribute('aria-expanded', String(abrir));
  if (abrir) /** @type {HTMLElement | null} */ (menu.querySelector('.opcao-local.atual, .opcao-local'))?.focus();
  else document.dispatchEvent(new Event('ssc:painel-fechado'));
}

/** @type {Record<string, (opcoes: HTMLElement[], posicao: number) => HTMLElement | undefined>} */
const DESTINO_DA_TECLA = {
  ArrowDown: (opcoes, posicao) => opcoes[Math.min(opcoes.length - 1, posicao + 1)],
  ArrowRight: (opcoes, posicao) => opcoes[Math.min(opcoes.length - 1, posicao + 1)],
  ArrowUp: (opcoes, posicao) => opcoes[Math.max(0, posicao - 1)],
  ArrowLeft: (opcoes, posicao) => opcoes[Math.max(0, posicao - 1)],
  Home: (opcoes) => opcoes[0],
  End: (opcoes) => opcoes[opcoes.length - 1],
};

/** @param {KeyboardEvent} evento @param {HTMLElement} menu @param {HTMLElement} botao @returns {void} */
function navegarNoMenuDeLocal(evento, menu, botao) {
  if (evento.key === 'Escape' || evento.key === 'Tab') {
    evento.preventDefault();
    evento.stopPropagation();
    alternarMenuDeLocal(false);
    botao.focus();
    return;
  }
  if (!DESTINO_DA_TECLA[evento.key]) return;
  evento.preventDefault();
  const opcoes = /** @type {HTMLElement[]} */ ([...menu.querySelectorAll('.opcao-local')]);
  DESTINO_DA_TECLA[evento.key](opcoes, opcoes.indexOf(/** @type {HTMLElement} */ (document.activeElement)))?.focus();
}

/** O menu é recriado a cada redesenho da tela: liga os eventos de novo. @returns {void} */
export function ligarSeletorDeLocal() {
  const botao = document.getElementById('btn-local');
  const menu = document.getElementById('menu-local');
  if (!botao || !menu) return;
  botao.addEventListener('click', () => alternarMenuDeLocal(menu.classList.contains('oculto')));
  botao.addEventListener('keydown', (evento) => {
    if (evento.key !== 'ArrowDown') return;
    evento.preventDefault();
    alternarMenuDeLocal(true);
  });
  menu.addEventListener('keydown', (evento) => navegarNoMenuDeLocal(evento, menu, botao));
}

/** Clicar fora fecha o menu de local. @returns {void} */
export function iniciarFechamentoDoMenuDeLocal() {
  document.addEventListener('click', (evento) => {
    const menu = document.getElementById('menu-local');
    const dentro = /** @type {HTMLElement} */ (evento.target).closest('.seletor-local');
    if (menu && !menu.classList.contains('oculto') && !dentro) alternarMenuDeLocal(false);
  });
}
