// Atalhos de teclado do Atendimento: a recepção chama e finaliza sem tirar a mão do teclado. Uma letra só, sem Ctrl,
// fora de campos de texto e sem janela aberta; cada atalho só clica no botão que está na tela, então valem as mesmas
// regras (botão desligado, trava do Rechamar, confirmações, clique duplo ignorado).

/** A letra e o botão da tela que ela aperta. */
const ATALHOS = {
  p: '.painel-atual [data-acao="proxima"]',
  r: '.painel-atual [data-acao="rechamar"]',
  e: '.painel-atual [data-acao="encaminhar"]',
  i: '.painel-atual [data-acao="status"][data-status="em_atendimento"]',
  a: '.painel-atual [data-acao="status"][data-status="ausente"]',
  f: '.painel-atual [data-acao="status"][data-status="finalizada"]',
};

/** O que cada atalho faz, na ordem em que aparece na dica da tela. */
const DESCRICOES = { p: 'chama a próxima', r: 'rechama', e: 'encaminha', i: 'inicia o atendimento', a: 'ausente', f: 'finaliza' };

/** @param {EventTarget | null} alvo @returns {boolean} */
const digitando = (alvo) => alvo instanceof HTMLElement && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName));

/**
 * @param {KeyboardEvent} evento @returns {HTMLButtonElement | null} o botão que a tecla aperta, se ele está na tela e ligado
 */
function botaoDoAtalho(evento) {
  if (evento.ctrlKey || evento.altKey || evento.metaKey || evento.repeat || digitando(evento.target)) return null;
  const seletor = ATALHOS[/** @type {keyof typeof ATALHOS} */ (evento.key.toLowerCase())];
  const botao = seletor ? /** @type {HTMLButtonElement | null} */ (document.querySelector(seletor)) : null;
  return botao && !botao.disabled ? botao : null;
}

/** @param {{ ativo: () => boolean }} condicoes ativo: Atendimento aberto, com conexão, sem janela nem tela bloqueada @returns {void} */
export function ligarAtalhosDoAtendimento({ ativo }) {
  document.addEventListener('keydown', (evento) => {
    if (!ativo()) return;
    const botao = botaoDoAtalho(evento);
    if (!botao) return;
    evento.preventDefault();
    botao.click();
  });
}

/** A dica abaixo dos botões: só os atalhos dos botões que estão na tela. @param {HTMLElement | ParentNode} area @returns {string} */
export function dicaDosAtalhos(area) {
  const presentes = Object.entries(ATALHOS).filter(([, seletor]) => area.querySelector(seletor));
  if (!presentes.length) return '';
  const itens = presentes.map(([tecla]) => `<span><kbd>${tecla.toUpperCase()}</kbd> ${DESCRICOES[/** @type {keyof typeof DESCRICOES} */ (tecla)]}</span>`);
  return `<p class="atalhos-do-atendimento">Teclado: ${itens.join('')}</p>`;
}
