// Seletor do SSC: troca cada <select> do painel por um botão que abre um painel de opções em cartões
// (mesmo padrão do seletor "Meu local"). O <select> original continua no formulário, escondido,
// guardando o valor, a validação (required) e o evento "change" — o resto do código não muda.
// Para manter um <select> nativo, use o atributo data-nativo.

const CHEVRON = '<svg class="seletor-seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK = '<svg class="seletor-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let aberto = null; // { select, botao, painel }

function textoSelecionado(select) {
  const op = select.options[select.selectedIndex];
  return op ? op.textContent.trim() : '';
}

function atualizarBotao(select) {
  const botao = select._seletorBotao;
  if (!botao) return;
  const op = select.options[select.selectedIndex];
  const vazio = !op || op.value === '';
  botao.querySelector('.seletor-texto').textContent = textoSelecionado(select) || 'Selecione…';
  botao.classList.toggle('vazio', vazio);
  botao.disabled = select.disabled;
  if (!vazio) botao.classList.remove('invalido');
}

function montarOpcoes(select) {
  const opcao = (op) => `
    <button type="button" class="seletor-opcao ${op.selected ? 'atual' : ''} ${op.value === '' ? 'nula' : ''}" role="option"
      aria-selected="${op.selected}" data-indice="${op.index}" ${op.disabled ? 'disabled' : ''}>
      <span>${esc(op.textContent.trim())}${op.dataset.detalhe ? `<small>${esc(op.dataset.detalhe)}</small>` : ''}</span>${CHECK}
    </button>`;
  const partes = [];
  let soltas = [];
  const fecharSoltas = () => { if (soltas.length) partes.push(`<div class="seletor-grade">${soltas.join('')}</div>`); soltas = []; };
  for (const filho of select.children) {
    if (filho.tagName === 'OPTGROUP') {
      fecharSoltas();
      const ops = [...filho.children].filter((o) => o.tagName === 'OPTION' && !(select.required && o.value === ''));
      if (!ops.length) continue;
      partes.push(`<div class="seletor-grupo"><div class="seletor-grupo-titulo">${esc(filho.label)}</div><div class="seletor-grade">${ops.map(opcao).join('')}</div></div>`);
    } else if (filho.tagName === 'OPTION' && !(select.required && filho.value === '')) {
      // num campo obrigatório, a opção vazia ("Selecione…") é só o texto inicial do botão
      soltas.push(opcao(filho));
    }
  }
  fecharSoltas();
  return partes.join('');
}

function posicionar(botao, painel) {
  const r = botao.getBoundingClientRect();
  const margem = 8;
  const minimo = painel.classList.contains('compacto') ? 380 : 260;
  const largura = Math.min(Math.max(r.width, minimo), Math.min(560, window.innerWidth - margem * 2));
  painel.style.width = `${largura}px`;
  painel.style.left = `${Math.max(margem, Math.min(r.left, window.innerWidth - largura - margem))}px`;
  const abaixo = window.innerHeight - r.bottom - margem * 2;
  const acima = r.top - margem * 2;
  const alturaConteudo = painel.scrollHeight;
  if (abaixo >= Math.min(alturaConteudo, 280) || abaixo >= acima) {
    painel.style.top = `${r.bottom + 6}px`;
    painel.style.bottom = '';
    painel.style.maxHeight = `${Math.max(160, abaixo)}px`;
  } else {
    painel.style.top = '';
    painel.style.bottom = `${window.innerHeight - r.top + 6}px`;
    painel.style.maxHeight = `${Math.max(160, acima)}px`;
  }
}

function fechar({ focar = false } = {}) {
  if (!aberto) return;
  const { botao, painel } = aberto;
  painel.remove();
  botao.setAttribute('aria-expanded', 'false');
  aberto = null;
  if (focar) botao.focus();
}

function abrir(select) {
  fechar();
  const botao = select._seletorBotao;
  const painel = document.createElement('div');
  painel.className = 'seletor-painel';
  painel.setAttribute('role', 'listbox');
  painel.innerHTML = montarOpcoes(select);
  // muitas opções curtas (ex.: horários): grade compacta com várias colunas
  const ops = [...select.options];
  if (ops.length > 8 && ops.every((o) => o.textContent.trim().length <= 10 && !o.dataset.detalhe)) painel.classList.add('compacto');
  document.body.appendChild(painel);
  posicionar(botao, painel);
  botao.setAttribute('aria-expanded', 'true');
  aberto = { select, botao, painel };
  const atual = painel.querySelector('.seletor-opcao.atual:not(:disabled)') || painel.querySelector('.seletor-opcao:not(:disabled)');
  atual?.focus({ preventScroll: true });
  atual?.scrollIntoView({ block: 'nearest' });

  painel.addEventListener('click', (e) => {
    const b = e.target.closest('.seletor-opcao');
    if (!b || b.disabled) return;
    const indice = Number(b.dataset.indice);
    const mudou = select.selectedIndex !== indice;
    select.selectedIndex = indice;
    atualizarBotao(select);
    fechar({ focar: true });
    if (mudou) select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  painel.addEventListener('keydown', (e) => {
    const ops = [...painel.querySelectorAll('.seletor-opcao:not(:disabled)')];
    const i = ops.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar({ focar: true }); }
    else if (e.key === 'Tab') fechar({ focar: true });
    else if (['ArrowDown', 'ArrowRight'].includes(e.key)) { e.preventDefault(); ops[Math.min(ops.length - 1, i + 1)]?.focus(); }
    else if (['ArrowUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); ops[Math.max(0, i - 1)]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); ops[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); ops[ops.length - 1]?.focus(); }
  });
}

function aprimorar(select) {
  if (select._seletorBotao || select.multiple || select.hasAttribute('data-nativo')) return;
  const caixa = document.createElement('span');
  caixa.className = 'seletor-campo';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'seletor-botao-campo';
  botao.setAttribute('aria-haspopup', 'listbox');
  botao.setAttribute('aria-expanded', 'false');
  if (select.getAttribute('aria-label')) botao.setAttribute('aria-label', select.getAttribute('aria-label'));
  if (select.id) botao.dataset.para = select.id;
  botao.innerHTML = `<span class="seletor-texto"></span>${CHEVRON}`;
  select.parentNode.insertBefore(caixa, select);
  // o botão vem antes do <select>: assim clicar no texto do <label> abre o seletor
  caixa.append(botao, select);
  select.classList.add('seletor-nativo');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select._seletorBotao = botao;
  atualizarBotao(select);

  botao.addEventListener('click', () => (aberto?.select === select ? fechar() : abrir(select)));
  botao.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); abrir(select); }
  });
  select.addEventListener('change', () => atualizarBotao(select));
  select.addEventListener('invalid', () => botao.classList.add('invalido'));
  select.form?.addEventListener('reset', () => setTimeout(() => atualizarBotao(select)));
}

function aprimorarDentro(raiz) {
  if (raiz.tagName === 'SELECT') aprimorar(raiz);
  else raiz.querySelectorAll?.('select').forEach(aprimorar);
}

export function iniciarSeletores(raiz = document.body) {
  aprimorarDentro(raiz);
  new MutationObserver((mudancas) => {
    for (const m of mudancas) for (const n of m.addedNodes) if (n.nodeType === 1) aprimorarDentro(n);
  }).observe(raiz, { childList: true, subtree: true });

  document.addEventListener('mousedown', (e) => {
    if (aberto && !aberto.painel.contains(e.target) && !aberto.botao.contains(e.target)) fechar();
  });
  window.addEventListener('resize', () => fechar());
  document.addEventListener('scroll', (e) => { if (aberto && !aberto.painel.contains(e.target)) fechar(); }, true);
}
