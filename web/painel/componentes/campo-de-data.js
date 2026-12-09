// Troca cada <input type="date"> do painel por um botão com a data por extenso que abre um calendário.
// O <input> original continua no formulário, escondido, com o valor (AAAA-MM-DD), os limites (min/max),
// a validação e os eventos "input"/"change". Nos filtros (dentro de .ferramentas) ganha setas de dia.
// Para manter o campo nativo, use o atributo data-nativo.
import { dentroDoLimite, hojeEmIso, rotuloDaData, somarDias } from './datas-iso.js';
import { abrirCalendario, calendarioAtual, fecharCalendario } from './calendario-do-campo.js';
import { ICONE_DO_CALENDARIO, SETA_ANTERIOR, SETA_PROXIMA } from './vistas-do-calendario.js';

/** @typedef {{ botao: HTMLButtonElement, antes?: HTMLButtonElement, depois?: HTMLButtonElement }} PartesDoCampo */
/** @type {WeakMap<HTMLInputElement, PartesDoCampo>} */
const camposAprimorados = new WeakMap();

/** @param {HTMLElement} botao @param {string} classe @returns {HTMLElement} */
const parte = (botao, classe) => /** @type {HTMLElement} */ (botao.querySelector(classe));

/** @param {HTMLInputElement} campo @param {PartesDoCampo} partes @returns {void} */
function atualizarSetasDeDia(campo, { antes, depois }) {
  /** @param {number} dias */
  const bloqueada = (dias) => campo.disabled || !campo.value || !dentroDoLimite(campo, somarDias(campo.value, dias));
  if (antes) antes.disabled = bloqueada(-1);
  if (depois) depois.disabled = bloqueada(1);
}

/**
 * Nome acessível = rótulo do campo + valor (ex.: "Data do relatório: sex, 4 de dezembro de 2026, hoje").
 * @param {HTMLButtonElement} botao
 * @param {string} valor
 * @returns {void}
 */
function atualizarNomeAcessivel(botao, valor) {
  if (!botao.dataset.rotulo) return;
  const { principal, extra } = rotuloDaData(valor);
  botao.setAttribute('aria-label', `${botao.dataset.rotulo}: ${valor ? principal : 'nenhuma data'}${extra ? `, ${extra}` : ''}`);
}

/** @param {HTMLInputElement} campo @returns {void} */
function atualizarBotao(campo) {
  const partes = camposAprimorados.get(campo);
  if (!partes) return;
  const { botao } = partes;
  const { principal, curto, extra } = rotuloDaData(campo.value);
  parte(botao, '.data-longo').textContent = principal;
  // em campo muito estreito o dia da semana some (CSS)
  const [dia, resto] = curto.includes(', ') ? curto.split(', ') : ['', curto];
  parte(botao, '.data-curto').innerHTML = dia ? `<span class="data-dia">${dia}, </span>${resto}` : resto;
  const selo = parte(botao, '.data-extra');
  selo.textContent = extra;
  selo.hidden = !extra;
  atualizarNomeAcessivel(botao, campo.value);
  botao.classList.toggle('vazio', !campo.value);
  if (campo.value) botao.classList.remove('invalido');
  botao.disabled = campo.disabled;
  atualizarSetasDeDia(campo, partes);
}

/** @param {HTMLInputElement} campo @param {string} iso @returns {void} */
function definirData(campo, iso) {
  if (campo.value === iso) return;
  campo.value = iso;
  atualizarBotao(campo);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  campo.dispatchEvent(new Event('change', { bubbles: true }));
}

/** @param {HTMLInputElement} campo @param {number} dias @param {string} rotulo @param {string} seta @returns {HTMLButtonElement} */
function criarSetaDeDia(campo, dias, rotulo, seta) {
  const botao = Object.assign(document.createElement('button'), { type: 'button', className: 'data-passo', innerHTML: seta, title: rotulo });
  botao.setAttribute('aria-label', rotulo);
  if (campo.id) botao.dataset.para = `${campo.id}:${dias < 0 ? 'antes' : 'depois'}`;
  botao.addEventListener('click', () => definirData(campo, somarDias(campo.value || hojeEmIso(), dias)));
  return botao;
}

/** @param {HTMLInputElement} campo @returns {HTMLButtonElement} */
function criarBotaoPrincipal(campo) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'data-botao';
  botao.setAttribute('aria-haspopup', 'dialog');
  botao.setAttribute('aria-expanded', 'false');
  // rótulo do campo: aria-label do input ou texto do <label> em volta
  const rotulo = campo.getAttribute('aria-label') || campo.closest('label')?.firstChild?.textContent?.trim() || '';
  if (rotulo) botao.dataset.rotulo = rotulo;
  if (campo.id) botao.dataset.para = campo.id;
  botao.innerHTML = `${ICONE_DO_CALENDARIO}<span class="data-texto"><span class="data-longo"></span><span class="data-curto" aria-hidden="true"></span></span><span class="data-extra" hidden></span>`;
  botao.addEventListener('click', () => (calendarioAtual()?.campo === campo ? fecharCalendario() : abrirCalendario(campo, botao, (iso) => definirData(campo, iso))));
  botao.addEventListener('keydown', (evento) => {
    if (evento.key !== 'ArrowDown') return;
    evento.preventDefault();
    abrirCalendario(campo, botao, (iso) => definirData(campo, iso));
  });
  return botao;
}

/** @param {HTMLInputElement} campo @returns {void} */
function aprimorarCampo(campo) {
  if (camposAprimorados.has(campo) || campo.hasAttribute('data-nativo')) return;
  const filtro = Boolean(campo.closest('.ferramentas'));
  const caixa = document.createElement('span');
  caixa.className = `data-campo${filtro ? ' filtro' : ''}`;
  const botao = criarBotaoPrincipal(campo);
  /** @type {PartesDoCampo} */
  const partes = filtro ? { botao, antes: criarSetaDeDia(campo, -1, 'Dia anterior', SETA_ANTERIOR), depois: criarSetaDeDia(campo, 1, 'Próximo dia', SETA_PROXIMA) } : { botao };
  campo.parentNode?.insertBefore(caixa, campo);
  // o botão vem antes do <input>: clicar no texto do <label> abre o calendário
  caixa.append(...(partes.antes && partes.depois ? [partes.antes, botao, partes.depois] : [botao]), campo);
  campo.classList.add('data-nativo');
  campo.tabIndex = -1;
  campo.setAttribute('aria-hidden', 'true');
  camposAprimorados.set(campo, partes);
  atualizarBotao(campo);
  campo.addEventListener('change', () => atualizarBotao(campo));
  campo.addEventListener('invalid', () => botao.classList.add('invalido'));
  campo.form?.addEventListener('reset', () => setTimeout(() => atualizarBotao(campo)));
}

/** @param {Element} raiz @returns {void} */
function aprimorarDentro(raiz) {
  if (raiz.matches('input[type="date"]')) aprimorarCampo(/** @type {HTMLInputElement} */ (raiz));
  else raiz.querySelectorAll('input[type="date"]').forEach((campo) => aprimorarCampo(/** @type {HTMLInputElement} */ (campo)));
}

/** Aprimora os campos atuais e os que forem desenhados depois. @param {HTMLElement} [raiz] @returns {void} */
export function iniciarCamposDeData(raiz = document.body) {
  aprimorarDentro(raiz);
  new MutationObserver((mudancas) => {
    mudancas.flatMap(({ addedNodes }) => [...addedNodes]).filter((no) => no instanceof Element).forEach((no) => aprimorarDentro(/** @type {Element} */ (no)));
  }).observe(raiz, { childList: true, subtree: true });
  document.addEventListener('mousedown', (evento) => {
    const calendario = calendarioAtual();
    const alvo = /** @type {Node} */ (evento.target);
    if (calendario && !calendario.painel.contains(alvo) && !calendario.botao.contains(alvo)) fecharCalendario();
  });
  window.addEventListener('resize', () => fecharCalendario());
  document.addEventListener('scroll', (evento) => {
    const calendario = calendarioAtual();
    if (calendario && !calendario.painel.contains(/** @type {Node} */ (evento.target))) fecharCalendario();
  }, true);
}
