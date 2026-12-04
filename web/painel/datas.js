// Campo de data do SSC: troca cada <input type="date"> do painel por um botão com a data por extenso
// que abre um calendário no estilo da Agenda. O <input> original continua no formulário, escondido,
// guardando o valor (AAAA-MM-DD), os limites (min/max), a validação e os eventos "input"/"change".
// Nos filtros (dentro de .ferramentas) o botão ganha setas de dia anterior/seguinte.
// O calendário tem três vistas: dias, meses e anos (clique no mês ou no ano do título).
// Para manter o campo nativo, use o atributo data-nativo.

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const ANOS_POR_PAGINA = 12;
const ANOS_ANTES = 4; // na página de anos, o ano atual/escolhido fica na 2ª linha: 4 antes e 7 depois

const svg = (d, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONE_CAL = svg('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>', 'data-icone');
const ANTERIOR = svg('<path d="m15 6-6 6 6 6"/>');
const PROXIMO = svg('<path d="m9 6 6 6-6 6"/>');
const CHEVRON = svg('<path d="m6 9 6 6 6-6"/>', 'cal-seta');

const pad = (n) => String(n).padStart(2, '0');
const paraIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const deIso = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? new Date(`${iso}T12:00:00`) : null);
const hojeIso = () => paraIso(new Date());
const somarDias = (iso, n) => { const d = deIso(iso) || new Date(); d.setDate(d.getDate() + n); return paraIso(d); };
const ultimoDia = (ano, m) => new Date(ano, m + 1, 0).getDate();
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

function rotulo(iso) {
  const d = deIso(iso);
  if (!d) return { principal: 'Escolher data', curto: 'Escolher data', extra: '' };
  const principal = `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  // versão curta para campos estreitos (ex.: "sex, 04/12/2026")
  const curto = `${DIAS[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  const dif = Math.round((d - deIso(hojeIso())) / 86400000);
  const extra = dif === 0 ? 'hoje' : dif === -1 ? 'ontem' : dif === 1 ? 'amanhã' : '';
  return { principal, curto, extra };
}

const dentroDoLimite = (input, iso) => (!input.min || iso >= input.min) && (!input.max || iso <= input.max);
// mês/ano tem algum dia permitido pelos limites min/max do campo?
const mesPermitido = (input, ano, m) => {
  const ini = `${ano}-${pad(m + 1)}-01`;
  const fim = `${ano}-${pad(m + 1)}-${pad(ultimoDia(ano, m))}`;
  return (!input.max || ini <= input.max) && (!input.min || fim >= input.min);
};
const anoPermitido = (input, ano) => (!input.max || `${ano}-01-01` <= input.max) && (!input.min || `${ano}-12-31` >= input.min);

let aberto = null; // { input, botao, painel, mes, vista, anoInicial, origemAnos }

/** Há um calendário aberto? (a tela não deve ser redesenhada por baixo dele) */
export const calendarioAberto = () => !!aberto;

function atualizarBotao(input) {
  const campo = input._campoData;
  if (!campo) return;
  const { principal, curto, extra } = rotulo(input.value);
  campo.botao.querySelector('.data-longo').textContent = principal;
  // curto = "sex, 04/12/2026"; em campo muito estreito o dia da semana some (CSS)
  const [dia, resto] = curto.includes(', ') ? curto.split(', ') : ['', curto];
  campo.botao.querySelector('.data-curto').innerHTML = dia ? `<span class="data-dia">${dia}, </span>${resto}` : resto;
  const elExtra = campo.botao.querySelector('.data-extra');
  elExtra.textContent = extra;
  elExtra.hidden = !extra;
  // nome acessível = rótulo do campo + valor (ex.: "Data do relatório: sex, 4 de dezembro de 2026, hoje")
  const nome = campo.botao.dataset.rotulo;
  if (nome) campo.botao.setAttribute('aria-label', `${nome}: ${input.value ? principal : 'nenhuma data'}${extra ? `, ${extra}` : ''}`);
  campo.botao.classList.toggle('vazio', !input.value);
  if (input.value) campo.botao.classList.remove('invalido');
  campo.botao.disabled = input.disabled;
  if (campo.antes) {
    campo.antes.disabled = input.disabled || !input.value || !dentroDoLimite(input, somarDias(input.value, -1));
    campo.depois.disabled = input.disabled || !input.value || !dentroDoLimite(input, somarDias(input.value, 1));
  }
}

function definir(input, iso) {
  if (input.value === iso) return;
  input.value = iso;
  atualizarBotao(input);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

// Atalhos em ordem cronológica; os que ficam fora do limite do campo não aparecem
function rodape(input, hoje) {
  const atalhos = [['ontem', 'Ontem', somarDias(hoje, -1)], ['hoje', 'Hoje', hoje], ['amanha', 'Amanhã', somarDias(hoje, 1)]]
    .filter(([, , iso]) => dentroDoLimite(input, iso));
  if (!atalhos.length) return '';
  return `<div class="cal-rodape">${atalhos.map(([chave, texto]) => `<button type="button" class="cal-atalho" data-ir="${chave}">${texto}</button>`).join('')}</div>`;
}

function desenharCalendario() {
  const { input, painel, mes, vista } = aberto;
  const hoje = hojeIso();
  const sel = deIso(input.value);
  const agora = new Date();
  let cabeca;
  let corpo;
  let anuncio;

  if (vista === 'meses') {
    const ano = mes.getFullYear();
    anuncio = `Meses de ${ano}`;
    cabeca = `
      <button type="button" class="cal-nav" data-passo="-12" aria-label="Ano anterior" ${anoPermitido(input, ano - 1) ? '' : 'disabled'}>${ANTERIOR}</button>
      <button type="button" class="cal-titulo" data-vista="anos" aria-label="${ano}, escolher o ano">${ano}${CHEVRON}</button>
      <button type="button" class="cal-nav" data-passo="12" aria-label="Próximo ano" ${anoPermitido(input, ano + 1) ? '' : 'disabled'}>${PROXIMO}</button>`;
    corpo = `<div class="cal-grade-3" role="group" aria-label="Meses de ${ano}">${MESES_CURTOS.map((nome, m) => {
      const escolhido = sel && sel.getFullYear() === ano && sel.getMonth() === m;
      const atual = agora.getFullYear() === ano && agora.getMonth() === m;
      const classes = ['cal-celula', escolhido && 'selecionado', atual && 'hoje'].filter(Boolean).join(' ');
      return `<button type="button" class="${classes}" data-mes-escolhido="${m}" tabindex="-1" aria-pressed="${!!escolhido}"
        aria-label="${MESES[m]} de ${ano}${atual ? ', mês atual' : ''}" ${mesPermitido(input, ano, m) ? '' : 'disabled'}>${nome}</button>`;
    }).join('')}</div>`;
  } else if (vista === 'anos') {
    const primeiro = aberto.anoInicial;
    const ultimo = primeiro + ANOS_POR_PAGINA - 1;
    anuncio = `Anos de ${primeiro} a ${ultimo}`;
    cabeca = `
      <button type="button" class="cal-nav" data-anos="-1" aria-label="Anos anteriores" ${anoPermitido(input, primeiro - 1) ? '' : 'disabled'}>${ANTERIOR}</button>
      <span class="cal-titulo estatico">${primeiro} – ${ultimo}</span>
      <button type="button" class="cal-nav" data-anos="1" aria-label="Próximos anos" ${anoPermitido(input, ultimo + 1) ? '' : 'disabled'}>${PROXIMO}</button>`;
    corpo = `<div class="cal-grade-3" role="group" aria-label="${anuncio}">${Array.from({ length: ANOS_POR_PAGINA }, (_, k) => {
      const ano = primeiro + k;
      const escolhido = sel && sel.getFullYear() === ano;
      const atual = agora.getFullYear() === ano;
      const classes = ['cal-celula', escolhido && 'selecionado', atual && 'hoje'].filter(Boolean).join(' ');
      return `<button type="button" class="${classes}" data-ano-escolhido="${ano}" tabindex="-1" aria-pressed="${!!escolhido}"
        aria-label="${ano}${atual ? ', ano atual' : ''}" ${anoPermitido(input, ano) ? '' : 'disabled'}>${ano}</button>`;
    }).join('')}</div>`;
  } else {
    anuncio = `${MESES[mes.getMonth()]} de ${mes.getFullYear()}`;
    const inicio = new Date(mes);
    inicio.setDate(1 - mes.getDay());
    const celulas = Array.from({ length: 42 }, (_, i) => {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      const iso = paraIso(d);
      const escolhido = iso === input.value;
      const classes = ['cal-dia', d.getMonth() !== mes.getMonth() && 'fora', iso === hoje && 'hoje', escolhido && 'selecionado', d.getDay() === 0 && 'domingo'].filter(Boolean).join(' ');
      return `<button type="button" class="${classes}" data-iso="${iso}" tabindex="-1" aria-pressed="${escolhido}"
        aria-label="${rotulo(iso).principal}${iso === hoje ? ', hoje' : ''}" ${dentroDoLimite(input, iso) ? '' : 'disabled'}>${d.getDate()}</button>`;
    }).join('');
    const ultimoDoMes = `${mes.getFullYear()}-${pad(mes.getMonth() + 1)}-${pad(ultimoDia(mes.getFullYear(), mes.getMonth()))}`;
    const primeiroDoMes = paraIso(mes);
    cabeca = `
      <button type="button" class="cal-nav" data-passo="-1" aria-label="Mês anterior" ${!input.min || primeiroDoMes > input.min ? '' : 'disabled'}>${ANTERIOR}</button>
      <span class="cal-titulos">
        <button type="button" class="cal-titulo" data-vista="meses" aria-label="${MESES[mes.getMonth()]}, escolher o mês">${MESES[mes.getMonth()]}${CHEVRON}</button>
        <button type="button" class="cal-titulo" data-vista="anos" aria-label="${mes.getFullYear()}, escolher o ano">${mes.getFullYear()}${CHEVRON}</button>
      </span>
      <button type="button" class="cal-nav" data-passo="1" aria-label="Próximo mês" ${!input.max || ultimoDoMes < input.max ? '' : 'disabled'}>${PROXIMO}</button>`;
    corpo = `<div class="cal-dias" role="group" aria-label="${anuncio}">${SEMANA.map((s) => `<span class="cal-sem" aria-hidden="true">${s}</span>`).join('')}${celulas}</div>`;
  }
  painel.dataset.vista = vista;
  painel.innerHTML = `<div class="cal-cabeca">${cabeca}</div><span class="sr-only" aria-live="polite">${anuncio}</span>${corpo}${rodape(input, hoje)}`;
  // sempre há um dia alcançável pelo Tab na vista de dias
  if (vista === 'dias') {
    const alvo = painel.querySelector('.cal-dia.selecionado:not(:disabled)') || painel.querySelector('.cal-dia:not(.fora):not(:disabled)');
    if (alvo) alvo.tabIndex = 0;
  }
}

// foca a célula marcada (ou a do mês/ano atual, ou a primeira habilitada) nas vistas de meses/anos
function focarCelula() {
  const cel = aberto.painel.querySelector('.cal-celula.selecionado:not(:disabled)')
    || aberto.painel.querySelector('.cal-celula.hoje:not(:disabled)')
    || aberto.painel.querySelector('.cal-celula:not(:disabled)');
  marcarCelula(cel);
}
// tabindex móvel nas grades de meses/anos: só a célula ativa entra no ciclo do Tab
function marcarCelula(cel) {
  if (!cel) return;
  aberto.painel.querySelectorAll('.cal-celula').forEach((c) => { c.tabIndex = -1; });
  cel.tabIndex = 0;
  cel.focus();
}

// Página de anos centrada: o ano visível fica na 2ª linha, respeitando min/max do campo
function paginaDeAnos(ano) {
  let inicio = ano - ANOS_ANTES;
  const input = aberto.input;
  if (input.max) inicio = Math.min(inicio, Number(input.max.slice(0, 4)) - ANOS_POR_PAGINA + 1);
  if (input.min) inicio = Math.max(inicio, Number(input.min.slice(0, 4)));
  return inicio;
}

// foco ao voltar para os dias: o dia escolhido se estiver no mês visível; senão hoje; senão o 1º dia permitido
function diaParaFocar() {
  const { input, mes } = aberto;
  const noMes = (iso) => iso && iso.slice(0, 7) === paraIso(mes).slice(0, 7) && dentroDoLimite(input, iso);
  if (noMes(input.value)) return input.value;
  if (noMes(hojeIso())) return hojeIso();
  for (let d = 1; d <= ultimoDia(mes.getFullYear(), mes.getMonth()); d += 1) {
    const iso = `${paraIso(mes).slice(0, 8)}${pad(d)}`;
    if (dentroDoLimite(input, iso)) return iso;
  }
  return paraIso(mes);
}

function trocarVista(vista) {
  if (vista === 'anos') {
    aberto.origemAnos = aberto.vista; // de onde veio: dias ou meses
    aberto.anoInicial = paginaDeAnos(aberto.mes.getFullYear());
  }
  aberto.vista = vista;
  desenharCalendario();
  if (vista === 'dias') focarDia(diaParaFocar());
  else focarCelula();
}

function focarDia(iso) {
  if (!aberto) return;
  if (!dentroDoLimite(aberto.input, iso)) return; // fora do min/max: o foco fica onde está
  const d = deIso(iso);
  if (aberto.vista !== 'dias') aberto.vista = 'dias';
  if (d.getMonth() !== aberto.mes.getMonth() || d.getFullYear() !== aberto.mes.getFullYear() || !aberto.painel.querySelector('.cal-dia')) {
    aberto.mes = new Date(d.getFullYear(), d.getMonth(), 1, 12);
    desenharCalendario();
  }
  const alvo = aberto.painel.querySelector(`.cal-dia[data-iso="${iso}"]`);
  if (!alvo || alvo.disabled) return;
  aberto.painel.querySelectorAll('.cal-dia').forEach((b) => { b.tabIndex = -1; });
  alvo.tabIndex = 0;
  alvo.focus();
}

// Abre para baixo se couber (ou se houver mais espaço embaixo); senão para cima. Nunca sai da tela.
function posicionar(botao, painel) {
  const r = botao.getBoundingClientRect();
  const margem = 8;
  const largura = Math.min(20 * remPx(), window.innerWidth - margem * 2);
  painel.style.width = `${largura}px`;
  // dentro de modal, alinha pela direita do botão; nos demais, pela esquerda
  const esquerdaIdeal = botao.closest('.modal-caixa') ? r.right - largura : r.left;
  painel.style.left = `${Math.max(margem, Math.min(esquerdaIdeal, window.innerWidth - largura - margem))}px`;
  painel.style.maxHeight = '';
  const alto = painel.scrollHeight;
  const abaixo = window.innerHeight - r.bottom - margem * 2;
  const acima = r.top - margem * 2;
  if (abaixo >= alto || abaixo >= acima) {
    painel.style.top = `${r.bottom + 6}px`;
    painel.style.bottom = '';
    painel.style.maxHeight = `${Math.max(200, abaixo)}px`;
  } else {
    painel.style.top = '';
    painel.style.bottom = `${window.innerHeight - r.top + 6}px`;
    painel.style.maxHeight = `${Math.max(200, acima)}px`;
  }
}

function fechar({ focar = false } = {}) {
  if (!aberto) return;
  aberto.painel.remove();
  aberto.botao.setAttribute('aria-expanded', 'false');
  if (focar) aberto.botao.focus();
  aberto = null;
  document.dispatchEvent(new Event('ssc:painel-fechado'));
}

function abrir(input) {
  fechar();
  const botao = input._campoData.botao;
  // abre no mês da data escolhida; sem data, no mês de hoje (ou no limite mais próximo)
  let base = deIso(input.value) || new Date();
  if (!input.value && !dentroDoLimite(input, hojeIso())) base = deIso(input.min && hojeIso() < input.min ? input.min : input.max);
  const painel = document.createElement('div');
  painel.className = 'data-painel';
  painel.setAttribute('role', 'dialog');
  painel.setAttribute('aria-label', botao.dataset.rotulo ? `Escolher ${botao.dataset.rotulo.toLowerCase()}` : 'Escolher data');
  document.body.appendChild(painel);
  aberto = { input, botao, painel, mes: new Date(base.getFullYear(), base.getMonth(), 1, 12), vista: 'dias', anoInicial: 0, origemAnos: 'dias' };
  desenharCalendario();
  posicionar(botao, painel);
  botao.setAttribute('aria-expanded', 'true');
  focarDia(diaParaFocar());

  painel.addEventListener('click', (e) => {
    const nav = e.target.closest('.cal-nav');
    if (nav) {
      if (nav.disabled) return;
      const chave = nav.dataset.anos !== undefined ? `[data-anos="${nav.dataset.anos}"]` : `[data-passo="${nav.dataset.passo}"]`;
      if (nav.dataset.anos !== undefined) aberto.anoInicial += Number(nav.dataset.anos) * ANOS_POR_PAGINA;
      else aberto.mes = new Date(aberto.mes.getFullYear(), aberto.mes.getMonth() + Number(nav.dataset.passo), 1, 12);
      desenharCalendario();
      // o botão foi recriado: devolve o foco a ele (ou, se ficou desabilitado, à grade)
      const novo = aberto.painel.querySelector(`.cal-nav${chave}:not(:disabled)`);
      if (novo) novo.focus();
      else if (aberto.vista === 'dias') focarDia(diaParaFocar());
      else focarCelula();
      return;
    }
    const titulo = e.target.closest('.cal-titulo[data-vista]');
    if (titulo) { trocarVista(titulo.dataset.vista); return; }
    const mesEsc = e.target.closest('[data-mes-escolhido]');
    if (mesEsc && !mesEsc.disabled) {
      aberto.mes = new Date(aberto.mes.getFullYear(), Number(mesEsc.dataset.mesEscolhido), 1, 12);
      trocarVista('dias');
      return;
    }
    const anoEsc = e.target.closest('[data-ano-escolhido]');
    if (anoEsc && !anoEsc.disabled) {
      // mantém o mês; volta para a vista de onde veio (do título dos dias -> dias; do título dos meses -> meses)
      let m = aberto.mes.getMonth();
      const ano = Number(anoEsc.dataset.anoEscolhido);
      if (!mesPermitido(input, ano, m)) m = [...Array(12).keys()].find((k) => mesPermitido(input, ano, k)) ?? m;
      aberto.mes = new Date(ano, m, 1, 12);
      trocarVista(aberto.origemAnos === 'meses' ? 'meses' : 'dias');
      return;
    }
    const atalho = e.target.closest('.cal-atalho');
    const dia = e.target.closest('.cal-dia');
    let iso = null;
    if (atalho) iso = { hoje: hojeIso(), ontem: somarDias(hojeIso(), -1), amanha: somarDias(hojeIso(), 1) }[atalho.dataset.ir];
    else if (dia && !dia.disabled) iso = dia.dataset.iso;
    if (!iso) return;
    fechar({ focar: true });
    definir(input, iso);
  });

  painel.addEventListener('keydown', (e) => {
    const atual = document.activeElement?.dataset?.iso;
    const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const passosGrade = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    const celula = document.activeElement?.classList?.contains('cal-celula') ? document.activeElement : null;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      // Esc em meses/anos volta para os dias; nos dias, fecha
      if (aberto.vista !== 'dias') trocarVista('dias'); else fechar({ focar: true });
    } else if (e.key === 'Tab') {
      // Tab circula dentro do calendário (setas, mês, ano, dia, atalhos); Esc é quem fecha
      e.preventDefault();
      const itens = [...aberto.painel.querySelectorAll('button:not(:disabled)')]
        .filter((b) => !(b.classList.contains('cal-dia') || b.classList.contains('cal-celula')) || b.tabIndex === 0 || b === document.activeElement);
      const i = itens.indexOf(document.activeElement);
      itens[(i + (e.shiftKey ? -1 : 1) + itens.length) % itens.length]?.focus();
    } else if (celula && passosGrade[e.key]) {
      e.preventDefault();
      const cels = [...aberto.painel.querySelectorAll('.cal-celula')];
      const alvo = cels[cels.indexOf(celula) + passosGrade[e.key]];
      if (alvo && !alvo.disabled) marcarCelula(alvo);
    } else if (celula) {
      /* demais teclas: comportamento padrão dos botões */
    } else if (atual && passos[e.key]) {
      e.preventDefault();
      focarDia(somarDias(atual, passos[e.key]));
    } else if (atual && (e.key === 'PageUp' || e.key === 'PageDown')) {
      e.preventDefault();
      const d = deIso(atual);
      const alvo = new Date(d.getFullYear(), d.getMonth() + (e.key === 'PageUp' ? -1 : 1), 1, 12);
      alvo.setDate(Math.min(d.getDate(), ultimoDia(alvo.getFullYear(), alvo.getMonth())));
      focarDia(paraIso(alvo));
    } else if (atual && e.key === 'Home') {
      e.preventDefault();
      focarDia(somarDias(atual, -deIso(atual).getDay()));
    } else if (atual && e.key === 'End') {
      e.preventDefault();
      focarDia(somarDias(atual, 6 - deIso(atual).getDay()));
    }
  });
}

function aprimorar(input) {
  if (input._campoData || input.hasAttribute('data-nativo')) return;
  const filtro = !!input.closest('.ferramentas');
  const caixa = document.createElement('span');
  caixa.className = `data-campo${filtro ? ' filtro' : ''}`;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'data-botao';
  botao.setAttribute('aria-haspopup', 'dialog');
  botao.setAttribute('aria-expanded', 'false');
  // rótulo do campo: aria-label do input ou texto do <label> em volta
  const rotuloCampo = input.getAttribute('aria-label') || input.closest('label')?.firstChild?.textContent?.trim() || '';
  if (rotuloCampo) botao.dataset.rotulo = rotuloCampo;
  if (input.id) botao.dataset.para = input.id;
  botao.innerHTML = `${ICONE_CAL}<span class="data-texto"><span class="data-longo"></span><span class="data-curto" aria-hidden="true"></span></span><span class="data-extra" hidden></span>`;

  const campo = { botao };
  if (filtro) {
    campo.antes = Object.assign(document.createElement('button'), { type: 'button', className: 'data-passo', innerHTML: ANTERIOR, title: 'Dia anterior' });
    campo.depois = Object.assign(document.createElement('button'), { type: 'button', className: 'data-passo', innerHTML: PROXIMO, title: 'Próximo dia' });
    campo.antes.setAttribute('aria-label', 'Dia anterior');
    campo.depois.setAttribute('aria-label', 'Próximo dia');
    if (input.id) { campo.antes.dataset.para = `${input.id}:antes`; campo.depois.dataset.para = `${input.id}:depois`; }
    campo.antes.addEventListener('click', () => definir(input, somarDias(input.value || hojeIso(), -1)));
    campo.depois.addEventListener('click', () => definir(input, somarDias(input.value || hojeIso(), 1)));
  }
  input.parentNode.insertBefore(caixa, input);
  // o botão principal vem antes do <input>: assim clicar no texto do <label> abre o calendário
  caixa.append(...(filtro ? [campo.antes, botao, campo.depois] : [botao]), input);
  input.classList.add('data-nativo');
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  input._campoData = campo;
  atualizarBotao(input);

  botao.addEventListener('click', () => (aberto?.input === input ? fechar() : abrir(input)));
  botao.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); abrir(input); } });
  input.addEventListener('change', () => atualizarBotao(input));
  input.addEventListener('invalid', () => botao.classList.add('invalido'));
  input.form?.addEventListener('reset', () => setTimeout(() => atualizarBotao(input)));
}

function aprimorarDentro(raiz) {
  if (raiz.matches?.('input[type="date"]')) aprimorar(raiz);
  else raiz.querySelectorAll?.('input[type="date"]').forEach(aprimorar);
}

export function iniciarCamposData(raiz = document.body) {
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
