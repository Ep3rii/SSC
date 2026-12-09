// Troca cada <select> do painel por um botão que abre um painel de opções em cartões.
// O <select> original continua no formulário, escondido, guardando o valor, a validação (required)
// e o evento "change": o resto do código não muda. Para manter o <select> nativo, use data-nativo.
import { abrirSeletor, fecharSeletor, seletorAtual } from './painel-do-seletor.js';

const SETA = '<svg class="seletor-seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
/** @type {WeakMap<HTMLSelectElement, HTMLButtonElement>} */
const botoesDosCampos = new WeakMap();

/** @param {HTMLSelectElement} campo @returns {void} */
function atualizarBotao(campo) {
  const botao = botoesDosCampos.get(campo);
  if (!botao) return;
  const opcao = campo.options[campo.selectedIndex];
  const texto = opcao ? (opcao.textContent ?? '').trim() : '';
  const vazio = !opcao || opcao.value === '';
  /** @type {HTMLElement} */ (botao.querySelector('.seletor-texto')).textContent = texto || 'Selecione…';
  // nome acessível = rótulo do campo + valor (ex.: "Ano: 2026")
  if (botao.dataset.rotulo) botao.setAttribute('aria-label', `${botao.dataset.rotulo}: ${vazio ? 'nenhum selecionado' : texto}`);
  botao.classList.toggle('vazio', vazio);
  botao.disabled = campo.disabled;
  if (!vazio) botao.classList.remove('invalido');
}

/** @param {HTMLSelectElement} campo @returns {HTMLButtonElement} */
function criarBotao(campo) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'seletor-botao-campo';
  botao.setAttribute('aria-haspopup', 'listbox');
  botao.setAttribute('aria-expanded', 'false');
  // rótulo do campo: aria-label do select ou texto do <label> em volta
  const rotulo = campo.getAttribute('aria-label') || campo.closest('label')?.firstChild?.textContent?.trim() || '';
  if (rotulo) botao.dataset.rotulo = rotulo;
  if (campo.id) botao.dataset.para = campo.id;
  botao.innerHTML = `<span class="seletor-texto"></span>${SETA}`;
  const abrir = () => abrirSeletor(campo, botao, () => atualizarBotao(campo));
  botao.addEventListener('click', () => (seletorAtual()?.campo === campo ? fecharSeletor() : abrir()));
  botao.addEventListener('keydown', (evento) => {
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return;
    evento.preventDefault();
    abrir();
  });
  return botao;
}

/** @param {HTMLSelectElement} campo @returns {void} */
function aprimorarCampo(campo) {
  if (botoesDosCampos.has(campo) || campo.multiple || campo.hasAttribute('data-nativo')) return;
  const caixa = document.createElement('span');
  caixa.className = 'seletor-campo';
  const botao = criarBotao(campo);
  campo.parentNode?.insertBefore(caixa, campo);
  // o botão vem antes do <select>: clicar no texto do <label> abre o seletor
  caixa.append(botao, campo);
  campo.classList.add('seletor-nativo');
  campo.tabIndex = -1;
  campo.setAttribute('aria-hidden', 'true');
  botoesDosCampos.set(campo, botao);
  atualizarBotao(campo);
  campo.addEventListener('change', () => atualizarBotao(campo));
  campo.addEventListener('invalid', () => botao.classList.add('invalido'));
  campo.form?.addEventListener('reset', () => setTimeout(() => atualizarBotao(campo)));
}

/** @param {Element} raiz @returns {void} */
function aprimorarDentro(raiz) {
  if (raiz instanceof HTMLSelectElement) aprimorarCampo(raiz);
  else raiz.querySelectorAll('select').forEach(aprimorarCampo);
}

/** Aprimora os seletores atuais e os que forem desenhados depois. @param {HTMLElement} [raiz] @returns {void} */
export function iniciarSeletoresDeOpcoes(raiz = document.body) {
  aprimorarDentro(raiz);
  new MutationObserver((mudancas) => {
    mudancas.flatMap(({ addedNodes }) => [...addedNodes]).filter((no) => no instanceof Element).forEach((no) => aprimorarDentro(/** @type {Element} */ (no)));
  }).observe(raiz, { childList: true, subtree: true });
  document.addEventListener('mousedown', (evento) => {
    const seletor = seletorAtual();
    const alvo = /** @type {Node} */ (evento.target);
    if (seletor && !seletor.painel.contains(alvo) && !seletor.botao.contains(alvo)) fecharSeletor();
  });
  window.addEventListener('resize', () => fecharSeletor());
  document.addEventListener('scroll', (evento) => {
    const seletor = seletorAtual();
    if (seletor && !seletor.painel.contains(/** @type {Node} */ (evento.target))) fecharSeletor();
  }, true);
}
