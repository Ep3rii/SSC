// Painel (PC): agenda, emissão de senhas para consultório, chamadas e administração
import { api, esc, avisar, token, hojeISO, hora, dataBR, minutosDesde, selo } from '/shared/util.js';
import { iniciarSeletores, seletorAberto } from '/painel/seletor.js';
import { iniciarCamposData, calendarioAberto } from '/painel/datas.js';
import { aoMudarInstalacao, instalarApp, enderecoSeguro } from '/shared/pwa.js';
import { iniciarInatividade, pararInatividade, bloquearTela, telaBloqueada, definirLimite } from '/painel/inatividade.js';

const $ = (s) => document.querySelector(s);
const NIVEL = { atendente: 1, gerente: 2, admin: 3 };
const ROTULO_PERFIL = { admin: 'Administrador', gerente: 'Gerente', atendente: 'Atendente' };

const estado = {
  usuario: null,
  config: {},
  locais: [],
  // atalhos do app instalado abrem uma aba direto (/painel/?aba=agenda)
  aba: new URLSearchParams(location.search).get('aba') || localStorage.getItem('ssc_aba') || 'atendimento',
  localId: Number(localStorage.getItem('ssc_local')) || null,
  dataAgenda: hojeISO(),
  dataSenhas: hojeISO(),
  filtroFila: '',
  dataRelatorio: hojeISO(),
  online: true,
  profissionais: [],
  filtroProf: '',
};

// Ícones de traço do menu (24x24, cor herdada)
const ICONES = {
  atendimento: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  agenda: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  emitir: '<path d="M4 7.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V10a2 2 0 0 0 0 4v2.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V14a2 2 0 0 0 0-4Z"/><path d="M12 9.5v5M9.5 12h5"/>',
  senhas: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  relatorios: '<path d="M5 20v-6M12 20V5M19 20v-9"/>',
  locais: '<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17M14.5 12.5h.01"/>',
  usuarios: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 4.6a3.5 3.5 0 0 1 0 6.8M21 20a6 6 0 0 0-3.5-5.5"/>',
  config: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>',
  auditoria: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.6 7.5 9.5 4.3-.9 7.5-4.9 7.5-9.5V6Z"/><path d="m9 12 2 2 4-4"/>',
  profissionais: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5a7 7 0 0 1 14 0M12 14.5v4M10 16.5h4"/>',
  guiche: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/>',
  abaixo: '<path d="m6 9 6 6 6-6"/>',
  anterior: '<path d="m15 6-6 6 6 6"/>',
  proximo: '<path d="m9 6 6 6-6 6"/>',
};
const icone = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[id]}</svg>`;

const ABAS = [
  { grupo: 'Operação' },
  { id: 'atendimento', nome: 'Atendimento', nivel: 1, render: renderAtendimento, aoVivo: true },
  { id: 'agenda', nome: 'Agenda', nivel: 1, render: renderAgenda, aoVivo: true },
  { id: 'emitir', nome: 'Emitir senha', nivel: 1, render: renderEmitir },
  { id: 'senhas', nome: 'Senhas do dia', nivel: 1, render: renderSenhas, aoVivo: true },
  { grupo: 'Gestão', nivel: 2 },
  { id: 'relatorios', nome: 'Relatórios', nivel: 2, render: renderRelatorios },
  { id: 'profissionais', nome: 'Profissionais', nivel: 2, render: renderProfissionais },
  { id: 'locais', nome: 'Guichês e consultórios', nivel: 2, render: renderLocais },
  { id: 'usuarios', nome: 'Usuários', nivel: 2, render: renderUsuarios },
  { grupo: 'Sistema', nivel: 3 },
  { id: 'config', nome: 'Configurações', nivel: 3, render: renderConfig },
  { id: 'auditoria', nome: 'Auditoria', nivel: 3, render: renderAuditoria },
];

const pode = (perfil) => NIVEL[estado.usuario?.perfil] >= NIVEL[perfil];
const conteudo = $('#conteudo');

// ===================== utilidades de UI =====================
function tratarErro(e) {
  if (e.codigo === 'INATIVIDADE') { bloquearTela({ avisarServidor: false }); return; }
  if (e.status === 401 && telaBloqueada()) return; // atualização que chegou depois do bloqueio
  if (e.status === 401) { sairLocal(); avisar(e.message, 'erro'); return; }
  if (e.codigo === 'TROCAR_SENHA') { trocaDeSenhaObrigatoria(); return; }
  avisar(e.message || 'Erro inesperado.', 'erro');
}

async function executar(fn) {
  try { await fn(); } catch (e) { tratarErro(e); }
}

let aoConfirmarModal = null;
let modalObrigatorio = false;
let focoAntesDoModal = null;
let chaveAntesDoModal = null;
const modalAberto = () => !$('#modal').classList.contains('oculto');
const FOCAVEIS = 'button:not(:disabled), [href], input:not([type=hidden]):not(:disabled):not(.data-nativo):not(.seletor-nativo), select:not(:disabled):not(.seletor-nativo), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

function abrirModal({ titulo, corpo, ok = 'Salvar', aoConfirmar, largo = false, obrigatorio = false }) {
  if (!modalAberto()) { focoAntesDoModal = document.activeElement; chaveAntesDoModal = chaveDoFoco(); }
  modalObrigatorio = obrigatorio;
  $('#modal-form [data-acao="fecharModal"]').classList.toggle('oculto', obrigatorio);
  $('#modal-form').classList.toggle('largo', largo);
  $('#modal-titulo').textContent = titulo;
  $('#modal-corpo').innerHTML = corpo;
  $('#modal-ok').textContent = ok;
  aoConfirmarModal = aoConfirmar;
  $('#modal').classList.remove('oculto');
  // os seletores e campos de data são trocados por botões logo após a inserção: foca depois disso
  queueMicrotask(() => $('#modal-corpo').querySelector('input:not([type=hidden]):not([readonly]):not(.data-nativo):not([type=checkbox]), .seletor-botao-campo, .data-botao, textarea')?.focus());
}
function fecharModal({ forcar = false } = {}) {
  if (!modalAberto() || (modalObrigatorio && !forcar)) return;
  modalObrigatorio = false;
  $('#modal').classList.add('oculto');
  aoConfirmarModal = null;
  const voltar = focoAntesDoModal;
  focoAntesDoModal = null;
  if (voltar?.isConnected) voltar.focus();
  document.dispatchEvent(new Event('ssc:painel-fechado'));
}
// Tab preso dentro do modal
$('#modal').addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const itens = [...$('#modal-form').querySelectorAll(FOCAVEIS)].filter((el) => el.offsetParent !== null);
  if (!itens.length) return;
  const [primeiro, ultimo] = [itens[0], itens[itens.length - 1]];
  if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
  else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
});
$('#modal-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!aoConfirmarModal) return;
  const dados = Object.fromEntries(new FormData(ev.target));
  ev.target.querySelectorAll('input[type=checkbox]').forEach((c) => { dados[c.name] = c.checked; });
  const botao = $('#modal-ok');
  botao.disabled = true;
  try {
    await aoConfirmarModal(dados);
    fecharModal();
  } catch (e) {
    tratarErro(e);
  } finally {
    botao.disabled = false;
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || seletorAberto() || calendarioAberto() || document.querySelector('.data-painel, .seletor-painel')) return;
  fecharModal();
});

function confirmar(msg) { return window.confirm(msg); }

const opcoesConsultorio = (selecionado, { qualquer = false } = {}) => [
  qualquer ? '<option value="">Qualquer consultório</option>' : '<option value="">— não definido —</option>',
  ...estado.locais.filter((l) => l.tipo === 'consultorio' && l.ativo).map((l) =>
    `<option value="${l.id}" data-detalhe="${esc(estado.profissionais.filter((p) => p.ativo && p.consultorio_id === l.id).map((p) => p.nome).join(', ') || l.profissional || '')}" ${Number(selecionado) === l.id ? 'selected' : ''}>${esc(l.nome)}</option>`),
].join('');

const localAtual = () => estado.locais.find((l) => l.id === estado.localId && l.ativo) || null;

// ===================== login / sessão =====================
async function iniciar() {
  try { estado.config = await api('/config'); } catch { /* servidor fora */ }
  if (estado.config.nome_clinica) $('#login-clinica').textContent = estado.config.nome_clinica;
  // primeira instalação: explica, de forma oficial, como entrar (a senha em si nunca é enviada pela rede)
  if (estado.config.primeiro_acesso) {
    $('#primeiro-acesso').classList.remove('oculto');
    $('#form-login [name=usuario]').value = 'admin';
    $('#form-login [name=senha]').focus();
  }
  if (token.get()) {
    try {
      estado.usuario = await api('/auth/me');
      return entrar();
    } catch {
      token.limpar();
    }
  }
  $('#tela-login').classList.remove('oculto');
}

$('#form-login').addEventListener('submit', (ev) => {
  ev.preventDefault();
  executar(async () => {
    const dados = Object.fromEntries(new FormData(ev.target));
    const r = await api('/auth/login', { metodo: 'POST', corpo: dados });
    token.set(r.token);
    estado.usuario = r.usuario;
    ev.target.reset();
    entrar();
  });
});

async function entrar() {
  $('#tela-login').classList.add('oculto');
  $('#tela-app').classList.remove('oculto');
  $('#usuario-nome').textContent = estado.usuario.nome;
  $('#usuario-perfil').textContent = ROTULO_PERFIL[estado.usuario.perfil];
  const partes = estado.usuario.nome.trim().split(/\s+/);
  $('#usuario-iniciais').textContent = ((partes[0]?.[0] || '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
  $('#app-clinica').textContent = estado.config.nome_clinica || '';
  $('#topo-clinica').textContent = estado.config.nome_clinica || '';
  $('#topo-iniciais').textContent = $('#usuario-iniciais').textContent;
  iniciarInatividade({
    minutos: estado.config.inatividade_min,
    usuario: () => estado.usuario,
    // nada de dados de pacientes à vista: fecha janelas e painéis abertos (a tela fica coberta e inerte)
    aoBloquear: () => {
      fecharModal({ forcar: true });
      document.querySelectorAll('.seletor-painel, .data-painel').forEach((p) => p.remove());
    },
    aoDesbloquear: (r) => { estado.usuario = r.usuario; entrar(); },
    aoTrocarUsuario: () => sairLocal(),
  });
  if (estado.usuario.trocar_senha) { trocaDeSenhaObrigatoria(); return; }
  await Promise.all([carregarLocais(), carregarProfissionais()]);
  if (!ABAS.some((a) => a.id === estado.aba && pode(nivelNome(a.nivel)))) estado.aba = 'atendimento';
  montarMenu();
  renderizar();
  conectarSocket();
  avisoDeRede();
}

const nivelNome = (n) => Object.keys(NIVEL).find((k) => NIVEL[k] === (n || 1));

// ---------- senhas ----------
const REGRA_SENHA = 'Mínimo de 8 caracteres, com letras e números. Não use seu nome, seu usuário nem senhas óbvias.';
// o campo (oculto) de usuário ajuda gerenciadores de senha e leitores de tela
const camposNovaSenha = () => `
  <input type="text" name="_usuario" value="${esc(estado.usuario?.usuario || '')}" autocomplete="username" hidden>
  <label>Nova senha <input name="nova" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></label>
  <label>Repita a nova senha <input name="confirmacao" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></label>
  <p class="dica">${REGRA_SENHA}</p>`;
async function salvarNovaSenha(d) {
  if (d.nova !== d.confirmacao) throw new Error('As duas senhas novas não são iguais.');
  await api('/auth/trocar-senha', { metodo: 'POST', corpo: { atual: d.atual, nova: d.nova } });
}

// Primeiro acesso (ou senha redefinida por outra pessoa): só continua depois de criar a própria senha
function trocaDeSenhaObrigatoria() {
  if (modalObrigatorio) return;
  abrirModal({
    titulo: 'Crie a sua senha',
    ok: 'Salvar e continuar',
    obrigatorio: true,
    corpo: `
      <p>${estado.usuario?.usuario === 'admin' ? 'Este é o primeiro acesso com a senha inicial.' : 'A sua senha foi definida por outra pessoa.'}
      Por segurança, crie agora uma senha que só você conheça.</p>
      <label>Senha atual <input name="atual" type="password" required autocomplete="current-password"></label>
      ${camposNovaSenha()}
      <button type="button" class="btn link" data-acao="sair">Sair sem trocar</button>`,
    aoConfirmar: async (d) => {
      await salvarNovaSenha(d);
      estado.usuario.trocar_senha = false;
      fecharModal({ forcar: true });
      avisar('Senha criada. Bem-vindo(a)!', 'ok');
      entrar();
    },
  });
}

// O IP do servidor mudou: o administrador precisa corrigir o endereço nos aparelhos
async function avisoDeRede() {
  const faixa = $('#faixa-rede');
  const r = pode('admin') && !telaBloqueada() ? await api('/admin/rede').catch(() => null) : null;
  faixa.classList.toggle('oculto', !r?.alerta);
  if (!r?.alerta) return;
  const base = `${r.protocolo}://${r.alerta.atual}:${r.porta}`;
  faixa.innerHTML = `<p><strong>O IP deste servidor mudou</strong> de ${esc(r.alerta.anterior)} para ${esc(r.alerta.atual)}. Corrija o endereço nos aparelhos:
    TV <code>${esc(base)}/tv</code>, totem <code>${esc(base)}/totem</code> e outros computadores <code>${esc(base)}/painel</code>.</p>
    <button class="btn pequeno secundario" data-acao="redeCiente">Já atualizei os aparelhos</button>`;
}

function sairLocal() {
  $('#faixa-rede').classList.add('oculto');
  pararInatividade();
  token.limpar();
  estado.usuario = null;
  $('#tela-app').classList.add('oculto');
  $('#tela-login').classList.remove('oculto');
  fecharModal();
}

async function carregarLocais() {
  estado.locais = await api(`/locais${pode('gerente') ? '?todos=1' : ''}`);
}

async function carregarProfissionais() {
  estado.profissionais = await api(`/profissionais${pode('gerente') ? '?todos=1' : ''}`);
}

function montarMenu() {
  $('#menu').innerHTML = ABAS.filter((a) => pode(nivelNome(a.nivel))).map((a, i) => (a.grupo
    ? (i ? `<div class="grupo" role="separator" title="${esc(a.grupo)}"></div>` : '')
    : `<button data-acao="aba" data-id="${a.id}" class="${a.id === estado.aba ? 'ativo' : ''}" title="${esc(a.nome)}" aria-label="${esc(a.nome)}">${icone(a.id)}<span class="rotulo">${esc(a.nome)}</span></button>`)).join('');
}

// Menu lateral recolhido: abre após 0,3 s com o mouse em cima, ou na hora ao navegar pelo teclado / tocar no símbolo
// Em telas estreitas (até 800 px) o menu vira uma gaveta, aberta pelo botão da barra do topo.
(function menuLateral() {
  const lateral = $('#lateral');
  const estreito = matchMedia('(max-width: 800px)');
  let timer;
  const abrir = () => { if (!estreito.matches) lateral.classList.add('aberta'); };
  const fechar = () => { clearTimeout(timer); lateral.classList.remove('aberta'); };
  lateral.addEventListener('mouseenter', () => { clearTimeout(timer); if (!estreito.matches) timer = setTimeout(abrir, 300); });
  lateral.addEventListener('mouseleave', fechar);
  lateral.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) abrir(); });
  lateral.addEventListener('focusout', (e) => { if (!lateral.contains(e.relatedTarget)) fechar(); });
  lateral.querySelector('.marca').addEventListener('click', () => { if (!estreito.matches) lateral.classList.toggle('aberta'); });

  // gaveta
  const botao = $('#btn-menu');
  const fundo = $('#fundo-gaveta');
  const gavetaAberta = () => lateral.classList.contains('gaveta');
  function abrirGaveta() {
    lateral.classList.add('gaveta');
    fundo.hidden = false;
    botao.setAttribute('aria-expanded', 'true');
    (lateral.querySelector('.menu button.ativo') || lateral.querySelector('.menu button'))?.focus();
  }
  function fecharGaveta({ focar = false } = {}) {
    if (!gavetaAberta()) return;
    lateral.classList.remove('gaveta');
    fundo.hidden = true;
    botao.setAttribute('aria-expanded', 'false');
    if (focar) botao.focus();
  }
  botao.addEventListener('click', () => (gavetaAberta() ? fecharGaveta() : abrirGaveta()));
  fundo.addEventListener('click', () => fecharGaveta());
  $('#fechar-gaveta').addEventListener('click', () => fecharGaveta({ focar: true }));
  // escolher uma tela (ou Trocar senha / Sair / Instalar app) fecha a gaveta
  lateral.addEventListener('click', (e) => { if (estreito.matches && e.target.closest('.menu button, .acoes-usuario button, #btn-app')) fecharGaveta(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gavetaAberta()) { e.stopPropagation(); fecharGaveta({ focar: true }); } }, true);
  // Tab não escapa da gaveta aberta
  lateral.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !gavetaAberta()) return;
    const itens = [...lateral.querySelectorAll('button:not([hidden]):not(:disabled)')].filter((b) => b.offsetParent);
    const [primeiro, ultimo] = [itens[0], itens[itens.length - 1]];
    if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
  });
  estreito.addEventListener('change', () => fecharGaveta());
}());

// Chave para reencontrar o elemento focado depois de redesenhar a tela
function chaveDoFoco() {
  const el = document.activeElement;
  if (!el || el === document.body || !conteudo.contains(el)) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  if (el.dataset.para) return `[data-para="${CSS.escape(el.dataset.para)}"]`;
  if (el.dataset.acao) {
    const extra = ['id', 'data', 'status', 'delta'].filter((k) => el.dataset[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
    return `[data-acao="${CSS.escape(el.dataset.acao)}"]${extra}`;
  }
  return null;
}

// Os redesenhos entram em fila: um render da aba anterior que ainda esteja carregando
// nunca escreve por cima do da aba nova (o último pedido é sempre o último a escrever).
let filaRender = Promise.resolve();
function renderizar() {
  filaRender = filaRender.then(fazerRender, fazerRender);
  return filaRender;
}

async function fazerRender() {
  const aba = ABAS.find((a) => a.id === estado.aba);
  estado.renderPendente = false;
  const foco = chaveDoFoco() || (document.activeElement === document.body ? chaveAntesDoModal : null);
  // campo de texto focado (ex.: busca): guarda a posição do cursor
  const el = document.activeElement;
  const cursor = el && conteudo.contains(el) && typeof el.selectionStart === 'number' ? [el.selectionStart, el.selectionEnd] : null;
  try {
    await aba.render();
    if (foco && (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected)) {
      const alvo = conteudo.querySelector(foco);
      alvo?.focus({ preventScroll: true });
      if (alvo && cursor && typeof alvo.setSelectionRange === 'function') alvo.setSelectionRange(cursor[0], cursor[1]);
    }
    if (!modalAberto()) chaveAntesDoModal = null;
  } catch (e) {
    tratarErro(e);
  }
}

// Algo aberto por cima da tela (seletor, calendário, seletor de local, janela)? Então a atualização espera.
const algoAberto = () => seletorAberto() || calendarioAberto() || modalAberto()
  || (document.getElementById('menu-local') && !document.getElementById('menu-local').classList.contains('oculto'));

function atualizarAoVivo() {
  if (telaBloqueada()) return;
  if (algoAberto()) { estado.renderPendente = true; return; }
  renderizar();
}
let botaoPressionado = false;
document.addEventListener('pointerdown', () => { botaoPressionado = true; }, true);
document.addEventListener('pointerup', () => { setTimeout(() => { botaoPressionado = false; }, 0); }, true);
function renderPendenteQuandoLivre() {
  if (!estado.renderPendente || !estado.usuario) return;
  // espera o clique em andamento terminar (o painel fecha no mousedown; o clique só acontece no mouseup)
  if (algoAberto() || botaoPressionado) { setTimeout(renderPendenteQuandoLivre, 150); return; }
  renderizar();
}
document.addEventListener('ssc:painel-fechado', () => setTimeout(renderPendenteQuandoLivre, 300));

// ===================== app instalado (PWA) =====================
// Em HTTPS: "Instalar app" abre o convite do navegador. Em HTTP na rede: leva ao HTTPS da clínica.
(function botaoApp() {
  const botao = $('#btn-app');
  let seguro = null;
  enderecoSeguro().then((url) => { seguro = url; atualizar(); });
  let estadoAtual = { seguro: false, instalado: false, podeInstalar: false };
  function atualizar(estado = estadoAtual) {
    estadoAtual = estado;
    const mostrar = !estado.instalado && (estado.podeInstalar || (!estado.seguro && !!seguro));
    botao.hidden = !mostrar;
    botao.title = estado.podeInstalar ? 'Instalar o SSC como aplicativo neste computador' : 'Usar o SSC como aplicativo (requer o HTTPS da clínica)';
  }
  aoMudarInstalacao(atualizar);
  botao.addEventListener('click', async () => {
    if (estadoAtual.podeInstalar) {
      if (await instalarApp()) avisar('App instalado.', 'ok');
    } else {
      window.open('/certificado/', '_blank', 'noopener');
    }
  });
}());

// ===================== tempo real =====================
let socket;
let timerRender;
function conectarSocket() {
  if (socket) return;
  socket = io();
  const status = $('#status-conexao');
  const marcar = (online) => {
    estado.online = online;
    status.classList.toggle('off', !online);
    status.title = online ? 'Conectado ao servidor' : 'Sem conexão com o servidor';
    const el = document.getElementById('conexao-header');
    if (el) el.outerHTML = conexaoHtml();
  };
  socket.on('connect', () => marcar(true));
  socket.on('disconnect', () => marcar(false));
  socket.on('atualizacao', ({ fila } = {}) => {
    if (fila === 'agenda') carregarProfissionais().catch(() => {});
    const aba = ABAS.find((a) => a.id === estado.aba);
    if (!aba?.aoVivo || !estado.usuario || telaBloqueada()) return;
    clearTimeout(timerRender);
    timerRender = setTimeout(atualizarAoVivo, 250);
  });
  socket.on('rede', () => avisoDeRede());
  socket.on('config', async () => { estado.config = await api('/config'); definirLimite(estado.config.inatividade_min); $('#app-clinica').textContent = estado.config.nome_clinica; $('#topo-clinica').textContent = estado.config.nome_clinica; });
}

// Atualiza tempos de espera periodicamente
setInterval(() => { if (estado.usuario && estado.aba === 'atendimento') atualizarAoVivo(); }, 30000);

// ===================== ATENDIMENTO =====================
const tipoSenha = (s) => (s.prioridade ? 'preferencial' : s.agendamento_id ? 'agendada' : 'normal');
const ROTULO_TIPO = { normal: 'Normal', preferencial: 'Preferencial', agendada: 'Agendada' };
const minutosEntre = (a, b) => Math.max(0, Math.round((new Date(b.replace(' ', 'T')) - new Date(a.replace(' ', 'T'))) / 60000));

// Seletor "Meu local": botão com o local atual que abre um painel com guichês e consultórios
function opcoesLocal() {
  const grupo = (tipo, titulo, dica) => {
    const locais = estado.locais.filter((l) => l.tipo === tipo && l.ativo);
    if (!locais.length) return '';
    return `<div class="grupo-local">
      <div class="grupo-titulo">${titulo}<span>${dica}</span></div>
      <div class="opcoes-local">${locais.map((l) => {
        const profs = estado.profissionais.filter((p) => p.ativo && p.consultorio_id === l.id).map((p) => p.nome);
        const detalhe = tipo === 'guiche' ? 'Recepção' : (profs.join(', ') || l.profissional || 'Consultório');
        return `<button type="button" class="opcao-local ${l.id === estado.localId ? 'atual' : ''}" data-acao="escolherLocal" data-id="${l.id}" ${l.id === estado.localId ? 'aria-current="true"' : ''}>
          ${icone(tipo === 'guiche' ? 'guiche' : 'locais')}
          <span><strong>${esc(l.nome)}</strong><small>${esc(detalhe)}</small></span>
        </button>`;
      }).join('')}</div>
    </div>`;
  };
  return grupo('guiche', 'Guichês', 'chamam as senhas do totem') + grupo('consultorio', 'Consultórios', 'chamam as senhas emitidas no painel');
}

function seletorLocal() {
  const local = localAtual();
  return `<div class="seletor-local">
    <button type="button" class="seletor-botao" id="btn-local" aria-haspopup="true" aria-expanded="false" title="Trocar o local deste computador">
      ${icone(local?.tipo === 'guiche' ? 'guiche' : 'locais')}
      <span>${local ? esc(local.nome) : 'Escolher meu local'}</span>
      ${icone('abaixo')}
    </button>
    <div class="seletor-menu oculto" id="menu-local">${opcoesLocal()}</div>
  </div>`;
}

const conexaoHtml = () => `<span class="conexao-tv ${estado.online ? '' : 'off'}" id="conexao-header"><i class="ponto"></i>${estado.online ? 'Conectado' : 'Sem conexão'}</span>`;

async function renderAtendimento() {
  const local = localAtual();
  if (!local) {
    conteudo.innerHTML = `
      <div class="cabecalho"><div><h1>Atendimento</h1><div class="subtitulo">${conexaoHtml()}</div></div></div>
      <section class="cartao escolha-local">
        <h2>Em qual local você está atendendo?</h2>
        <p class="dica escolha-dica">A escolha fica salva neste computador. Para trocar depois, clique no nome do local no topo da tela.</p>
        ${opcoesLocal() || '<p class="vazio-msg">Nenhum guichê ou consultório ativo. Cadastre em "Guichês e consultórios".</p>'}
      </section>`;
    ligarSeletorLocal();
    return;
  }

  const fila = local.tipo === 'guiche' ? 'recepcao' : 'consultorio';
  const [senhas, agenda] = await Promise.all([
    api(`/senhas?fila=${fila}`),
    api(`/agendamentos?data=${hojeISO()}`),
  ]);
  const atual = senhas.find((s) => s.local_id === local.id && ['chamada', 'em_atendimento'].includes(s.status));
  let aguardando = senhas.filter((s) => s.status === 'aguardando');
  let outras = 0;
  if (fila === 'consultorio') {
    const minhas = aguardando.filter((s) => !s.consultorio_id || s.consultorio_id === local.id);
    outras = aguardando.length - minhas.length;
    aguardando = minhas;
  }
  const doLocal = senhas.filter((s) => s.local_id === local.id && s.chamada_em);
  const atendidos = doLocal.filter((s) => s.status === 'finalizada').length;
  const esperaMedia = doLocal.length
    ? Math.round(doLocal.reduce((t, s) => t + minutosEntre(s.criada_em, s.chamada_em), 0) / doLocal.length)
    : null;
  const agendados = agenda
    .filter((a) => ['agendado', 'chegou'].includes(a.status))
    .filter((a) => fila === 'recepcao' || !a.consultorio_id || a.consultorio_id === local.id);
  const proxima = aguardando[0];

  const blocoAtual = atual ? `
      <div class="topo-atual">
        <h2>${atual.status === 'chamada' ? `Chamada${atual.vezes_chamada > 1 ? ` (${atual.vezes_chamada}x)` : ''}` : 'Em atendimento'}</h2>
        <span class="cronometro"><i class="ponto"></i><span id="cronometro" data-desde="${esc(atual.chamada_em)}">00:00</span></span>
      </div>
      <div class="codigo-gigante">${esc(atual.codigo)}</div>
      ${atual.paciente ? `<div class="paciente-atual">${esc(atual.paciente)}</div>` : ''}
      <div class="detalhes-atual">
        <div><span>Tipo</span><strong>${ROTULO_TIPO[tipoSenha(atual)]}</strong></div>
        <div><span>Chegada</span><strong>${hora(atual.criada_em)}</strong></div>
        <div><span>Espera</span><strong>${minutosEntre(atual.criada_em, atual.chamada_em)} min</strong></div>
      </div>` : `
      <div class="topo-atual"><h2>Em atendimento</h2></div>
      <div class="vazio-atual"><strong>Nenhuma senha</strong>${esc(local.nome)} está livre.</div>`;

  const b = {
    rechamar: `<button class="btn claro" data-acao="rechamar" data-id="${atual?.id}">Rechamar</button>`,
    finalizar: (largo) => `<button class="btn claro${largo ? ' largo' : ''}" data-acao="status" data-status="finalizada" data-id="${atual?.id}">Finalizar</button>`,
    iniciar: `<button class="btn claro" data-acao="status" data-status="em_atendimento" data-id="${atual?.id}">Iniciar atendimento</button>`,
    encaminhar: `<button class="btn claro largo" data-acao="encaminhar" data-id="${atual?.id}">Encaminhar ao consultório</button>`,
    ausente: `<button class="btn claro" data-acao="status" data-status="ausente" data-id="${atual?.id}">Ausente</button>`,
  };
  let acoes = '';
  let colunas = 2;
  const chamada = atual?.status === 'chamada';
  if (atual && fila === 'recepcao') { acoes = b.encaminhar + b.rechamar + (chamada ? b.ausente : '') + b.finalizar(false); colunas = chamada ? 3 : 2; }
  else if (atual && chamada) { acoes = b.rechamar + b.iniciar + b.ausente + b.finalizar(true); colunas = 3; }
  else if (atual) acoes = b.rechamar + b.finalizar(false);
  const acoesAtual = atual ? `<div class="acoes-atual${colunas === 3 ? ' tres' : ''}">${acoes}</div>` : '';
  estado._atual = atual || null;
  estado._filaAtual = fila;
  estado._proxima = proxima || null;
  estado._senhasFila = aguardando;
  estado._agenda = agendados;

  conteudo.innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Atendimento</h1>
        <div class="subtitulo">${seletorLocal()}${(() => {
          const nomes = estado.profissionais.filter((p) => p.ativo && p.consultorio_id === local.id).map((p) => p.nome).join(', ') || local.profissional;
          return nomes ? `<span>${esc(nomes)}</span>` : '';
        })()}${conexaoHtml()}</div>
      </div>
      <div class="numeros">
        <div><strong>${aguardando.length}</strong><span>Na fila</span></div>
        <div><strong>${atendidos}</strong><span>Atendidos hoje</span></div>
        <div><strong>${esperaMedia === null ? '—' : `${esperaMedia} min`}</strong><span>Espera média</span></div>
      </div>
    </div>
    <div class="atendimento">
      <section class="cartao painel-atual">
        ${blocoAtual}
        <button class="btn btn-chamar" data-acao="proxima" ${proxima ? '' : 'disabled'}>
          ${atual ? 'Finalizar e chamar próxima' : 'Chamar próxima'}
          <small>${proxima ? `${esc(proxima.codigo)} · ${ROTULO_TIPO[tipoSenha(proxima)]}` : 'Ninguém aguardando'}</small>
        </button>
        ${acoesAtual}
      </section>
      <div class="coluna-dir">
        <section class="cartao">
          <h2>Fila de espera <span class="contador">${aguardando.length} ${aguardando.length === 1 ? 'pessoa' : 'pessoas'}${outras ? ` · ${outras} p/ outros consultórios` : ''}</span></h2>
          ${aguardando.length ? `<ul class="lista-fila">${aguardando.map((s, i) => `
            <li class="${i === 0 ? 'proxima' : ''}">
              <i class="ponto ${tipoSenha(s)}"></i>
              <span class="f-codigo">${esc(s.codigo)}</span>
              <span class="f-tipo">${ROTULO_TIPO[tipoSenha(s)]}${s.paciente ? `<small>${esc(s.paciente)}</small>` : ''}</span>
              <span>${i === 0 ? '<span class="selo-proxima">Próxima</span>' : ''}</span>
              <span class="f-hora" title="Espera: ${minutosDesde(s.criada_em)} min">${hora(s.criada_em)}</span>
              <span class="f-acoes">
                <button class="btn pequeno claro" data-acao="chamar" data-id="${s.id}" aria-label="Chamar ${esc(s.codigo)}">Chamar</button>
                <button class="btn pequeno link f-cancelar" data-acao="status" data-status="cancelada" data-id="${s.id}" title="Cancelar senha" aria-label="Cancelar senha ${esc(s.codigo)}">✕</button>
              </span>
            </li>`).join('')}</ul>` : '<p class="vazio-msg">Ninguém aguardando no momento.</p>'}
        </section>
        <section class="cartao">
          <h2>Agendados hoje <span class="contador">${agendados.length} ${agendados.length === 1 ? 'consulta' : 'consultas'}</span></h2>
          ${agendados.length ? `<div class="lista-agenda">${agendados.map((a) => `
            <span class="a-hora">${esc(a.hora)}</span>
            <span class="a-nome">${esc(a.paciente)}</span>
            <span class="a-extra">${a.senha_codigo ? `Senha ${esc(a.senha_codigo)}` : esc(a.profissional_nome || '')}</span>
            <span class="a-status">${fila === 'recepcao' && a.status === 'agendado' && !a.senha_id
              ? `<button class="btn pequeno claro" data-acao="checkin" data-id="${a.id}" aria-label="Check-in de ${esc(a.paciente)}">Check-in</button>`
              : selo(a.status)}</span>`).join('')}</div>`
            : '<p class="vazio-msg">Nenhuma consulta pendente hoje.</p>'}
        </section>
      </div>
    </div>`;
  ligarSeletorLocal();
  atualizarCronometro();
}

// Cronômetro do atendimento atual (tempo desde a chamada)
function atualizarCronometro() {
  const el = document.getElementById('cronometro');
  if (!el) return;
  const seg = Math.max(0, Math.floor((Date.now() - new Date(el.dataset.desde.replace(' ', 'T')).getTime()) / 1000));
  const h = Math.floor(seg / 3600);
  const mmss = `${String(Math.floor((seg % 3600) / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;
  el.textContent = h ? `${h}:${mmss}` : mmss;
}
setInterval(atualizarCronometro, 1000);

function ligarSeletorLocal() {
  const btn = $('#btn-local');
  const menu = $('#menu-local');
  if (!btn) return;
  const alternar = (abrir) => {
    menu.classList.toggle('oculto', !abrir);
    btn.setAttribute('aria-expanded', String(abrir));
    if (abrir) menu.querySelector('.opcao-local.atual, .opcao-local')?.focus();
    else document.dispatchEvent(new Event('ssc:painel-fechado'));
  };
  btn.addEventListener('click', () => alternar(menu.classList.contains('oculto')));
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); alternar(true); } });
  menu.addEventListener('keydown', (e) => {
    const ops = [...menu.querySelectorAll('.opcao-local')];
    const i = ops.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); alternar(false); btn.focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); alternar(false); btn.focus(); }
    else if (['ArrowDown', 'ArrowRight'].includes(e.key)) { e.preventDefault(); ops[Math.min(ops.length - 1, i + 1)]?.focus(); }
    else if (['ArrowUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); ops[Math.max(0, i - 1)]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); ops[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); ops[ops.length - 1]?.focus(); }
  });
}
// fecha o seletor de local ao clicar fora dele
document.addEventListener('click', (e) => {
  const menu = document.getElementById('menu-local');
  if (menu && !menu.classList.contains('oculto') && !e.target.closest('.seletor-local')) {
    menu.classList.add('oculto');
    document.getElementById('btn-local')?.setAttribute('aria-expanded', 'false');
    document.dispatchEvent(new Event('ssc:painel-fechado'));
  }
});

async function modalEncaminhar(senhaId) {
  const senha = (await api('/senhas?fila=recepcao')).find((s) => s.id === senhaId);
  const agenda = (await api(`/agendamentos?data=${hojeISO()}`)).filter((a) => ['agendado', 'faltou'].includes(a.status) && !a.senha_id);
  abrirModal({
    titulo: `Encaminhar ${senha?.codigo || ''} ao consultório`,
    ok: 'Gerar senha do consultório',
    corpo: `
      <label>Paciente agendado hoje
        <select name="agendamento_id" id="enc-agendamento">
          <option value="">— Sem agendamento (encaixe/avulso) —</option>
          ${agenda.map((a) => `<option value="${a.id}">${esc(a.hora)} · ${esc(a.paciente)}${a.profissional_nome ? ` · ${esc(a.profissional_nome)}` : ''}</option>`).join('')}
        </select>
      </label>
      <div id="enc-avulso" class="modal-corpo">
        <label>Nome do paciente <input name="paciente" maxlength="120"></label>
        <label>Consultório <select name="consultorio_id">${opcoesConsultorio(null, { qualquer: true })}</select></label>
      </div>
      <label class="linha-check"><input type="checkbox" name="prioridade" ${senha?.prioridade ? 'checked' : ''}> Atendimento preferencial</label>
      <p class="dica">A senha ${esc(senha?.codigo || '')} será finalizada e uma nova senha (C…) entrará na fila do consultório.</p>`,
    aoConfirmar: async (d) => {
      let nova;
      if (d.agendamento_id) {
        nova = await api(`/agendamentos/${d.agendamento_id}/checkin`, { metodo: 'POST', corpo: { prioridade: d.prioridade, senha_origem_id: senhaId } });
      } else {
        nova = await api('/senhas', { metodo: 'POST', corpo: { fila: 'consultorio', paciente: d.paciente, consultorio_id: d.consultorio_id, prioridade: d.prioridade, senha_origem_id: senhaId } });
      }
      avisar(`Senha ${nova.codigo} gerada para ${nova.paciente}.`, 'ok');
    },
  });
  const sel = $('#enc-agendamento');
  sel.addEventListener('change', () => $('#enc-avulso').classList.toggle('oculto', !!sel.value));
}

// ===================== AGENDA (calendário interno) =====================
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const dataLocal = (iso) => new Date(`${iso}T12:00:00`);
const diaPorExtenso = (iso) => dataLocal(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

async function renderAgenda() {
  const sel = dataLocal(estado.dataAgenda);
  const primeiro = new Date(sel.getFullYear(), sel.getMonth(), 1, 12);
  const inicio = new Date(primeiro); inicio.setDate(1 - primeiro.getDay());
  const fim = new Date(inicio); fim.setDate(inicio.getDate() + 41);
  const filtro = estado.filtroProf ? `&profissional_id=${estado.filtroProf}` : '';
  const lista = await api(`/agendamentos?de=${hojeISO(inicio)}&ate=${hojeISO(fim)}${filtro}`);
  const porDia = {};
  for (const a of lista) if (a.status !== 'cancelado') (porDia[a.data] ||= []).push(a);
  const doDia = lista.filter((a) => a.data === estado.dataAgenda);
  const hoje = hojeISO();

  const celulas = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(inicio); d.setDate(inicio.getDate() + i);
    const iso = hojeISO(d);
    const n = porDia[iso]?.length || 0;
    const classes = ['dia', d.getMonth() !== sel.getMonth() && 'fora', iso === hoje && 'hoje', iso === estado.dataAgenda && 'selecionado', d.getDay() === 0 && 'domingo'].filter(Boolean).join(' ');
    return `<button class="${classes}" data-acao="diaCalendario" data-data="${iso}" tabindex="${iso === estado.dataAgenda ? 0 : -1}"
      aria-label="${diaPorExtenso(iso)} de ${d.getFullYear()}${iso === hoje ? ', hoje' : ''}${n ? `, ${n} ${n === 1 ? 'agendamento' : 'agendamentos'}` : ''}" ${iso === estado.dataAgenda ? 'aria-current="date"' : ''}>
      <span class="num">${d.getDate()}</span>${n ? `<span class="qtd">${n}</span>` : ''}</button>`;
  }).join('');

  conteudo.innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Agenda</h1>
        <div class="subtitulo">Consultas marcadas por profissional</div>
      </div>
      <div class="ferramentas">
        <select id="filtro-prof" aria-label="Filtrar por profissional">
          <option value="">Todos os profissionais</option>
          ${estado.profissionais.filter((p) => p.ativo).map((p) => `<option value="${p.id}" data-detalhe="${esc(p.especialidade || '')}" ${Number(estado.filtroProf) === p.id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
        </select>
        <button class="btn" data-acao="novoAgendamento">+ Novo agendamento</button>
      </div>
    </div>
    <div class="agenda">
      <section class="cartao calendario">
        <div class="cal-topo">
          <button class="btn secundario icone-btn" data-acao="mesAgenda" data-delta="-1" aria-label="Mês anterior">${icone('anterior')}</button>
          <div class="cal-escolha">
            <select id="cal-mes" aria-label="Mês" data-tipo="mes">${MESES.map((m, i) => `<option value="${i}" ${i === sel.getMonth() ? 'selected' : ''} ${i === new Date().getMonth() && sel.getFullYear() === new Date().getFullYear() ? 'data-marca="hoje"' : ''}>${m[0].toUpperCase()}${m.slice(1)}</option>`).join('')}</select>
            <select id="cal-ano" aria-label="Ano" data-tipo="ano">${Array.from({ length: 12 }, (_, k) => sel.getFullYear() - 4 + k).map((a) => `<option value="${a}" ${a === sel.getFullYear() ? 'selected' : ''} ${a === new Date().getFullYear() ? 'data-marca="hoje"' : ''}>${a}</option>`).join('')}</select>
          </div>
          <button class="btn secundario icone-btn" data-acao="mesAgenda" data-delta="1" aria-label="Próximo mês">${icone('proximo')}</button>
        </div>
        <div class="cal-grade" role="group" aria-label="${MESES[sel.getMonth()]} de ${sel.getFullYear()}">
          ${SEMANA.map((s) => `<span class="sem" aria-hidden="true">${s}</span>`).join('')}
          ${celulas}
        </div>
        <button class="btn claro cal-hoje" data-acao="diaCalendario" data-data="${hoje}" ${estado.dataAgenda === hoje ? 'disabled' : ''}>Ir para hoje</button>
      </section>
      <section class="cartao dia-agenda">
        <h2><span class="dia-titulo">${diaPorExtenso(estado.dataAgenda)}</span><span class="contador">${doDia.filter((a) => a.status !== 'cancelado').length} agendamento(s)</span></h2>
        ${doDia.length ? `
        <div class="tabela-rolagem"><table class="tabela">
          <thead><tr><th>Hora</th><th>Paciente</th><th>Profissional</th><th>Status</th><th>Senha</th><th></th></tr></thead>
          <tbody>${doDia.map((a) => `
            <tr class="${a.status === 'cancelado' ? 'riscado' : ''}">
              <td><strong>${esc(a.hora)}</strong></td>
              <td>${esc(a.paciente)}${a.telefone ? `<div class="dica">${esc(a.telefone)}</div>` : ''}${a.observacoes ? `<div class="dica" title="${esc(a.observacoes)}">${esc(a.observacoes)}</div>` : ''}</td>
              <td>${esc(a.profissional_nome || '—')}${a.consultorio_nome ? `<div class="dica">${esc(a.consultorio_nome)}</div>` : ''}</td>
              <td>${selo(a.status)}</td>
              <td>${a.senha_codigo ? `<span class="codigo">${esc(a.senha_codigo)}</span><div>${selo(a.senha_status)}</div>` : ''}</td>
              <td><div class="acoes">${acoesAgendamento(a, hoje)}</div></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="vazio-msg">Nenhum agendamento neste dia.<br><button class="btn claro vazio-acao" data-acao="novoAgendamento">+ Agendar neste dia</button></div>`}
      </section>
    </div>`;
  estado._agenda = lista;
  $('#filtro-prof').addEventListener('change', (e) => { estado.filtroProf = e.target.value; renderizar(); });
  // trocar mês/ano mantém o dia, limitado ao último dia do mês escolhido.
  // Lê o valor do próprio controle alterado e o outro de estado.dataAgenda (não do DOM, que pode ter sido redesenhado)
  const irPara = (campo) => (e) => {
    const atual = dataLocal(estado.dataAgenda);
    const ano = campo === 'ano' ? Number(e.target.value) : atual.getFullYear();
    const m = campo === 'mes' ? Number(e.target.value) : atual.getMonth();
    const dia = Math.min(atual.getDate(), new Date(ano, m + 1, 0).getDate());
    estado.dataAgenda = hojeISO(new Date(ano, m, dia, 12));
    renderizar();
  };
  $('#cal-mes').addEventListener('change', irPara('mes'));
  $('#cal-ano').addEventListener('change', irPara('ano'));
  // setas do teclado na grade de dias (±1 dia, ±1 semana; PageUp/PageDown = mês)
  $('.cal-grade').addEventListener('keydown', (e) => {
    const atualIso = e.target.dataset?.data;
    if (!atualIso) return;
    const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const d = dataLocal(atualIso);
    if (passos[e.key]) d.setDate(d.getDate() + passos[e.key]);
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const dia = d.getDate();
      d.setDate(1); d.setMonth(d.getMonth() + (e.key === 'PageUp' ? -1 : 1));
      d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    } else if (e.key === 'Home') d.setDate(d.getDate() - d.getDay());
    else if (e.key === 'End') d.setDate(d.getDate() + 6 - d.getDay());
    else return;
    e.preventDefault();
    const iso = hojeISO(d);
    const alvo = conteudo.querySelector(`.cal-grade [data-data="${iso}"]`);
    if (alvo && iso.slice(0, 7) === estado.dataAgenda.slice(0, 7)) {
      conteudo.querySelectorAll('.cal-grade .dia').forEach((b) => { b.tabIndex = -1; });
      alvo.tabIndex = 0;
      alvo.focus();
    } else {
      // outro mês: navega e devolve o foco ao dia
      estado.dataAgenda = iso;
      renderizar().then(() => conteudo.querySelector(`.cal-grade [data-data="${iso}"]`)?.focus());
    }
  });
}

// Ações de uma linha da agenda: Check-in em destaque leve; Editar/Faltou/Desmarcar como texto
function acoesAgendamento(a, hoje) {
  const agora = new Date();
  const horaAgora = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
  const horarioPassou = a.data < hoje || (a.data === hoje && a.hora < horaAgora);
  const nome = `${esc(a.paciente)} às ${esc(a.hora)}`;
  const partes = [];
  if (a.data === hoje && !a.senha_id && ['agendado', 'faltou'].includes(a.status)) partes.push(`<button class="btn pequeno claro" data-acao="checkin" data-id="${a.id}" aria-label="Check-in de ${nome}">Check-in</button>`);
  if (!a.senha_id && a.status === 'agendado') partes.push(`<button class="btn pequeno link" data-acao="editarAgendamento" data-id="${a.id}" aria-label="Editar consulta de ${nome}">Editar</button>`);
  if (a.status === 'agendado' && horarioPassou) partes.push(`<button class="btn pequeno link" data-acao="statusAgendamento" data-status="faltou" data-id="${a.id}" aria-label="Marcar falta de ${nome}">Faltou</button>`);
  if (a.status === 'agendado') partes.push(`<button class="btn pequeno link perigo-texto" data-acao="statusAgendamento" data-status="cancelado" data-id="${a.id}" aria-label="Desmarcar consulta de ${nome}">Desmarcar</button>`);
  if (['faltou', 'cancelado'].includes(a.status)) partes.push(`<button class="btn pequeno link" data-acao="statusAgendamento" data-status="agendado" data-id="${a.id}" aria-label="Reabrir consulta de ${nome}">Reabrir</button>`);
  return partes.join('');
}

// Horários oferecidos: de agenda_inicio até agenda_fim, a cada agenda_intervalo minutos
function horariosDaAgenda() {
  const min = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const ini = min(estado.config.agenda_inicio || '07:00');
  const fim = min(estado.config.agenda_fim || '18:00');
  const passo = Number(estado.config.agenda_intervalo) || 30;
  const lista = [];
  for (let t = ini; t < fim; t += passo) lista.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
  return lista;
}

function modalAgendamento(a = null) {
  const profs = estado.profissionais.filter((p) => p.ativo || p.id === a?.profissional_id);
  if (!profs.length) {
    avisar(pode('gerente') ? 'Cadastre um profissional antes (menu Profissionais).' : 'Nenhum profissional cadastrado. Peça ao gerente para cadastrar.', 'erro');
    return;
  }
  const profInicial = a?.profissional_id || Number(estado.filtroProf) || (profs.length === 1 ? profs[0].id : '');
  // não se agenda no passado: data mínima = hoje (na edição, a data original continua válida)
  const hoje = hojeISO();
  const dataMin = a && a.data < hoje ? a.data : hoje;
  const dataInicial = a?.data || (estado.dataAgenda < hoje ? hoje : estado.dataAgenda);
  const horaAgora = () => { const t = new Date(); return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`; };
  const ehOriginal = (data, h) => !!a && data === a.data && h === a.hora;
  abrirModal({
    titulo: a ? 'Editar agendamento' : 'Novo agendamento',
    ok: a ? 'Salvar' : 'Agendar',
    largo: true,
    corpo: `
      <label>Nome do paciente <input name="paciente" required maxlength="120" value="${esc(a?.paciente || '')}"></label>
      <div class="grade formulario">
        <label>Telefone <input name="telefone" maxlength="30" inputmode="tel" value="${esc(a?.telefone || '')}"></label>
        <label>Documento (CPF/cartão) <input name="documento" maxlength="30" value="${esc(a?.documento || '')}"></label>
      </div>
      <div class="grade formulario">
        <label>Profissional
          <select name="profissional_id" id="ag-prof" required>
            <option value="">Selecione…</option>
            ${profs.map((p) => `<option value="${p.id}" data-detalhe="${esc(p.especialidade || '')}" ${p.id === Number(profInicial) ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
          </select>
        </label>
        <label>Data <input type="date" name="data" id="ag-data" required min="${dataMin}" value="${esc(dataInicial)}"></label>
      </div>
      <div class="campo-horarios">
        <span class="rotulo-campo">Horário <span id="ag-hora-escolhida" class="hora-escolhida"></span></span>
        <input type="hidden" name="hora" id="ag-hora" value="${esc(a?.hora || '')}">
        <div id="ag-horarios" class="horarios" role="radiogroup" aria-label="Horários disponíveis"></div>
        <label class="encaixe">Encaixe em outro horário <input id="ag-encaixe" placeholder="hh:mm" inputmode="numeric" maxlength="5" autocomplete="off"></label>
      </div>
      <label>Observações <textarea name="observacoes" rows="2" maxlength="500">${esc(a?.observacoes || '')}</textarea></label>`,
    aoConfirmar: async (d) => {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora || '')) throw new Error('Escolha um horário livre ou informe um encaixe (hh:mm).');
      const noPassado = d.data < hojeISO() || (d.data === hojeISO() && d.hora < horaAgora());
      if (noPassado && !ehOriginal(d.data, d.hora)) throw new Error('Este horário já passou. Escolha outro horário ou outra data.');
      await api(a ? `/agendamentos/${a.id}` : '/agendamentos', { metodo: a ? 'PUT' : 'POST', corpo: d });
      avisar(`Agendado: ${dataBR(d.data)} às ${d.hora}.`, 'ok');
      estado.dataAgenda = d.data;
      if (estado.aba === 'agenda') renderizar();
    },
  });

  const elHora = $('#ag-hora');
  const elEncaixe = $('#ag-encaixe');
  const elHorarios = $('#ag-horarios');
  const elEscolhida = $('#ag-hora-escolhida');
  const mostrarEscolha = (aviso = '') => {
    elEscolhida.textContent = elHora.value ? `· ${elHora.value}` : aviso ? `· ${aviso}` : '';
    elEscolhida.classList.toggle('alerta', !elHora.value && !!aviso);
  };
  const escolher = (h, aviso = '') => {
    elHora.value = h;
    elHorarios.querySelectorAll('.horario').forEach((b) => {
      b.setAttribute('aria-checked', String(b.dataset.h === h));
      b.tabIndex = -1;
    });
    // tabindex móvel: o horário marcado (ou o primeiro livre) é o único alcançável pelo Tab
    (elHorarios.querySelector('.horario[aria-checked="true"]:not(:disabled)') || elHorarios.querySelector('.horario:not(:disabled)'))?.setAttribute('tabindex', '0');
    mostrarEscolha(aviso);
  };

  let pedido = 0;
  async function carregarHorarios() {
    const prof = $('#ag-prof').value;
    const data = $('#ag-data').value;
    if (!prof || !data) { elHorarios.innerHTML = '<p class="dica">Escolha o profissional e a data para ver os horários livres.</p>'; return; }
    const meu = ++pedido;
    elHorarios.innerHTML = '<p class="dica">Carregando horários…</p>';
    const ocupados = await api(`/agendamentos?data=${data}&profissional_id=${prof}`).catch(() => []);
    if (meu !== pedido) return;
    const mapa = Object.fromEntries(ocupados.filter((x) => x.status !== 'cancelado' && x.id !== a?.id).map((x) => [x.hora, x.paciente]));
    const agoraHm = horaAgora();
    const diaPassado = data < hojeISO();
    const passado = (h) => diaPassado || (data === hojeISO() && h < agoraHm);
    const horarios = horariosDaAgenda();
    const livres = horarios.filter((h) => !mapa[h] && !passado(h)).length;
    elEncaixe.disabled = diaPassado && !a;
    elHorarios.innerHTML = horarios.map((h) => {
      const ocupado = mapa[h];
      const motivo = ocupado ? `Ocupado: ${ocupado}` : passado(h) ? 'Horário já passou' : 'Livre';
      return `<button type="button" class="horario ${ocupado ? 'ocupado' : ''}" role="radio" data-h="${h}" aria-checked="${elHora.value === h}"
        aria-label="${h}, ${esc(motivo.toLowerCase())}" title="${esc(motivo)}" tabindex="-1" ${ocupado || passado(h) ? 'disabled' : ''}>${h}</button>`;
    }).join('') + (livres ? '' : `<p class="dica sem-horario">${diaPassado ? 'Esta data já passou. Escolha outra data.' : 'Nenhum horário livre neste dia. Use um encaixe ou escolha outra data.'}</p>`);
    // horário atual fora da grade (ex.: encaixe salvo antes)
    if (elHora.value && !horarios.includes(elHora.value)) elEncaixe.value = elHora.value;
    // horário escolhido que deixou de valer (ocupado ou já passou) é limpo, com aviso
    if (elHora.value && horarios.includes(elHora.value) && !ehOriginal(data, elHora.value) && (mapa[elHora.value] || passado(elHora.value))) {
      escolher('', 'escolha outro horário');
    } else {
      escolher(elHora.value);
    }
  }
  // setas do teclado na grade de horários, pulando os indisponíveis
  elHorarios.addEventListener('keydown', (e) => {
    const livres = [...elHorarios.querySelectorAll('.horario:not(:disabled)')];
    const i = livres.indexOf(document.activeElement);
    if (i < 0) return;
    const colunas = Math.max(1, Math.round(elHorarios.clientWidth / (livres[0].offsetWidth || 1)));
    const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -colunas, ArrowDown: colunas }[e.key];
    if (passo === undefined) return;
    e.preventDefault();
    livres[Math.max(0, Math.min(livres.length - 1, i + passo))]?.focus();
  });

  elHorarios.addEventListener('click', (e) => {
    const b = e.target.closest('.horario');
    if (!b || b.disabled) return;
    elEncaixe.value = '';
    escolher(b.dataset.h);
  });
  elEncaixe.addEventListener('input', () => {
    let v = elEncaixe.value.replace(/\D/g, '').slice(0, 4);
    if (v.length > 2) v = `${v.slice(0, 2)}:${v.slice(2)}`;
    elEncaixe.value = v;
    escolher(/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
  });
  $('#ag-prof').addEventListener('change', carregarHorarios);
  $('#ag-data').addEventListener('change', carregarHorarios);
  mostrarEscolha();
  carregarHorarios();
}

function modalCheckin(a) {
  abrirModal({
    titulo: `Check-in: ${a.paciente}`,
    ok: 'Gerar senha',
    corpo: `
      <p>Horário <strong>${esc(a.hora)}</strong> · ${esc(a.profissional_nome || 'Sem profissional')}${a.consultorio_nome ? ` · ${esc(a.consultorio_nome)}` : ' · qualquer consultório'}</p>
      <label class="linha-check"><input type="checkbox" name="prioridade"> Atendimento preferencial</label>`,
    aoConfirmar: async (d) => {
      const s = await api(`/agendamentos/${a.id}/checkin`, { metodo: 'POST', corpo: { prioridade: d.prioridade } });
      avisar(`Senha ${s.codigo} gerada para ${s.paciente}.`, 'ok');
    },
  });
}

// ===================== EMITIR SENHA =====================
function renderEmitir() {
  conteudo.innerHTML = `
    <div class="cabecalho"><h1>Emitir senha</h1></div>
    <div class="grade duas">
      <div class="cartao">
        <h2>Senha para consultório</h2>
        <form id="form-emitir" class="modal-corpo">
          <label>Nome do paciente <input name="paciente" required maxlength="120"></label>
          <label>Consultório <select name="consultorio_id">${opcoesConsultorio(null, { qualquer: true })}</select></label>
          <label class="linha-check"><input type="checkbox" name="prioridade"> Atendimento preferencial</label>
          <button class="btn grande" type="submit">Gerar senha</button>
        </form>
        <p class="dica nota-rodape">Pacientes agendados: use o botão <strong>Check-in</strong> na Agenda ou em "Agendados hoje", no Atendimento do guichê.</p>
      </div>
      <div class="coluna-dir">
        <section class="cartao">
          <h2>Resultado</h2>
          <div id="resultado-emissao" class="resultado-senha" aria-live="polite"><p class="vazio-msg">A senha gerada aparece aqui.</p></div>
        </section>
        <section class="cartao">
          <h2>Contingência: senha da recepção</h2>
          <p class="dica">Use apenas se o totem estiver indisponível.</p>
          <div class="botoes-contingencia">
            <button class="btn secundario" data-acao="senhaRecepcao" data-prioridade="0"><i class="ponto normal"></i>Normal (N)</button>
            <button class="btn secundario" data-acao="senhaRecepcao" data-prioridade="1"><i class="ponto preferencial"></i>Preferencial (P)</button>
          </div>
        </section>
      </div>
    </div>`;
  $('#form-emitir').addEventListener('submit', (ev) => {
    ev.preventDefault();
    executar(async () => {
      const f = ev.target;
      const s = await api('/senhas', {
        metodo: 'POST',
        corpo: { fila: 'consultorio', paciente: f.paciente.value, consultorio_id: f.consultorio_id.value, prioridade: f.prioridade.checked },
      });
      mostrarResultado(s);
      f.reset();
      f.paciente.focus();
    });
  });
}

function mostrarResultado(s) {
  const el = $('#resultado-emissao');
  if (!el) return avisar(`Senha ${s.codigo} gerada.`, 'ok');
  el.innerHTML = `
    <div class="codigo-grande">${esc(s.codigo)}</div>
    ${s.paciente ? `<p class="resultado-paciente">${esc(s.paciente)}</p>` : ''}
    <p class="tipo"><i class="ponto ${tipoSenha(s)}"></i>Atendimento ${ROTULO_TIPO[tipoSenha(s)]}</p>
    <p class="dica">${esc(s.consultorio_nome || (s.fila === 'consultorio' ? 'Qualquer consultório' : 'Recepção'))}</p>`;
}

// ===================== SENHAS DO DIA =====================
async function renderSenhas() {
  const lista = await api(`/senhas?data=${estado.dataSenhas}${estado.filtroFila ? `&fila=${estado.filtroFila}` : ''}`);
  lista.sort((a, b) => b.id - a.id);
  estado._senhas = lista;
  conteudo.innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Senhas do dia</h1>
        <div class="subtitulo">Da mais recente para a mais antiga</div>
      </div>
      <div class="ferramentas">
        <input type="search" id="busca-senhas" class="campo-busca" placeholder="Senha ou paciente" aria-label="Buscar por senha ou nome do paciente" value="${esc(estado.buscaSenhas || '')}">
        <select id="filtro-fila" aria-label="Fila">
          <option value="">Todas as filas</option>
          <option value="recepcao" ${estado.filtroFila === 'recepcao' ? 'selected' : ''}>Recepção (totem)</option>
          <option value="consultorio" ${estado.filtroFila === 'consultorio' ? 'selected' : ''}>Consultório</option>
        </select>
        <input type="date" id="data-senhas" value="${estado.dataSenhas}" max="${hojeISO()}" aria-label="Data das senhas">
      </div>
    </div>
    <div class="cartao">
      ${lista.length ? `
      <div class="tabela-rolagem"><table class="tabela tabela-senhas">
        <colgroup><col class="c-senha"><col class="c-status"><col class="c-fila"><col><col class="c-emitida"><col class="c-chamada"><col class="c-acoes"></colgroup>
        <thead><tr><th>Senha</th><th>Status</th><th>Fila</th><th>Paciente</th><th>Emitida</th><th>Chamada</th><th></th></tr></thead>
        <tbody id="corpo-senhas"></tbody>
      </table></div>
      <p class="vazio-msg oculto" id="busca-vazia">Nenhuma senha corresponde à busca.</p>` : '<p class="vazio-msg">Nenhuma senha encontrada.</p>'}
    </div>`;
  desenharLinhasSenhas();
  $('#busca-senhas').addEventListener('input', (e) => { estado.buscaSenhas = e.target.value; desenharLinhasSenhas(); });
  $('#filtro-fila').addEventListener('change', (e) => { estado.filtroFila = e.target.value; renderizar(); });
  $('#data-senhas').addEventListener('change', (e) => { estado.dataSenhas = e.target.value || hojeISO(); renderizar(); });
}

// Linhas de Senhas do dia, filtradas no navegador pela busca (código ou nome do paciente)
function desenharLinhasSenhas() {
  const corpo = $('#corpo-senhas');
  if (!corpo) return;
  const sem = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const termo = sem(estado.buscaSenhas).trim();
  const lista = estado._senhas.filter((s) => !termo || sem(s.codigo).includes(termo) || sem(s.paciente).includes(termo));
  corpo.innerHTML = lista.map((s) => `
    <tr>
      <td class="codigo"><span class="senha-com-tipo"><i class="ponto ${tipoSenha(s)}" title="${ROTULO_TIPO[tipoSenha(s)]}"></i>${esc(s.codigo)}</span></td>
      <td>${selo(s.status)}</td>
      <td>${s.fila === 'recepcao' ? 'Recepção' : 'Consultório'}<div class="dica">${ROTULO_TIPO[tipoSenha(s)]}</div></td>
      <td>${s.paciente ? esc(s.paciente) : '<span class="dica">—</span>'}${s.consultorio_nome ? `<div class="dica">${esc(s.consultorio_nome)}</div>` : ''}</td>
      <td>${hora(s.criada_em)}</td>
      <td>${s.chamada_em ? `${hora(s.chamada_em)}${s.vezes_chamada > 1 ? ` (${s.vezes_chamada}x)` : ''} · ${esc(s.local_nome || '')}${s.chamada_por_nome ? `<div class="dica">${esc(s.chamada_por_nome)}</div>` : ''}` : '<span class="dica">—</span>'}</td>
      <td><div class="acoes">
        ${estado.dataSenhas === hojeISO() && ['ausente', 'cancelada'].includes(s.status) ? `<button class="btn pequeno claro" data-acao="status" data-status="aguardando" data-id="${s.id}" aria-label="Voltar ${esc(s.codigo)} à fila">Voltar à fila</button>` : ''}
      </div></td>
    </tr>`).join('');
  $('#busca-vazia')?.classList.toggle('oculto', lista.length > 0);
}

// ===================== RELATÓRIOS =====================
async function renderRelatorios() {
  const [r, pend] = await Promise.all([
    api(`/relatorios?data=${estado.dataRelatorio}`),
    api('/admin/pendentes').catch(() => ({ total: null })),
  ]);
  estado._pendentes = pend.total;
  const soma = (fila, status) => r.porStatus.filter((x) => (!fila || x.fila === fila) && (!status || status.includes(x.status))).reduce((t, x) => t + x.total, 0);
  const esp = (fila) => r.espera.find((e) => e.fila === fila) || {};
  const horas = [...new Set(r.porHora.map((h) => h.hora))];
  const max = Math.max(1, ...r.porHora.map((h) => h.emitidas));
  const agenda = Object.fromEntries(r.agenda.map((a) => [a.status, a.total]));
  const indicador = (rotulo, valor) => `<div class="indicador"><span>${rotulo}</span><strong>${valor}</strong></div>`;

  conteudo.innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Relatórios</h1>
        <div class="subtitulo">Movimento do dia escolhido</div>
      </div>
      <div class="ferramentas">
        <input type="date" id="data-rel" value="${estado.dataRelatorio}" max="${hojeISO()}" aria-label="Data do relatório">
      </div>
    </div>
    <div class="indicadores">
      ${indicador('Senhas do totem', soma('recepcao'))}
      ${indicador('Senhas do consultório', soma('consultorio'))}
      ${indicador('Agendados / faltas', `${Object.values(agenda).reduce((a, b) => a + b, 0)} / ${agenda.faltou || 0}`)}
      ${indicador('Ainda na fila', soma(null, ['aguardando']))}
      ${indicador('Finalizadas', soma(null, ['finalizada']))}
      ${indicador('Ausentes', soma(null, ['ausente']))}
      ${indicador('Espera na recepção', `${esp('recepcao').espera_media_min ?? 0} min`)}
      ${indicador('Espera no consultório', `${esp('consultorio').espera_media_min ?? 0} min`)}
    </div>
    <div class="grade duas">
      <div class="cartao">
        <h2>Senhas emitidas por hora
          <span class="legenda"><span><i class="ponto recepcao"></i>Recepção</span><span><i class="ponto consultorio"></i>Consultório</span></span>
        </h2>
        ${horas.length ? `<table class="tabela tabela-horas"><tbody>${horas.map((h) => {
          const rec = r.porHora.find((x) => x.hora === h && x.fila === 'recepcao')?.emitidas || 0;
          const con = r.porHora.find((x) => x.hora === h && x.fila === 'consultorio')?.emitidas || 0;
          return `<tr><td class="h-hora"><strong>${h}h</strong></td><td>
            <div class="barra" style="width:${(rec / max) * 100}%" title="Recepção: ${rec}"></div>
            <div class="barra consultorio" style="width:${(con / max) * 100}%" title="Consultório: ${con}"></div>
          </td><td class="h-totais" aria-label="${rec} na recepção, ${con} no consultório">${rec} · ${con}</td></tr>`;
        }).join('')}</tbody></table>` : '<p class="vazio-msg">Sem dados.</p>'}
      </div>
      <div class="cartao">
        <h2>Chamadas por atendente</h2>
        ${r.porUsuario.length ? `<table class="tabela"><thead><tr><th>Atendente</th><th>Fila</th><th>Chamadas</th></tr></thead><tbody>
          ${r.porUsuario.map((u) => `<tr><td>${esc(u.nome)}</td><td>${u.fila === 'recepcao' ? 'Recepção' : 'Consultório'}</td><td>${u.chamadas}</td></tr>`).join('')}
        </tbody></table>` : '<p class="vazio-msg">Sem dados.</p>'}
      </div>
    </div>
    <section class="cartao fechamento">
      <div>
        <h2>Fechamento do dia</h2>
        <p class="dica">Cancela todas as senhas ainda aguardando, chamadas ou em atendimento de <strong>hoje e dos dias anteriores</strong>, independentemente da data escolhida acima. Elas saem da fila e da TV.</p>
      </div>
      <button class="btn perigo-contorno" data-acao="encerrarDia">
        ${estado._pendentes ? `Encerrar ${estado._pendentes} pendente${estado._pendentes === 1 ? '' : 's'}` : 'Encerrar pendentes'}
      </button>
    </section>`;
  $('#data-rel').addEventListener('change', (e) => { estado.dataRelatorio = e.target.value || hojeISO(); renderizar(); });
}

// ===================== LOCAIS =====================
async function renderLocais() {
  await Promise.all([carregarLocais(), carregarProfissionais()]);
  conteudo.innerHTML = `
    <div class="cabecalho">
      <div><h1>Guichês e consultórios</h1><div class="subtitulo">Guichês chamam as senhas do totem; consultórios chamam as senhas emitidas pelo painel</div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarLocal">+ Novo local</button></div>
    </div>
    <div class="cartao">
      <table class="tabela">
        <thead><tr><th>Nome</th><th>Tipo</th><th>Profissional</th><th>Situação</th><th></th></tr></thead>
        <tbody>${estado.locais.map((l) => `
          <tr>
            <td><strong>${esc(l.nome)}</strong></td>
            <td>${l.tipo === 'guiche' ? 'Guichê' : 'Consultório'}</td>
            <td>${esc(estado.profissionais.filter((p) => p.ativo && p.consultorio_id === l.id).map((p) => p.nome).join(', ') || l.profissional || '') || '<span class="dica">—</span>'}</td>
            <td>${l.ativo ? 'Ativo' : '<span class="selo cancelado">Inativo</span>'}</td>
            <td><div class="acoes"><button class="btn pequeno secundario" data-acao="editarLocal" data-id="${l.id}">Editar</button></div></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function modalLocal(l = null) {
  abrirModal({
    titulo: l ? 'Editar local' : 'Novo local',
    corpo: `
      <label>Nome (como aparece na TV) <input name="nome" required maxlength="60" value="${esc(l?.nome || '')}" placeholder="Ex.: Guichê 3, Consultório 4"></label>
      <label>Tipo
        <select name="tipo">
          <option value="guiche" ${l?.tipo === 'guiche' ? 'selected' : ''}>Guichê (recepção)</option>
          <option value="consultorio" ${l?.tipo === 'consultorio' ? 'selected' : ''}>Consultório</option>
        </select>
      </label>
      <label>Profissional exibido na TV (opcional, só consultórios) <span class="dica">Para a agenda, cadastre em "Profissionais".</span><input name="profissional" maxlength="80" value="${esc(l?.profissional || '')}" placeholder="Ex.: Dra. Ana Souza"></label>
      <label class="linha-check"><input type="checkbox" name="ativo" ${!l || l.ativo ? 'checked' : ''}> Ativo</label>`,
    aoConfirmar: async (d) => {
      await api(l ? `/locais/${l.id}` : '/locais', { metodo: l ? 'PUT' : 'POST', corpo: d });
      avisar('Local salvo.', 'ok');
      renderizar();
    },
  });
}

// ===================== PROFISSIONAIS =====================
async function renderProfissionais() {
  await Promise.all([carregarProfissionais(), carregarLocais()]);
  conteudo.innerHTML = `
    <div class="cabecalho">
      <div><h1>Profissionais</h1><div class="subtitulo">Quem atende por agendamento. O consultório informado recebe a senha do paciente no check-in.</div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarProfissional">+ Novo profissional</button></div>
    </div>
    <div class="cartao">
      ${estado.profissionais.length ? `<table class="tabela">
        <thead><tr><th>Nome</th><th>Especialidade</th><th>Consultório</th><th>Situação</th><th></th></tr></thead>
        <tbody>${estado.profissionais.map((p) => `
          <tr>
            <td><strong>${esc(p.nome)}</strong></td>
            <td>${esc(p.especialidade || '')}</td>
            <td>${esc(p.consultorio_nome || 'Qualquer consultório')}</td>
            <td>${p.ativo ? 'Ativo' : '<span class="selo cancelado">Inativo</span>'}</td>
            <td><div class="acoes"><button class="btn pequeno secundario" data-acao="editarProfissional" data-id="${p.id}">Editar</button></div></td>
          </tr>`).join('')}
        </tbody>
      </table>` : '<p class="vazio-msg">Nenhum profissional cadastrado.</p>'}
    </div>`;
}

function modalProfissional(p = null) {
  abrirModal({
    titulo: p ? 'Editar profissional' : 'Novo profissional',
    corpo: `
      <label>Nome <input name="nome" required maxlength="80" value="${esc(p?.nome || '')}" placeholder="Ex.: Dra. Ana Souza"></label>
      <label>Especialidade / função <input name="especialidade" maxlength="60" value="${esc(p?.especialidade || '')}" placeholder="Ex.: Clínico geral, Dentista, Psicóloga"></label>
      <label>Consultório onde atende <select name="consultorio_id">${opcoesConsultorio(p?.consultorio_id, { qualquer: true })}</select></label>
      <label class="linha-check"><input type="checkbox" name="ativo" ${!p || p.ativo ? 'checked' : ''}> Ativo</label>`,
    aoConfirmar: async (d) => {
      await api(p ? `/profissionais/${p.id}` : '/profissionais', { metodo: p ? 'PUT' : 'POST', corpo: d });
      avisar('Profissional salvo.', 'ok');
      await carregarProfissionais();
      renderizar();
    },
  });
}

// ===================== USUÁRIOS =====================
async function renderUsuarios() {
  const lista = await api('/usuarios');
  estado._usuarios = lista;
  const podeEditar = (u) => estado.usuario.perfil === 'admin' || u.perfil === 'atendente';
  conteudo.innerHTML = `
    <div class="cabecalho">
      <div><h1>Usuários</h1><div class="subtitulo"><span><strong>Administrador</strong>: acesso total</span><span><strong>Gerente</strong>: relatórios, cadastros e atendentes</span><span><strong>Atendente</strong>: agenda, emissão e chamada de senhas</span></div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarUsuario">+ Novo usuário</button></div>
    </div>
    <div class="cartao">
      <table class="tabela">
        <thead><tr><th>Nome</th><th>Usuário</th><th>Perfil</th><th>Situação</th><th></th></tr></thead>
        <tbody>${lista.map((u) => `
          <tr>
            <td><strong>${esc(u.nome)}</strong></td>
            <td>${esc(u.usuario)}</td>
            <td>${ROTULO_PERFIL[u.perfil]}</td>
            <td>${u.ativo ? 'Ativo' : '<span class="selo cancelado">Inativo</span>'}</td>
            <td><div class="acoes">${podeEditar(u) ? `<button class="btn pequeno secundario" data-acao="editarUsuario" data-id="${u.id}">Editar</button>` : ''}</div></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function modalUsuario(u = null) {
  const perfis = estado.usuario.perfil === 'admin' ? ['atendente', 'gerente', 'admin'] : ['atendente'];
  abrirModal({
    titulo: u ? 'Editar usuário' : 'Novo usuário',
    corpo: `
      <label>Nome <input name="nome" required maxlength="80" value="${esc(u?.nome || '')}"></label>
      <label>Usuário (login) <input name="usuario" required minlength="3" maxlength="40" pattern="[\\p{L}\\p{N}._\\-]+" title="Letras, números, ponto, hífen ou sublinhado, sem espaços" value="${esc(u?.usuario || '')}" ${u ? 'readonly' : ''} autocomplete="off"></label>
      <label>Perfil
        <select name="perfil">${perfis.map((p) => `<option value="${p}" ${u?.perfil === p ? 'selected' : ''}>${ROTULO_PERFIL[p]}</option>`).join('')}</select>
      </label>
      <label>${u ? 'Nova senha <span class="dica">(deixe em branco para manter)</span>' : 'Senha provisória'}
        <input name="senha" type="password" minlength="8" maxlength="128" ${u ? '' : 'required'} autocomplete="new-password">
      </label>
      <p class="dica">${REGRA_SENHA} No primeiro acesso, a pessoa será obrigada a criar a própria senha.</p>
      ${u ? `<label class="linha-check"><input type="checkbox" name="ativo" ${u.ativo ? 'checked' : ''}> Ativo</label>` : ''}`,
    aoConfirmar: async (d) => {
      await api(u ? `/usuarios/${u.id}` : '/usuarios', { metodo: u ? 'PUT' : 'POST', corpo: d });
      avisar('Usuário salvo.', 'ok');
      renderizar();
    },
  });
}

// ===================== AUDITORIA (administrador) =====================
const ROTULO_ACAO = {
  login: 'Entrou no sistema', logout: 'Saiu do sistema', sessao_bloqueada: 'Tela bloqueada por inatividade', sessao_expirada: 'Sessão encerrada por inatividade', login_falhou: 'Tentativa de login falhou', login_bloqueado: 'Login bloqueado (muitas tentativas)',
  senha_trocada: 'Trocou a própria senha', usuario_criado: 'Criou usuário', usuario_alterado: 'Alterou usuário',
  config_alterada: 'Alterou configurações', local_criado: 'Criou local', local_alterado: 'Alterou local',
  profissional_criado: 'Criou profissional', profissional_alterado: 'Alterou profissional',
  senha_emitida: 'Emitiu senha', senha_chamada: 'Chamou senha', senha_status: 'Mudou situação da senha', senha_encaminhada: 'Encaminhou ao consultório', senhas_encerradas: 'Encerrou senhas pendentes',
  agendamento_criado: 'Marcou consulta', agendamento_alterado: 'Alterou consulta', agendamento_status: 'Mudou situação da consulta', agendamento_checkin: 'Fez check-in',
  servidor_iniciado: 'Servidor iniciado', backup: 'Backup automático', anonimizacao: 'Anonimização (LGPD)', certificado_emitido: 'Certificado HTTPS emitido', ip_alterado: 'IP do servidor mudou', ip_confirmado: 'Confirmou o novo IP do servidor',
  auditoria_exportada: 'Exportou a auditoria', auditoria_verificada: 'Verificou a integridade da auditoria',
};
const CATEGORIAS_AUD = { acesso: 'Acesso', usuarios: 'Usuários', cadastros: 'Cadastros', configuracoes: 'Configurações', atendimento: 'Atendimento', agenda: 'Agenda', sistema: 'Sistema' };
const ACOES_ALERTA = ['login_falhou', 'login_bloqueado'];

function filtroAuditoriaPadrao() { return { de: hojeISO(), ate: hojeISO(), usuario: '', categoria: '', q: '', pagina: 1 }; }
const consultaAuditoria = (f) => new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null)).toString();

async function renderAuditoria() {
  estado.aud ||= filtroAuditoriaPadrao();
  const f = estado.aud;
  const r = await api(`/admin/auditoria?${consultaAuditoria(f)}`);
  f.pagina = r.pagina;
  const hoje = hojeISO();
  const preset = (dias) => { const d = new Date(); d.setDate(d.getDate() - (dias - 1)); return hojeISO(d); };
  const presetAtivo = (dias) => f.ate === hoje && f.de === preset(dias);
  const integridade = estado.audIntegridade;
  conteudo.innerHTML = `
    <div class="cabecalho">
      <div><h1>Auditoria</h1><div class="subtitulo">Acessos, ações administrativas e operações. Dados de pacientes não são registrados.</div></div>
      <div class="ferramentas">
        <button class="btn secundario" data-acao="audVerificar">Verificar integridade</button>
        <button class="btn" data-acao="audExportar" ${r.total ? '' : 'disabled'}>Exportar CSV</button>
      </div>
    </div>
    ${integridade ? `<div class="faixa-integridade ${integridade.integra ? 'ok' : 'problema'}" role="status">
      ${integridade.integra
        ? `<strong>Trilha íntegra.</strong> ${integridade.verificados} registro(s) verificados: nenhum foi alterado ou removido.`
        : `<strong>Atenção: a trilha foi alterada.</strong> Problema no registro nº ${integridade.problema_id} (${esc(integridade.motivo)}). Preserve o servidor e os backups e veja docs/SEGURANCA.md.`}
    </div>` : ''}
    <section class="cartao filtros-aud">
      <div class="atalhos-periodo" role="group" aria-label="Período rápido">
        ${[[1, 'Hoje'], [7, '7 dias'], [30, '30 dias']].map(([d, t]) => `<button class="btn pequeno ${presetAtivo(d) ? '' : 'secundario'}" data-acao="audPreset" data-dias="${d}">${t}</button>`).join('')}
      </div>
      <div class="grade-filtros">
        <label>De <input type="date" id="aud-de" value="${f.de}" max="${hoje}"></label>
        <label>Até <input type="date" id="aud-ate" value="${f.ate}" max="${hoje}"></label>
        <label>Usuário
          <select id="aud-usuario">
            <option value="">Todos</option>
            <option value="(sistema)" ${f.usuario === '(sistema)' ? 'selected' : ''}>Sistema (automático)</option>
            ${r.usuarios.map((u) => `<option value="${esc(u)}" ${f.usuario === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}
          </select>
        </label>
        <label>Categoria
          <select id="aud-categoria">
            <option value="">Todas</option>
            ${Object.entries(CATEGORIAS_AUD).map(([k, t]) => `<option value="${k}" ${f.categoria === k ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </label>
        <label>Buscar <input type="search" id="aud-busca" value="${esc(f.q)}" placeholder="Senha, usuário, IP…" maxlength="100"></label>
      </div>
      ${f.usuario || f.categoria || f.q ? '<button class="btn link" data-acao="audLimpar">Limpar filtros</button>' : ''}
    </section>
    <div class="indicadores resumo-aud">
      <div class="indicador"><span>Registros</span><strong>${r.resumo.total}</strong></div>
      <div class="indicador"><span>Entradas no sistema</span><strong>${r.resumo.logins}</strong></div>
      <div class="indicador ${r.resumo.falhas ? 'alerta' : ''}"><span>Tentativas que falharam</span><strong>${r.resumo.falhas}</strong></div>
      <div class="indicador ${r.resumo.bloqueios ? 'alerta' : ''}"><span>Bloqueios</span><strong>${r.resumo.bloqueios}</strong></div>
      <div class="indicador"><span>Ações administrativas</span><strong>${r.resumo.administrativas}</strong></div>
    </div>
    <section class="cartao">
      ${r.itens.length ? `<div class="tabela-rolagem"><table class="tabela tabela-aud">
        <thead><tr><th>Data e hora</th><th>Usuário</th><th>Categoria</th><th>Ação</th><th>Detalhe</th><th>Endereço</th></tr></thead>
        <tbody>${r.itens.map((x) => `
          <tr class="${ACOES_ALERTA.includes(x.acao) ? 'linha-alerta' : ''}">
            <td class="nowrap">${dataBR(x.quando)} <strong>${esc(x.quando.slice(11, 19))}</strong></td>
            <td>${x.usuario ? esc(x.usuario) : '<span class="dica">sistema</span>'}</td>
            <td><span class="selo cat-${x.categoria}">${CATEGORIAS_AUD[x.categoria] || x.categoria}</span></td>
            <td>${ACOES_ALERTA.includes(x.acao) ? `<span class="selo cancelada">${esc(ROTULO_ACAO[x.acao] || x.acao)}</span>` : esc(ROTULO_ACAO[x.acao] || x.acao)}</td>
            <td>${esc(x.detalhe || '')}</td>
            <td class="dica">${esc(x.ip || '')}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
      <div class="paginacao">
        <span class="dica">${r.total} registro(s) · página ${r.pagina} de ${r.paginas}</span>
        <span>
          <button class="btn pequeno secundario" data-acao="audPagina" data-delta="-1" ${r.pagina <= 1 ? 'disabled' : ''}>‹ Anteriores</button>
          <button class="btn pequeno secundario" data-acao="audPagina" data-delta="1" ${r.pagina >= r.paginas ? 'disabled' : ''}>Mais antigos ›</button>
        </span>
      </div>` : '<p class="vazio-msg">Nenhum registro com estes filtros.</p>'}
    </section>`;
  const mudar = (campo) => (e) => { f[campo] = e.target.value; f.pagina = 1; if (f.de > f.ate) f[campo === 'de' ? 'ate' : 'de'] = f[campo]; renderizar(); };
  $('#aud-de').addEventListener('change', mudar('de'));
  $('#aud-ate').addEventListener('change', mudar('ate'));
  $('#aud-usuario').addEventListener('change', mudar('usuario'));
  $('#aud-categoria').addEventListener('change', mudar('categoria'));
  let espera;
  $('#aud-busca').addEventListener('input', (e) => { clearTimeout(espera); espera = setTimeout(() => { f.q = e.target.value.trim(); f.pagina = 1; renderizar(); }, 400); });
}

async function exportarAuditoria() {
  const resp = await fetch(`/api/admin/auditoria.csv?${consultaAuditoria({ ...estado.aud, pagina: '' })}`, { headers: { Authorization: `Bearer ${token.get()}` } });
  if (!resp.ok) throw new Error('Não foi possível exportar a auditoria.');
  const url = URL.createObjectURL(await resp.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: `ssc-auditoria-${estado.aud.de}_a_${estado.aud.ate}.csv` });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ===================== CONFIGURAÇÕES =====================
// Horas cheias e meias de 05:00 a 23:00
const opcoesHora = (atual) => Array.from({ length: 37 }, (_, i) => {
  const h = `${String(5 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
  return `<option value="${h}" ${h === atual ? 'selected' : ''}>${h}</option>`;
}).join('');
async function renderConfig() {
  const c = await api('/admin/config');
  conteudo.innerHTML = `
    <div class="cabecalho"><div><h1>Configurações</h1><div class="subtitulo">Valem para todos os computadores, TVs e totens da clínica · SSC versão ${esc(c._versao || '')}</div></div></div>
    <form id="form-config" class="cartao form-secoes">
      <fieldset>
        <legend>Clínica</legend>
        <label>Nome da clínica <input name="nome_clinica" required maxlength="80" value="${esc(c.nome_clinica)}"></label>
      </fieldset>
      <fieldset>
        <legend>TV de chamadas</legend>
      <label>Nome do paciente na TV (senhas de consultório)
        <select name="tv_nome_formato">
          <option value="abreviado" ${c.tv_nome_formato === 'abreviado' ? 'selected' : ''}>Abreviado — "Maria S." (recomendado / LGPD)</option>
          <option value="completo" ${c.tv_nome_formato === 'completo' ? 'selected' : ''}>Completo</option>
          <option value="oculto" ${c.tv_nome_formato === 'oculto' ? 'selected' : ''}>Não exibir (somente a senha)</option>
          <option value="campainha" ${c.tv_nome_formato === 'campainha' ? 'selected' : ''}>Apenas campainha (somente a senha na tela, sem voz)</option>
        </select>
      </label>
      <label class="linha-check"><input type="checkbox" name="tv_voz" ${c.tv_voz === '1' ? 'checked' : ''}> Anunciar chamadas por voz na TV</label>
      </fieldset>
      <fieldset>
        <legend>Totem</legend>
        <label>Mensagem abaixo de "Bem-vindo(a)!" <input name="totem_mensagem" maxlength="120" value="${esc(c.totem_mensagem)}" placeholder="Escolha o tipo de atendimento"></label>
        <label class="linha-check"><input type="checkbox" name="totem_impressao" ${c.totem_impressao === '1' ? 'checked' : ''}> Imprimir senha no totem</label>
      </fieldset>
      <fieldset>
        <legend>Agenda</legend>
        <p class="dica">Horários oferecidos ao marcar uma consulta. Fora deles ainda é possível marcar um encaixe.</p>
      <div class="grade formulario">
        <label>Primeiro horário <select name="agenda_inicio">${opcoesHora(c.agenda_inicio)}</select></label>
        <label>Último horário termina às <select name="agenda_fim">${opcoesHora(c.agenda_fim)}</select></label>
        <label>Duração de cada consulta
          <select name="agenda_intervalo">${[10, 15, 20, 30, 40, 45, 60].map((m) => `<option value="${m}" ${Number(c.agenda_intervalo) === m ? 'selected' : ''}>${m} minutos</option>`).join('')}</select>
        </label>
      </div>
      </fieldset>
      <fieldset class="secao-larga">
        <legend>Privacidade (LGPD), segurança e backup</legend>
        <div class="duas-colunas">
        <div>
        <label>Apagar nomes e contatos de pacientes depois de
          <select name="retencao_dias">${[[90, '90 dias'], [180, '6 meses'], [365, '1 ano'], [730, '2 anos'], [1825, '5 anos'], [0, 'Nunca apagar']]
            .map(([v, t]) => `<option value="${v}" ${Number(c.retencao_dias) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        </label>
        <p class="dica">Senhas e agendamentos mais antigos que o prazo ficam sem o nome, o telefone, o documento e as observações. Os números dos relatórios continuam.</p>
        <label>Bloquear o painel após ficar sem uso por
          <select name="inatividade_min">${[5, 10, 15, 30, 60].map((m) => `<option value="${m}" ${Number(c.inatividade_min) === m ? 'selected' : ''}>${m} minutos</option>`).join('')}</select>
        </label>
        <p class="dica">Sem teclado, mouse ou toque nesse tempo, a sessão é encerrada e a tela pede a senha de novo. Fechar o navegador também exige a senha, e cada login vale no máximo 12 horas.</p>
        </div>
        <p class="dica">Backup automático diário: ${c._backup?.ultimo ? `último em <strong>${dataBR(c._backup.ultimo)}</strong>` : '<strong>ainda não feito</strong>'}, guardando os últimos ${c._backup?.dias || 14} dias em <code>${esc(c._backup?.pasta || '')}</code>. Copie essa pasta para fora deste computador regularmente.</p>
        </div>
      </fieldset>
      <div class="rodape-form"><button class="btn" type="submit">Salvar configurações</button></div>
    </form>`;
  $('#form-config').addEventListener('submit', (ev) => {
    ev.preventDefault();
    executar(async () => {
      const f = ev.target;
      await api('/admin/config', {
        metodo: 'PUT',
        corpo: {
          nome_clinica: f.nome_clinica.value,
          tv_nome_formato: f.tv_nome_formato.value,
          tv_voz: f.tv_voz.checked ? '1' : '0',
          totem_mensagem: f.totem_mensagem.value,
          totem_impressao: f.totem_impressao.checked ? '1' : '0',
          agenda_inicio: f.agenda_inicio.value,
          agenda_fim: f.agenda_fim.value,
          agenda_intervalo: f.agenda_intervalo.value,
          retencao_dias: f.retencao_dias.value,
          inatividade_min: f.inatividade_min.value,
        },
      });
      estado.config = await api('/config');
      avisar('Configurações salvas.', 'ok');
    });
  });
}

// Chamar outra senha finaliza a atual. No guichê, avisa se a senha atual ainda não foi encaminhada.
function confirmarTrocaDoAtual(proximoCodigo) {
  const atual = estado._atual;
  if (!atual || estado._filaAtual !== 'recepcao' || atual.status !== 'chamada') return true;
  return confirmar(`${atual.codigo} ainda não foi encaminhada ao consultório.\nFinalizar ${atual.codigo} e chamar ${proximoCodigo || 'a próxima'}?`);
}

// ===================== ações (delegação de cliques) =====================
const acoes = {
  aba: ({ id }) => {
    estado.aba = id;
    localStorage.setItem('ssc_aba', id);
    montarMenu();
    renderizar();
  },
  fecharModal,
  sair: () => executar(async () => { await api('/auth/logout', { metodo: 'POST' }).catch(() => {}); fecharModal({ forcar: true }); sairLocal(); }),
  trocarSenha: () => abrirModal({
    titulo: 'Trocar minha senha',
    corpo: `
      <label>Senha atual <input name="atual" type="password" required autocomplete="current-password"></label>
      ${camposNovaSenha()}
      <p class="dica">Os outros computadores em que você estiver conectado serão desconectados.</p>`,
    aoConfirmar: async (d) => { await salvarNovaSenha(d); avisar('Senha alterada.', 'ok'); },
  }),

  proxima: () => executar(async () => {
    if (!confirmarTrocaDoAtual(estado._proxima?.codigo)) return;
    const s = await api('/senhas/proxima', { metodo: 'POST', corpo: { local_id: estado.localId } });
    avisar(`Chamando ${s.codigo}`, 'ok');
    renderizar();
  }),
  chamar: ({ id }) => executar(async () => {
    const alvo = estado._senhasFila?.find((x) => x.id === Number(id));
    if (!confirmarTrocaDoAtual(alvo?.codigo)) return;
    const s = await api(`/senhas/${id}/chamar`, { metodo: 'POST', corpo: { local_id: estado.localId } });
    avisar(`Chamando ${s.codigo}`, 'ok');
    renderizar();
  }),
  rechamar: ({ id }) => executar(async () => {
    await api(`/senhas/${id}/chamar`, { metodo: 'POST', corpo: { local_id: estado.localId } });
    avisar('Chamada repetida na TV.', 'ok');
    renderizar();
  }),
  status: ({ id, status }) => executar(async () => {
    if (status === 'cancelada' && !confirmar('Cancelar esta senha?')) return;
    const s = await api(`/senhas/${id}/status`, { metodo: 'POST', corpo: { status } });
    renderizar();
    if (['ausente', 'cancelada'].includes(status) && estado.aba === 'atendimento') {
      const codigo = s?.codigo || 'Senha';
      avisar(`${codigo} ${status === 'ausente' ? 'marcada como ausente' : 'cancelada'}.`, 'ok', {
        rotulo: 'Desfazer',
        aoClicar: () => executar(async () => {
          await api(`/senhas/${id}/status`, { metodo: 'POST', corpo: { status: 'aguardando' } });
          avisar(`${codigo} voltou para a fila.`, 'ok');
          renderizar();
        }),
      });
    }
  }),
  escolherLocal: ({ id }) => {
    estado.localId = Number(id) || null;
    localStorage.setItem('ssc_local', estado.localId || '');
    renderizar();
  },
  encaminhar: ({ id }) => executar(() => modalEncaminhar(Number(id))),
  senhaRecepcao: ({ prioridade }) => executar(async () => {
    const s = await api('/senhas', { metodo: 'POST', corpo: { fila: 'recepcao', prioridade: prioridade === '1' } });
    mostrarResultado(s);
  }),

  diaCalendario: ({ data }) => { estado.dataAgenda = data; renderizar(); },
  mesAgenda: ({ delta }) => {
    const d = dataLocal(estado.dataAgenda);
    const alvo = new Date(d.getFullYear(), d.getMonth() + Number(delta), 1, 12);
    // mantém o dia, limitado ao último dia do mês de destino
    alvo.setDate(Math.min(d.getDate(), new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()));
    estado.dataAgenda = hojeISO(alvo);
    renderizar();
  },
  novoAgendamento: () => modalAgendamento(),
  editarAgendamento: ({ id }) => modalAgendamento(estado._agenda.find((a) => a.id === Number(id))),
  checkin: ({ id }) => modalCheckin(estado._agenda.find((a) => a.id === Number(id))),
  statusAgendamento: ({ id, status }) => executar(async () => {
    const ag = estado._agenda?.find((x) => x.id === Number(id));
    const quem = ag ? ` de ${ag.paciente} às ${ag.hora}` : '';
    if (status === 'cancelado' && !confirmar(`Desmarcar a consulta${quem}?`)) return;
    if (status === 'faltou' && !confirmar(`Registrar falta na consulta${quem}?`)) return;
    await api(`/agendamentos/${id}/status`, { metodo: 'POST', corpo: { status } });
    renderizar();
  }),

  editarProfissional: ({ id }) => modalProfissional(id ? estado.profissionais.find((p) => p.id === Number(id)) : null),
  editarLocal: ({ id }) => modalLocal(id ? estado.locais.find((l) => l.id === Number(id)) : null),
  editarUsuario: ({ id }) => modalUsuario(id ? estado._usuarios.find((u) => u.id === Number(id)) : null),
  audPreset: ({ dias }) => {
    const d = new Date(); d.setDate(d.getDate() - (Number(dias) - 1));
    Object.assign(estado.aud, { de: hojeISO(d), ate: hojeISO(), pagina: 1 });
    renderizar();
  },
  audPagina: ({ delta }) => { estado.aud.pagina += Number(delta); renderizar(); },
  audLimpar: () => { Object.assign(estado.aud, { usuario: '', categoria: '', q: '', pagina: 1 }); renderizar(); },
  audExportar: () => executar(async () => { await exportarAuditoria(); avisar('Auditoria exportada.', 'ok'); }),
  redeCiente: () => executar(async () => { await api('/admin/rede/ciente', { metodo: 'POST' }); await avisoDeRede(); }),
  audVerificar: () => executar(async () => { estado.audIntegridade = await api('/admin/auditoria/integridade'); renderizar(); }),
  encerrarDia: () => executar(async () => {
    const { total } = await api('/admin/pendentes');
    if (!total) { avisar('Nenhuma senha pendente.', 'ok'); renderizar(); return; }
    if (!confirmar(`Cancelar ${total} senha${total === 1 ? '' : 's'} pendente${total === 1 ? '' : 's'} (hoje e dias anteriores)?
Elas sairão da fila e da TV.`)) return;
    const r = await api('/admin/encerrar-dia', { metodo: 'POST' });
    avisar(`${r.encerradas} senha(s) encerrada(s).`, 'ok');
    renderizar();
  }),
};

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-acao]');
  if (!el || el.disabled) return;
  const fn = acoes[el.dataset.acao];
  if (fn) { ev.preventDefault(); fn(el.dataset, el); }
});

iniciarSeletores();
iniciarCamposData();
iniciar();
