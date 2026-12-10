// O "i" dos Relatórios: um botão que mostra como o número é calculado. Abre ao passar o mouse, ou ao tocar/clicar
// (o iPhone não dá foco a botão tocado, por isso a classe "aberto" e não :focus); fecha com outro toque, fora dele
// ou com Esc. Perto da borda da tela, o balão se alinha para dentro em vez de sair dela.

const LARGURA_DO_BALAO_PX = 260;
let ligado = false;

/** @param {HTMLElement} icone @returns {void} */
function alinhar(icone) {
  const { left, right } = icone.getBoundingClientRect();
  const metade = LARGURA_DO_BALAO_PX / 2;
  icone.dataset.lado = left < metade ? 'esquerda' : (window.innerWidth - right < metade ? 'direita' : 'centro');
}

/** @param {HTMLElement | null} [manter] o que fica aberto @returns {void} */
function fecharOutros(manter = null) {
  document.querySelectorAll('.info.aberto').forEach((icone) => {
    if (icone === manter) return;
    icone.classList.remove('aberto');
    icone.setAttribute('aria-expanded', 'false');
  });
}

/** Uma vez por página: a delegação vale para os ícones de cada redesenho. @returns {void} */
export function ligarIconesDeInformacao() {
  if (ligado) return;
  ligado = true;
  document.addEventListener('mouseover', (evento) => {
    const icone = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest?.('.info'));
    if (icone) alinhar(icone);
  });
  document.addEventListener('click', (evento) => {
    const icone = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('.info'));
    fecharOutros(icone);
    if (!icone) return;
    alinhar(icone);
    const aberto = icone.classList.toggle('aberto');
    icone.setAttribute('aria-expanded', String(aberto));
  });
  document.addEventListener('keydown', (evento) => { if (evento.key === 'Escape') fecharOutros(); });
}
