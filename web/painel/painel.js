// Painel (PC): agenda, emissão de senhas para consultório, chamadas e administração
import { api, esc, avisar, token, hojeISO, hora, dataBR, minutosDesde, selo } from '/shared/util.js';
import { iniciarSeletores } from '/painel/seletor.js';

const $ = (s) => document.querySelector(s);
const NIVEL = { atendente: 1, gerente: 2, admin: 3 };
const ROTULO_PERFIL = { admin: 'Administrador', gerente: 'Gerente', atendente: 'Atendente' };

const estado = {
  usuario: null,
  config: {},
  locais: [],
  aba: localStorage.getItem('ssc_aba') || 'atendimento',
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
];

const pode = (perfil) => NIVEL[estado.usuario?.perfil] >= NIVEL[perfil];
const conteudo = $('#conteudo');

// ===================== utilidades de UI =====================
function tratarErro(e) {
  if (e.status === 401) { sairLocal(); avisar(e.message, 'erro'); return; }
  avisar(e.message || 'Erro inesperado.', 'erro');
}

async function executar(fn) {
  try { await fn(); } catch (e) { tratarErro(e); }
}

let aoConfirmarModal = null;
function abrirModal({ titulo, corpo, ok = 'Salvar', aoConfirmar, largo = false }) {
  $('#modal-form').classList.toggle('largo', largo);
  $('#modal-titulo').textContent = titulo;
  $('#modal-corpo').innerHTML = corpo;
  $('#modal-ok').textContent = ok;
  aoConfirmarModal = aoConfirmar;
  $('#modal').classList.remove('oculto');
  $('#modal-corpo').querySelector('input:not([type=hidden]):not([readonly]), select, textarea')?.focus();
}
function fecharModal() {
  $('#modal').classList.add('oculto');
  aoConfirmarModal = null;
}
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
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharModal(); });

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
    if (dados.senha === 'admin123') avisar('Você está usando a senha padrão. Troque-a em "Trocar senha".', 'erro');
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
  await Promise.all([carregarLocais(), carregarProfissionais()]);
  if (!ABAS.some((a) => a.id === estado.aba && pode(nivelNome(a.nivel)))) estado.aba = 'atendimento';
  montarMenu();
  renderizar();
  conectarSocket();
}

const nivelNome = (n) => Object.keys(NIVEL).find((k) => NIVEL[k] === (n || 1));

function sairLocal() {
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
(function menuLateral() {
  const lateral = $('#lateral');
  let timer;
  const abrir = () => lateral.classList.add('aberta');
  const fechar = () => { clearTimeout(timer); lateral.classList.remove('aberta'); };
  lateral.addEventListener('mouseenter', () => { clearTimeout(timer); timer = setTimeout(abrir, 300); });
  lateral.addEventListener('mouseleave', fechar);
  lateral.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) abrir(); });
  lateral.addEventListener('focusout', (e) => { if (!lateral.contains(e.relatedTarget)) fechar(); });
  lateral.querySelector('.marca').addEventListener('click', () => lateral.classList.toggle('aberta'));
}());

async function renderizar() {
  const aba = ABAS.find((a) => a.id === estado.aba);
  try {
    await aba.render();
  } catch (e) {
    tratarErro(e);
  }
}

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
    if (!aba?.aoVivo || !estado.usuario) return;
    clearTimeout(timerRender);
    timerRender = setTimeout(renderizar, 250);
  });
  socket.on('config', async () => { estado.config = await api('/config'); $('#app-clinica').textContent = estado.config.nome_clinica; });
}

// Atualiza tempos de espera periodicamente
setInterval(() => { if (estado.usuario && estado.aba === 'atendimento') renderizar(); }, 30000);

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
        <p class="dica" style="margin-bottom:1.2rem">A escolha fica salva neste computador. Para trocar depois, clique no nome do local no topo da tela.</p>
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

  const acoesAtual = atual ? `
      <div class="acoes-atual">
        <button class="btn claro" data-acao="rechamar" data-id="${atual.id}">Rechamar</button>
        <button class="btn claro" data-acao="status" data-status="finalizada" data-id="${atual.id}">Finalizar</button>
        ${atual.status === 'chamada' ? `<button class="btn claro largo" data-acao="status" data-status="em_atendimento" data-id="${atual.id}">Iniciar atendimento</button>` : ''}
        ${fila === 'recepcao' ? `<button class="btn azul largo" data-acao="encaminhar" data-id="${atual.id}">Encaminhar ao consultório</button>` : ''}
      </div>
      <div class="rodape-atual">
        <button class="btn link" data-acao="status" data-status="ausente" data-id="${atual.id}">Marcar como ausente</button>
      </div>` : '';

  conteudo.innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Atendimento</h1>
        <div class="subtitulo">${seletorLocal()}${local.profissional ? `<span>${esc(local.profissional)}</span>` : ''}${conexaoHtml()}</div>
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
          Chamar próxima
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
                <button class="btn pequeno" data-acao="chamar" data-id="${s.id}">Chamar</button>
                <button class="btn pequeno secundario" data-acao="status" data-status="cancelada" data-id="${s.id}" title="Cancelar senha">✕</button>
              </span>
            </li>`).join('')}</ul>` : '<p class="vazio-msg">Ninguém aguardando no momento.</p>'}
        </section>
        <section class="cartao">
          <h2>Agendados hoje <span class="contador">${agendados.length} ${agendados.length === 1 ? 'consulta' : 'consultas'}</span></h2>
          ${agendados.length ? `<div class="lista-agenda">${agendados.map((a) => `
            <span class="a-hora">${esc(a.hora)}</span>
            <span class="a-nome">${esc(a.paciente)}</span>
            <span class="a-extra">${a.senha_codigo ? `Senha ${esc(a.senha_codigo)}` : esc(a.profissional_nome || '')}</span>
            <span class="a-status ${a.status}">${a.status === 'chegou' ? 'Chegou' : 'Agendado'}</span>`).join('')}</div>`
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
  };
  btn.addEventListener('click', () => alternar(menu.classList.contains('oculto')));
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { alternar(false); btn.focus(); } });
}
// fecha o seletor de local ao clicar fora dele
document.addEventListener('click', (e) => {
  const menu = document.getElementById('menu-local');
  if (menu && !menu.classList.contains('oculto') && !e.target.closest('.seletor-local')) {
    menu.classList.add('oculto');
    document.getElementById('btn-local')?.setAttribute('aria-expanded', 'false');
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
    return `<button class="${classes}" data-acao="diaCalendario" data-data="${iso}" aria-label="${diaPorExtenso(iso)}${n ? `, ${n} agendamento(s)` : ''}" ${iso === estado.dataAgenda ? 'aria-current="date"' : ''}>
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
          <h2>${MESES[sel.getMonth()]} ${sel.getFullYear()}</h2>
          <button class="btn secundario icone-btn" data-acao="mesAgenda" data-delta="1" aria-label="Próximo mês">${icone('proximo')}</button>
        </div>
        <div class="cal-grade">
          ${SEMANA.map((s) => `<span class="sem">${s}</span>`).join('')}
          ${celulas}
        </div>
        <button class="btn claro cal-hoje" data-acao="diaCalendario" data-data="${hoje}">Ir para hoje</button>
      </section>
      <section class="cartao dia-agenda">
        <h2><span class="dia-titulo">${diaPorExtenso(estado.dataAgenda)}</span><span class="contador">${doDia.filter((a) => a.status !== 'cancelado').length} agendamento(s)</span></h2>
        ${doDia.length ? `
        <div class="tabela-rolagem"><table class="tabela">
          <thead><tr><th>Hora</th><th>Paciente</th><th>Profissional</th><th>Status</th><th>Senha</th><th></th></tr></thead>
          <tbody>${doDia.map((a) => `
            <tr class="${a.status === 'cancelado' ? 'riscado' : ''}">
              <td><strong>${esc(a.hora)}</strong></td>
              <td>${esc(a.paciente)}${a.telefone ? `<div class="dica">${esc(a.telefone)}</div>` : ''}${a.observacoes ? `<div class="dica">${esc(a.observacoes)}</div>` : ''}</td>
              <td>${esc(a.profissional_nome || '—')}${a.consultorio_nome ? `<div class="dica">${esc(a.consultorio_nome)}</div>` : ''}</td>
              <td>${selo(a.status)}</td>
              <td>${a.senha_codigo ? `<span class="codigo">${esc(a.senha_codigo)}</span><div>${selo(a.senha_status)}</div>` : ''}</td>
              <td><div class="acoes">
                ${estado.dataAgenda === hoje && !a.senha_id && ['agendado', 'faltou'].includes(a.status) ? `<button class="btn pequeno" data-acao="checkin" data-id="${a.id}">Check-in</button>` : ''}
                ${!a.senha_id && a.status !== 'cancelado' ? `<button class="btn pequeno secundario" data-acao="editarAgendamento" data-id="${a.id}">Editar</button>` : ''}
                ${a.status === 'agendado' ? `<button class="btn pequeno secundario" data-acao="statusAgendamento" data-status="faltou" data-id="${a.id}">Faltou</button>
                  <button class="btn pequeno secundario" data-acao="statusAgendamento" data-status="cancelado" data-id="${a.id}">Cancelar</button>` : ''}
                ${['faltou', 'cancelado'].includes(a.status) ? `<button class="btn pequeno secundario" data-acao="statusAgendamento" data-status="agendado" data-id="${a.id}">Reabrir</button>` : ''}
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="vazio-msg">Nenhum agendamento neste dia.<br><button class="btn claro" style="margin-top:1rem" data-acao="novoAgendamento">+ Agendar neste dia</button></div>`}
      </section>
    </div>`;
  estado._agenda = lista;
  $('#filtro-prof').addEventListener('change', (e) => { estado.filtroProf = e.target.value; renderizar(); });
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
        <label>Data <input type="date" name="data" id="ag-data" required value="${esc(a?.data || estado.dataAgenda)}"></label>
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
      await api(a ? `/agendamentos/${a.id}` : '/agendamentos', { metodo: a ? 'PUT' : 'POST', corpo: d });
      avisar(`Agendado: ${dataBR(d.data)} às ${d.hora}.`, 'ok');
      estado.dataAgenda = d.data;
      if (estado.aba === 'agenda') renderizar();
    },
  });

  const elHora = $('#ag-hora');
  const elEncaixe = $('#ag-encaixe');
  const elHorarios = $('#ag-horarios');
  const mostrarEscolha = () => { $('#ag-hora-escolhida').textContent = elHora.value ? `· ${elHora.value}` : ''; };
  const escolher = (h) => {
    elHora.value = h;
    elHorarios.querySelectorAll('.horario').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.h === h)));
    mostrarEscolha();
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
    const agora = new Date();
    const horaAgora = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
    const passado = (h) => data < hojeISO() || (data === hojeISO() && h < horaAgora);
    const horarios = horariosDaAgenda();
    const livres = horarios.filter((h) => !mapa[h] && !passado(h)).length;
    elHorarios.innerHTML = horarios.map((h) => {
      const ocupado = mapa[h];
      const motivo = ocupado ? `Ocupado: ${ocupado}` : passado(h) ? 'Horário já passou' : 'Livre';
      return `<button type="button" class="horario ${ocupado ? 'ocupado' : ''}" role="radio" data-h="${h}" aria-checked="${elHora.value === h}" title="${esc(motivo)}" ${ocupado || passado(h) ? 'disabled' : ''}>${h}</button>`;
    }).join('') + (livres ? '' : '<p class="dica sem-horario">Nenhum horário livre neste dia. Use um encaixe ou escolha outra data.</p>');
    // horário atual fora da grade (ex.: encaixe salvo antes)
    if (elHora.value && !horarios.includes(elHora.value)) elEncaixe.value = elHora.value;
    if (elHora.value && mapa[elHora.value]) escolher('');
  }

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
        <p class="dica" style="margin-top:.8rem">Pacientes agendados: use o botão <strong>Check-in</strong> na Agenda.</p>
      </div>
      <div class="cartao">
        <h2>Resultado</h2>
        <div id="resultado-emissao" class="resultado-senha"><p class="vazio-msg">A senha gerada aparece aqui.</p></div>
        <h2 style="margin-top:1.5rem">Contingência: senha da recepção</h2>
        <p class="dica" style="margin-bottom:.8rem">Use apenas se o totem estiver indisponível.</p>
        <div style="display:flex;gap:.5rem;flex-wrap:wrap">
          <button class="btn secundario" data-acao="senhaRecepcao" data-prioridade="0">Normal (N)</button>
          <button class="btn secundario" data-acao="senhaRecepcao" data-prioridade="1">Preferencial (P)</button>
        </div>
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
    <p>${s.paciente ? `<strong>${esc(s.paciente)}</strong><br>` : ''}${esc(s.consultorio_nome || (s.fila === 'consultorio' ? 'Qualquer consultório' : 'Recepção'))}
    ${s.prioridade ? ' · <span class="selo preferencial">Preferencial</span>' : ''}</p>`;
}

// ===================== SENHAS DO DIA =====================
async function renderSenhas() {
  const lista = await api(`/senhas?data=${estado.dataSenhas}${estado.filtroFila ? `&fila=${estado.filtroFila}` : ''}`);
  lista.sort((a, b) => b.id - a.id);
  conteudo.innerHTML = `
    <div class="cabecalho">
      <h1>Senhas do dia</h1>
      <div class="ferramentas">
        <select id="filtro-fila">
          <option value="">Todas as filas</option>
          <option value="recepcao" ${estado.filtroFila === 'recepcao' ? 'selected' : ''}>Recepção (totem)</option>
          <option value="consultorio" ${estado.filtroFila === 'consultorio' ? 'selected' : ''}>Consultório</option>
        </select>
        <input type="date" id="data-senhas" value="${estado.dataSenhas}">
      </div>
    </div>
    <div class="cartao">
      ${lista.length ? `
      <div class="tabela-rolagem"><table class="tabela">
        <thead><tr><th>Senha</th><th>Fila</th><th>Paciente</th><th>Status</th><th>Emitida</th><th>Chamada</th><th>Local</th><th>Por</th><th></th></tr></thead>
        <tbody>${lista.map((s) => `
          <tr>
            <td class="codigo">${esc(s.codigo)}${s.prioridade ? ' <span class="selo preferencial">P</span>' : ''}</td>
            <td>${s.fila === 'recepcao' ? 'Recepção' : 'Consultório'}</td>
            <td>${esc(s.paciente || '')}${s.consultorio_nome ? `<div class="dica">${esc(s.consultorio_nome)}</div>` : ''}</td>
            <td>${selo(s.status)}</td>
            <td>${hora(s.criada_em)}</td>
            <td>${hora(s.chamada_em)}${s.vezes_chamada > 1 ? ` (${s.vezes_chamada}x)` : ''}</td>
            <td>${esc(s.local_nome || '')}</td>
            <td>${esc(s.chamada_por_nome || '')}</td>
            <td><div class="acoes">
              ${estado.dataSenhas === hojeISO() && ['ausente', 'cancelada'].includes(s.status) ? `<button class="btn pequeno secundario" data-acao="status" data-status="aguardando" data-id="${s.id}">Voltar à fila</button>` : ''}
            </div></td>
          </tr>`).join('')}
        </tbody>
      </table></div>` : '<p class="vazio-msg">Nenhuma senha encontrada.</p>'}
    </div>`;
  $('#filtro-fila').addEventListener('change', (e) => { estado.filtroFila = e.target.value; renderizar(); });
  $('#data-senhas').addEventListener('change', (e) => { estado.dataSenhas = e.target.value || hojeISO(); renderizar(); });
}

// ===================== RELATÓRIOS =====================
async function renderRelatorios() {
  const r = await api(`/relatorios?data=${estado.dataRelatorio}`);
  const soma = (fila, status) => r.porStatus.filter((x) => (!fila || x.fila === fila) && (!status || status.includes(x.status))).reduce((t, x) => t + x.total, 0);
  const esp = (fila) => r.espera.find((e) => e.fila === fila) || {};
  const horas = [...new Set(r.porHora.map((h) => h.hora))];
  const max = Math.max(1, ...r.porHora.map((h) => h.emitidas));
  const agenda = Object.fromEntries(r.agenda.map((a) => [a.status, a.total]));

  conteudo.innerHTML = `
    <div class="cabecalho">
      <h1>Relatórios</h1>
      <div class="ferramentas">
        <input type="date" id="data-rel" value="${estado.dataRelatorio}">
        <button class="btn perigo" data-acao="encerrarDia">Encerrar senhas pendentes</button>
      </div>
    </div>
    <div class="indicadores">
      <div class="indicador"><span>Senhas totem (recepção)</span><strong>${soma('recepcao')}</strong></div>
      <div class="indicador"><span>Senhas consultório</span><strong>${soma('consultorio')}</strong></div>
      <div class="indicador"><span>Finalizadas</span><strong>${soma(null, ['finalizada'])}</strong></div>
      <div class="indicador"><span>Ausentes</span><strong>${soma(null, ['ausente'])}</strong></div>
      <div class="indicador"><span>Ainda na fila</span><strong>${soma(null, ['aguardando'])}</strong></div>
      <div class="indicador"><span>Espera média recepção</span><strong>${esp('recepcao').espera_media_min ?? 0} min</strong></div>
      <div class="indicador"><span>Espera média consultório</span><strong>${esp('consultorio').espera_media_min ?? 0} min</strong></div>
      <div class="indicador"><span>Agendados / faltas</span><strong>${Object.values(agenda).reduce((a, b) => a + b, 0)} / ${agenda.faltou || 0}</strong></div>
    </div>
    <div class="grade duas">
      <div class="cartao">
        <h2>Senhas emitidas por hora</h2>
        ${horas.length ? `<table class="tabela"><tbody>${horas.map((h) => {
          const rec = r.porHora.find((x) => x.hora === h && x.fila === 'recepcao')?.emitidas || 0;
          const con = r.porHora.find((x) => x.hora === h && x.fila === 'consultorio')?.emitidas || 0;
          return `<tr><td style="width:60px"><strong>${h}h</strong></td><td>
            <div class="barra" style="width:${(rec / max) * 100}%" title="Recepção: ${rec}"></div>
            <div class="barra consultorio" style="width:${(con / max) * 100}%;margin-top:3px" title="Consultório: ${con}"></div>
          </td><td style="width:90px" class="dica">${rec} rec · ${con} cons</td></tr>`;
        }).join('')}</tbody></table>` : '<p class="vazio-msg">Sem dados.</p>'}
      </div>
      <div class="cartao">
        <h2>Chamadas por atendente</h2>
        ${r.porUsuario.length ? `<table class="tabela"><thead><tr><th>Atendente</th><th>Fila</th><th>Chamadas</th></tr></thead><tbody>
          ${r.porUsuario.map((u) => `<tr><td>${esc(u.nome)}</td><td>${u.fila === 'recepcao' ? 'Recepção' : 'Consultório'}</td><td>${u.chamadas}</td></tr>`).join('')}
        </tbody></table>` : '<p class="vazio-msg">Sem dados.</p>'}
      </div>
    </div>`;
  $('#data-rel').addEventListener('change', (e) => { estado.dataRelatorio = e.target.value || hojeISO(); renderizar(); });
}

// ===================== LOCAIS =====================
async function renderLocais() {
  await carregarLocais();
  conteudo.innerHTML = `
    <div class="cabecalho">
      <h1>Guichês e consultórios</h1>
      <div class="ferramentas"><button class="btn" data-acao="editarLocal">+ Novo local</button></div>
    </div>
    <div class="cartao">
      <p class="dica" style="margin-bottom:.8rem">Guichês chamam as senhas do totem (recepção). Consultórios chamam as senhas emitidas pelo painel.</p>
      <table class="tabela">
        <thead><tr><th>Nome</th><th>Tipo</th><th>Profissional</th><th>Situação</th><th></th></tr></thead>
        <tbody>${estado.locais.map((l) => `
          <tr>
            <td><strong>${esc(l.nome)}</strong></td>
            <td>${l.tipo === 'guiche' ? 'Guichê' : 'Consultório'}</td>
            <td>${esc(l.profissional || '')}</td>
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
      <div><h1>Profissionais</h1><div class="subtitulo">Médicos, dentistas e demais profissionais que atendem por agendamento</div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarProfissional">+ Novo profissional</button></div>
    </div>
    <div class="cartao">
      <p class="dica" style="margin-bottom:.8rem">O consultório informado é usado no check-in: a senha do paciente vai para a fila desse consultório.</p>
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
      <h1>Usuários</h1>
      <div class="ferramentas"><button class="btn" data-acao="editarUsuario">+ Novo usuário</button></div>
    </div>
    <div class="cartao">
      <p class="dica" style="margin-bottom:.8rem">
        <strong>Administrador</strong>: acesso total. <strong>Gerente</strong>: relatórios, locais e atendentes.
        <strong>Atendente</strong>: agenda, emissão e chamada de senhas.
      </p>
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
      <label>Usuário (login) <input name="usuario" required maxlength="40" value="${esc(u?.usuario || '')}" ${u ? 'readonly' : ''}></label>
      <label>Perfil
        <select name="perfil">${perfis.map((p) => `<option value="${p}" ${u?.perfil === p ? 'selected' : ''}>${ROTULO_PERFIL[p]}</option>`).join('')}</select>
      </label>
      <label>${u ? 'Nova senha <span class="dica">(deixe em branco para manter)</span>' : 'Senha'}
        <input name="senha" type="password" minlength="6" ${u ? '' : 'required'} autocomplete="new-password">
      </label>
      ${u ? `<label class="linha-check"><input type="checkbox" name="ativo" ${u.ativo ? 'checked' : ''}> Ativo</label>` : ''}`,
    aoConfirmar: async (d) => {
      await api(u ? `/usuarios/${u.id}` : '/usuarios', { metodo: u ? 'PUT' : 'POST', corpo: d });
      avisar('Usuário salvo.', 'ok');
      renderizar();
    },
  });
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
    <div class="cabecalho"><h1>Configurações</h1></div>
    <form id="form-config" class="cartao modal-corpo">
      <label>Nome da clínica <input name="nome_clinica" required maxlength="80" value="${esc(c.nome_clinica)}"></label>
      <label>Nome do paciente na TV (senhas de consultório)
        <select name="tv_nome_formato">
          <option value="abreviado" ${c.tv_nome_formato === 'abreviado' ? 'selected' : ''}>Abreviado — "Maria S." (recomendado / LGPD)</option>
          <option value="completo" ${c.tv_nome_formato === 'completo' ? 'selected' : ''}>Completo</option>
          <option value="oculto" ${c.tv_nome_formato === 'oculto' ? 'selected' : ''}>Não exibir (somente a senha)</option>
          <option value="campainha" ${c.tv_nome_formato === 'campainha' ? 'selected' : ''}>Apenas campainha (somente a senha na tela, sem voz)</option>
        </select>
      </label>
      <label class="linha-check"><input type="checkbox" name="tv_voz" ${c.tv_voz === '1' ? 'checked' : ''}> Anunciar chamadas por voz na TV</label>
      <label>Mensagem do totem <input name="totem_mensagem" maxlength="120" value="${esc(c.totem_mensagem)}"></label>
      <label class="linha-check"><input type="checkbox" name="totem_impressao" ${c.totem_impressao === '1' ? 'checked' : ''}> Imprimir senha no totem</label>
      <h2 style="margin:1rem 0 0">Agenda</h2>
      <p class="dica" style="margin-top:-.4rem">Horários oferecidos ao marcar uma consulta. Fora deles ainda é possível marcar um encaixe.</p>
      <div class="grade formulario">
        <label>Primeiro horário <select name="agenda_inicio">${opcoesHora(c.agenda_inicio)}</select></label>
        <label>Último horário termina às <select name="agenda_fim">${opcoesHora(c.agenda_fim)}</select></label>
        <label>Duração de cada consulta
          <select name="agenda_intervalo">${[10, 15, 20, 30, 40, 45, 60].map((m) => `<option value="${m}" ${Number(c.agenda_intervalo) === m ? 'selected' : ''}>${m} minutos</option>`).join('')}</select>
        </label>
      </div>
      <div><button class="btn" type="submit">Salvar configurações</button></div>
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
        },
      });
      estado.config = await api('/config');
      avisar('Configurações salvas.', 'ok');
    });
  });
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
  sair: () => executar(async () => { await api('/auth/logout', { metodo: 'POST' }).catch(() => {}); sairLocal(); }),
  trocarSenha: () => abrirModal({
    titulo: 'Trocar minha senha',
    corpo: `
      <label>Senha atual <input name="atual" type="password" required autocomplete="current-password"></label>
      <label>Nova senha <input name="nova" type="password" minlength="6" required autocomplete="new-password"></label>`,
    aoConfirmar: async (d) => { await api('/auth/trocar-senha', { metodo: 'POST', corpo: d }); avisar('Senha alterada.', 'ok'); },
  }),

  proxima: () => executar(async () => {
    const s = await api('/senhas/proxima', { metodo: 'POST', corpo: { local_id: estado.localId } });
    avisar(`Chamando ${s.codigo}`, 'ok');
    renderizar();
  }),
  chamar: ({ id }) => executar(async () => {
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
    await api(`/senhas/${id}/status`, { metodo: 'POST', corpo: { status } });
    renderizar();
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
    if (status === 'cancelado' && !confirmar('Cancelar este agendamento?')) return;
    await api(`/agendamentos/${id}/status`, { metodo: 'POST', corpo: { status } });
    renderizar();
  }),

  editarProfissional: ({ id }) => modalProfissional(id ? estado.profissionais.find((p) => p.id === Number(id)) : null),
  editarLocal: ({ id }) => modalLocal(id ? estado.locais.find((l) => l.id === Number(id)) : null),
  editarUsuario: ({ id }) => modalUsuario(id ? estado._usuarios.find((u) => u.id === Number(id)) : null),
  encerrarDia: () => executar(async () => {
    if (!confirmar('Cancelar todas as senhas ainda pendentes (aguardando/chamadas) até hoje?')) return;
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
iniciar();
