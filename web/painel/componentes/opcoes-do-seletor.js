import { escaparHtml } from '../../shared/escapar-html.js';

const MARCA_DE_ESCOLHA = '<svg class="seletor-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
let contadorDeGrupos = 0;

/** @param {HTMLOptionElement} opcao @returns {string} */
function botaoDaOpcao(opcao) {
  const marcaHoje = opcao.dataset.marca === 'hoje';
  const classes = ['seletor-opcao', opcao.selected && 'atual', opcao.value === '' && 'nula', marcaHoje && 'hoje'].filter(Boolean).join(' ');
  const detalhe = opcao.dataset.detalhe ? `<small>${escaparHtml(opcao.dataset.detalhe)}</small>` : '';
  return `
    <button type="button" class="${classes}" role="option"
      aria-selected="${opcao.selected}" data-indice="${opcao.index}" ${opcao.disabled ? 'disabled' : ''}${marcaHoje ? ' aria-description="atual"' : ''}>
      <span>${escaparHtml(opcao.textContent?.trim())}${detalhe}</span>${MARCA_DE_ESCOLHA}
    </button>`;
}

/** @param {HTMLOptGroupElement} grupo @param {(opcao: HTMLOptionElement) => boolean} mostrar @returns {string} */
function blocoDoGrupo(grupo, mostrar) {
  const opcoes = [...grupo.children].filter((filho) => filho instanceof HTMLOptionElement && mostrar(filho));
  if (!opcoes.length) return '';
  contadorDeGrupos += 1;
  const titulo = `<div class="seletor-grupo-titulo" id="sg-${contadorDeGrupos}">${escaparHtml(grupo.label)}</div>`;
  return `<div class="seletor-grupo" role="group" aria-labelledby="sg-${contadorDeGrupos}">${titulo}<div class="seletor-grade">${opcoes.map((opcao) => botaoDaOpcao(/** @type {HTMLOptionElement} */ (opcao))).join('')}</div></div>`;
}

/**
 * Cartões das opções do <select>, respeitando os <optgroup>.
 * @param {HTMLSelectElement} campo
 * @returns {string}
 */
export function montarOpcoesDoSeletor(campo) {
  // num campo obrigatório, a opção vazia ("Selecione…") é só o texto inicial do botão
  /** @param {HTMLOptionElement} opcao */
  const mostrar = (opcao) => !(campo.required && opcao.value === '');
  /** @type {string[]} */
  const blocos = [];
  /** @type {string[]} */
  let soltas = [];
  const fecharSoltas = () => {
    if (soltas.length) blocos.push(`<div class="seletor-grade">${soltas.join('')}</div>`);
    soltas = [];
  };
  for (const filho of campo.children) {
    if (filho instanceof HTMLOptGroupElement) {
      fecharSoltas();
      blocos.push(blocoDoGrupo(filho, mostrar));
    } else if (filho instanceof HTMLOptionElement && mostrar(filho)) soltas.push(botaoDaOpcao(filho));
  }
  fecharSoltas();
  return blocos.join('');
}
