import { montarOpcoesDoSeletor } from './opcoes-do-seletor.js';
import { focarVizinho, posicionarPainelFlutuante, tamanhoDoRem } from './posicionar-painel.js';

const OPCOES_PARA_GRADE_COMPACTA = 8;
const TEXTO_CURTO = 10;
const ESPERA_DA_BUSCA_MS = 600;

/** @typedef {{ campo: HTMLSelectElement, botao: HTMLElement, painel: HTMLElement, aoEscolher: () => void }} SeletorAberto */

/** @type {SeletorAberto | null} */
let aberto = null;

/** @returns {boolean} a tela não deve ser redesenhada por baixo dele */
export const seletorAberto = () => Boolean(aberto);
/** @returns {SeletorAberto | null} */
export const seletorAtual = () => aberto;

/** @param {{ focar?: boolean }} [opcoes] @returns {void} */
export function fecharSeletor({ focar = false } = {}) {
  if (!aberto) return;
  const { botao, painel } = aberto;
  painel.remove();
  botao.setAttribute('aria-expanded', 'false');
  aberto = null;
  if (focar) botao.focus();
  document.dispatchEvent(new Event('ssc:painel-fechado'));
}

/** @param {HTMLElement} botao @param {HTMLElement} painel @returns {void} */
function posicionarSeletor(botao, painel) {
  const limites = botao.getBoundingClientRect();
  const rem = tamanhoDoRem();
  const minimo = (painel.classList.contains('compacto') ? 17 : 16) * rem;
  let largura = Math.min(Math.max(limites.width, minimo), Math.min(35 * rem, window.innerWidth - 16));
  let esquerda = limites.left;
  // no calendário da Agenda ocupa a largura do cartão, centralizado sobre os dias, sem cobrir a tabela do dia
  const cartao = botao.closest('.calendario');
  if (cartao) {
    const area = cartao.getBoundingClientRect();
    largura = Math.max(Math.min(area.width - 16, 26 * rem), Math.min(largura, area.width - 16));
    esquerda = area.left + (area.width - largura) / 2;
  }
  posicionarPainelFlutuante(limites, painel, { largura, esquerda, alturaMinima: 160, alturaParaAbrirEmbaixo: Math.min(painel.scrollHeight, 280) });
}

/** Muitas opções curtas (ex.: horários) ficam numa grade com várias colunas. @param {HTMLSelectElement} campo @param {HTMLElement} painel @returns {void} */
function escolherFormatoDaGrade(campo, painel) {
  const opcoes = [...campo.options];
  const curtas = opcoes.length > OPCOES_PARA_GRADE_COMPACTA && opcoes.every((opcao) => (opcao.textContent ?? '').trim().length <= TEXTO_CURTO && !opcao.dataset.detalhe);
  if (curtas) painel.classList.add('compacto');
  // meses e anos: 3 colunas, iguais às do calendário
  if (campo.dataset.tipo === 'ano' || campo.dataset.tipo === 'mes') painel.classList.add('compacto', 'anos');
  if (!painel.classList.contains('compacto')) return;
  // a coluna mínima cabe o maior rótulo com folga ("Fevereiro" não encosta na borda)
  const maior = Math.max(...opcoes.map((opcao) => (opcao.textContent ?? '').trim().length));
  painel.style.setProperty('--coluna-min', `calc(${maior}ch + 1.6rem)`);
}

/** @param {SeletorAberto} seletor @param {MouseEvent} evento @returns {void} */
function escolherPeloClique({ campo, aoEscolher }, evento) {
  const opcao = /** @type {HTMLButtonElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('.seletor-opcao'));
  if (!opcao || opcao.disabled) return;
  const indice = Number(opcao.dataset.indice);
  const mudou = campo.selectedIndex !== indice;
  campo.selectedIndex = indice;
  aoEscolher();
  fecharSeletor({ focar: true });
  if (mudou) campo.dispatchEvent(new Event('change', { bubbles: true }));
}

/** @param {string} texto @returns {string} sem acentos e minúsculo */
const paraBusca = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');

/** @type {Record<string, (opcoes: HTMLElement[]) => void>} */
const TECLAS_DE_NAVEGACAO = {
  ArrowDown: (opcoes) => focarVizinhoSemVoltar(opcoes, 1),
  ArrowRight: (opcoes) => focarVizinhoSemVoltar(opcoes, 1),
  ArrowUp: (opcoes) => focarVizinhoSemVoltar(opcoes, -1),
  ArrowLeft: (opcoes) => focarVizinhoSemVoltar(opcoes, -1),
  Home: (opcoes) => opcoes[0]?.focus(),
  End: (opcoes) => opcoes[opcoes.length - 1]?.focus(),
};

/** @param {HTMLElement[]} opcoes @param {number} passo @returns {void} */
function focarVizinhoSemVoltar(opcoes, passo) {
  const posicao = opcoes.indexOf(/** @type {HTMLElement} */ (document.activeElement));
  opcoes[Math.min(opcoes.length - 1, Math.max(0, posicao + passo))]?.focus();
}

/** @param {KeyboardEvent} evento @returns {boolean} */
const digitouLetra = (evento) => evento.key.length === 1 && evento.key !== ' ' && !evento.ctrlKey && !evento.metaKey && !evento.altKey;

/** Letras digitadas em sequência levam à primeira opção que começa com elas. @returns {(evento: KeyboardEvent, opcoes: HTMLElement[]) => void} */
function criarBuscaPorLetras() {
  const busca = { texto: '', temporizador: /** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined) };
  return (evento, opcoes) => {
    clearTimeout(busca.temporizador);
    busca.texto += paraBusca(evento.key);
    busca.temporizador = setTimeout(() => { busca.texto = ''; }, ESPERA_DA_BUSCA_MS);
    const alvo = opcoes.find((opcao) => paraBusca((opcao.textContent ?? '').trim()).startsWith(busca.texto));
    if (!alvo) return;
    evento.preventDefault();
    alvo.focus();
  };
}

/** @param {HTMLElement} painel @returns {(evento: KeyboardEvent) => void} */
function criarTecladoDoSeletor(painel) {
  const buscarPorLetras = criarBuscaPorLetras();
  return (evento) => {
    const opcoes = /** @type {HTMLElement[]} */ ([...painel.querySelectorAll('.seletor-opcao:not(:disabled)')]);
    if (digitouLetra(evento)) return buscarPorLetras(evento, opcoes);
    if (evento.key === 'Escape') evento.stopPropagation();
    if (evento.key === 'Escape' || evento.key === 'Tab') return fecharSeletor({ focar: true });
    if (!TECLAS_DE_NAVEGACAO[evento.key]) return undefined;
    evento.preventDefault();
    return TECLAS_DE_NAVEGACAO[evento.key](opcoes);
  };
}

/** @param {HTMLSelectElement} campo @param {HTMLElement} botao @param {() => void} aoEscolher @returns {void} */
export function abrirSeletor(campo, botao, aoEscolher) {
  fecharSeletor();
  const painel = document.createElement('div');
  painel.className = 'seletor-painel';
  painel.setAttribute('role', 'listbox');
  painel.id = `lista-${campo.id || campo.name || 'seletor'}`;
  if (botao.dataset.rotulo) painel.setAttribute('aria-label', botao.dataset.rotulo);
  botao.setAttribute('aria-controls', painel.id);
  painel.innerHTML = montarOpcoesDoSeletor(campo);
  escolherFormatoDaGrade(campo, painel);
  document.body.appendChild(painel);
  posicionarSeletor(botao, painel);
  botao.setAttribute('aria-expanded', 'true');
  aberto = { campo, botao, painel, aoEscolher };
  const inicial = /** @type {HTMLElement | null} */ (painel.querySelector('.seletor-opcao.atual:not(:disabled)') || painel.querySelector('.seletor-opcao:not(:disabled)'));
  inicial?.focus({ preventScroll: true });
  inicial?.scrollIntoView({ block: 'nearest' });
  const seletor = aberto;
  painel.addEventListener('click', (evento) => escolherPeloClique(seletor, evento));
  painel.addEventListener('keydown', criarTecladoDoSeletor(painel));
}

export { focarVizinho };
