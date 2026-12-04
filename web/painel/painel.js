// Painel (PC): agenda, emissão de senhas para consultório, chamadas e administração
import { api, esc, avisar, token, hojeISO, hora, dataBR, minutosDesde, selo } from '/shared/util.js';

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
};

const ABAS = [
  { grupo: 'Operação' },
  { id: 'atendimento', nome: 'Atendimento', icone: '📣', nivel: 1, render: renderAtendimento, aoVivo: true },
  { id: 'agenda', nome: 'Agenda', icone: '📅', nivel: 1, render: renderAgenda, aoVivo: true },
  { id: 'emitir', nome: 'Emitir senha', icone: '🎟️', nivel: 1, render: renderEmitir },
  { id: 'senhas', nome: 'Senhas do dia', icone: '📋', nivel: 1, render: renderSenhas, aoVivo: true },
  { grupo: 'Gestão', nivel: 2 },
  { id: 'relatorios', nome: 'Relatórios', icone: '📊', nivel: 2, render: renderRelatorios },
  { id: 'locais', nome: 'Guichês e consultórios', icone: '🚪', nivel: 2, render: renderLocais },
  { id: 'usuarios', nome: 'Usuários', icone: '👥', nivel: 2, render: renderUsuarios },
  { grupo: 'Sistema', nivel: 3 },
  { id: 'config', nome: 'Configurações', icone: '⚙️', nivel: 3, render: renderConfig },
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
function abrirModal({ titulo, corpo, ok = 'Salvar', aoConfirmar }) {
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
    `<option value="${l.id}" ${Number(selecionado) === l.id ? 'selected' : ''}>${esc(l.nome)}${l.profissional ? ` — ${esc(l.profissional)}` : ''}</option>`),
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
  $('#app-clinica').textContent = estado.config.nome_clinica || '';
  await carregarLocais();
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

function montarMenu() {
  $('#menu').innerHTML = ABAS.filter((a) => pode(nivelNome(a.nivel))).map((a) => (a.grupo
    ? `<div class="grupo">${esc(a.grupo)}</div>`
    : `<button data-acao="aba" data-id="${a.id}" class="${a.id === estado.aba ? 'ativo' : ''}">${a.icone} ${esc(a.nome)}</button>`)).join('');
}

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
  socket.on('connect', () => { status.textContent = '● conectado'; status.classList.remove('off'); });
  socket.on('disconnect', () => { status.textContent = '● sem conexão'; status.classList.add('off'); });
  socket.on('atualizacao', () => {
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
async function renderAtendimento() {
  const local = localAtual();
  const opcoesLocais = ['guiche', 'consultorio'].map((tipo) => `
    <optgroup label="${tipo === 'guiche' ? 'Guichês (recepção)' : 'Consultórios'}">
      ${estado.locais.filter((l) => l.tipo === tipo && l.ativo).map((l) => `<option value="${l.id}" ${l.id === estado.localId ? 'selected' : ''}>${esc(l.nome)}</option>`).join('')}
    </optgroup>`).join('');

  let html = `
    <div class="cabecalho">
      <h1>Atendimento</h1>
      <div class="ferramentas">
        <label style="flex-direction:row;align-items:center;gap:.5rem">Meu local:
          <select id="sel-local"><option value="">Selecione…</option>${opcoesLocais}</select>
        </label>
      </div>
    </div>`;

  if (!local) {
    conteudo.innerHTML = `${html}<div class="cartao vazio-msg">Selecione o guichê ou consultório em que você está atendendo.</div>`;
    ligarSeletorLocal();
    return;
  }

  const fila = local.tipo === 'guiche' ? 'recepcao' : 'consultorio';
  const senhas = await api(`/senhas?fila=${fila}&status=aguardando,chamada,em_atendimento`);
  const atual = senhas.find((s) => s.local_id === local.id && ['chamada', 'em_atendimento'].includes(s.status));
  let aguardando = senhas.filter((s) => s.status === 'aguardando');
  let outras = 0;
  if (fila === 'consultorio') {
    const minhas = aguardando.filter((s) => !s.consultorio_id || s.consultorio_id === local.id);
    outras = aguardando.length - minhas.length;
    aguardando = minhas;
  }

  html += atual ? `
    <div class="atual">
      <div>
        <div class="codigo-grande">${esc(atual.codigo)}</div>
        <div class="detalhes">
          ${atual.paciente ? `<strong>${esc(atual.paciente)}</strong> · ` : ''}
          ${atual.prioridade ? 'Preferencial · ' : ''}${atual.status === 'chamada' ? `Chamada ${atual.vezes_chamada}x às ${hora(atual.chamada_em)}` : 'Em atendimento'}
        </div>
      </div>
      <div class="botoes">
        <button class="btn secundario" data-acao="rechamar" data-id="${atual.id}">🔁 Chamar novamente</button>
        ${atual.status === 'chamada' ? `<button class="btn secundario" data-acao="status" data-status="em_atendimento" data-id="${atual.id}">▶ Iniciar atendimento</button>` : ''}
        ${fila === 'recepcao' ? `<button class="btn alerta" data-acao="encaminhar" data-id="${atual.id}">➜ Encaminhar ao consultório</button>` : ''}
        <button class="btn sucesso" data-acao="status" data-status="finalizada" data-id="${atual.id}">✔ Finalizar</button>
        <button class="btn perigo" data-acao="status" data-status="ausente" data-id="${atual.id}">Ausente</button>
      </div>
    </div>` : `<div class="atual livre"><div>Nenhuma senha em atendimento em <strong>${esc(local.nome)}</strong>.</div></div>`;

  html += `
    <div class="chamar-proxima">
      <button class="btn grande" data-acao="proxima" ${aguardando.length ? '' : 'disabled'}>📣 Chamar próxima senha</button>
      <span class="contagem">${aguardando.length} aguardando${outras ? ` · ${outras} para outros consultórios` : ''}</span>
    </div>
    <div class="cartao">
      <h2>Fila ${fila === 'recepcao' ? 'da recepção (totem)' : `do ${esc(local.nome)}`}</h2>
      ${aguardando.length ? `
      <div class="tabela-rolagem"><table class="tabela">
        <thead><tr><th>Senha</th>${fila === 'consultorio' ? '<th>Paciente</th>' : ''}<th>Tipo</th><th>Emitida</th><th>Espera</th><th></th></tr></thead>
        <tbody>${aguardando.map((s) => `
          <tr>
            <td class="codigo">${esc(s.codigo)}</td>
            ${fila === 'consultorio' ? `<td>${esc(s.paciente || '')}</td>` : ''}
            <td>${s.prioridade ? '<span class="selo preferencial">Preferencial</span>' : 'Normal'}</td>
            <td>${hora(s.criada_em)}</td>
            <td>${minutosDesde(s.criada_em)} min</td>
            <td><div class="acoes">
              <button class="btn pequeno" data-acao="chamar" data-id="${s.id}">Chamar</button>
              <button class="btn pequeno secundario" data-acao="status" data-status="cancelada" data-id="${s.id}">Cancelar</button>
            </div></td>
          </tr>`).join('')}
        </tbody>
      </table></div>` : '<p class="vazio-msg">Ninguém aguardando no momento.</p>'}
    </div>`;

  conteudo.innerHTML = html;
  ligarSeletorLocal();
}

function ligarSeletorLocal() {
  $('#sel-local')?.addEventListener('change', (e) => {
    estado.localId = Number(e.target.value) || null;
    localStorage.setItem('ssc_local', estado.localId || '');
    renderizar();
  });
}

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
          ${agenda.map((a) => `<option value="${a.id}">${esc(a.hora)} · ${esc(a.paciente)}${a.consultorio_nome ? ` · ${esc(a.consultorio_nome)}` : ''}</option>`).join('')}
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

// ===================== AGENDA =====================
async function renderAgenda() {
  const lista = await api(`/agendamentos?data=${estado.dataAgenda}`);
  const ehHoje = estado.dataAgenda === hojeISO();
  conteudo.innerHTML = `
    <div class="cabecalho">
      <h1>Agenda</h1>
      <div class="ferramentas">
        <button class="btn secundario" data-acao="diaAgenda" data-delta="-1">◀</button>
        <input type="date" id="data-agenda" value="${estado.dataAgenda}">
        <button class="btn secundario" data-acao="diaAgenda" data-delta="1">▶</button>
        <button class="btn secundario" data-acao="diaAgenda" data-delta="0">Hoje</button>
        <button class="btn" data-acao="novoAgendamento">+ Novo agendamento</button>
      </div>
    </div>
    <div class="cartao">
      <h2>${dataBR(estado.dataAgenda)} · ${lista.length} agendamento(s)</h2>
      ${lista.length ? `
      <div class="tabela-rolagem"><table class="tabela">
        <thead><tr><th>Hora</th><th>Paciente</th><th>Telefone</th><th>Consultório</th><th>Status</th><th>Senha</th><th></th></tr></thead>
        <tbody>${lista.map((a) => `
          <tr>
            <td><strong>${esc(a.hora)}</strong></td>
            <td>${esc(a.paciente)}${a.observacoes ? `<div class="dica">${esc(a.observacoes)}</div>` : ''}</td>
            <td>${esc(a.telefone || '')}</td>
            <td>${esc(a.consultorio_nome || '—')}</td>
            <td>${selo(a.status)}</td>
            <td>${a.senha_codigo ? `<span class="codigo">${esc(a.senha_codigo)}</span> ${selo(a.senha_status)}` : ''}</td>
            <td><div class="acoes">
              ${ehHoje && !a.senha_id && ['agendado', 'faltou'].includes(a.status) ? `<button class="btn pequeno sucesso" data-acao="checkin" data-id="${a.id}">Check-in</button>` : ''}
              ${!a.senha_id ? `<button class="btn pequeno secundario" data-acao="editarAgendamento" data-id="${a.id}">Editar</button>` : ''}
              ${a.status === 'agendado' ? `<button class="btn pequeno secundario" data-acao="statusAgendamento" data-status="faltou" data-id="${a.id}">Faltou</button>
                <button class="btn pequeno secundario" data-acao="statusAgendamento" data-status="cancelado" data-id="${a.id}">Cancelar</button>` : ''}
              ${['faltou', 'cancelado'].includes(a.status) ? `<button class="btn pequeno secundario" data-acao="statusAgendamento" data-status="agendado" data-id="${a.id}">Reabrir</button>` : ''}
            </div></td>
          </tr>`).join('')}
        </tbody>
      </table></div>` : '<p class="vazio-msg">Nenhum agendamento neste dia.</p>'}
    </div>`;
  estado._agenda = lista;
  $('#data-agenda').addEventListener('change', (e) => { estado.dataAgenda = e.target.value || hojeISO(); renderizar(); });
}

function modalAgendamento(a = null) {
  abrirModal({
    titulo: a ? 'Editar agendamento' : 'Novo agendamento',
    corpo: `
      <label>Nome do paciente <input name="paciente" required maxlength="120" value="${esc(a?.paciente || '')}"></label>
      <div class="grade formulario">
        <label>Telefone <input name="telefone" maxlength="30" value="${esc(a?.telefone || '')}"></label>
        <label>Documento (CPF/cartão) <input name="documento" maxlength="30" value="${esc(a?.documento || '')}"></label>
      </div>
      <div class="grade formulario">
        <label>Data <input type="date" name="data" required value="${esc(a?.data || estado.dataAgenda)}"></label>
        <label>Horário <input type="time" name="hora" required value="${esc(a?.hora || '')}"></label>
      </div>
      <label>Consultório <select name="consultorio_id">${opcoesConsultorio(a?.consultorio_id)}</select></label>
      <label>Observações <textarea name="observacoes" rows="2" maxlength="500">${esc(a?.observacoes || '')}</textarea></label>`,
    aoConfirmar: async (d) => {
      await api(a ? `/agendamentos/${a.id}` : '/agendamentos', { metodo: a ? 'PUT' : 'POST', corpo: d });
      avisar('Agendamento salvo.', 'ok');
      estado.dataAgenda = d.data;
      if (estado.aba === 'agenda') renderizar();
    },
  });
}

function modalCheckin(a) {
  abrirModal({
    titulo: `Check-in: ${a.paciente}`,
    ok: 'Gerar senha',
    corpo: `
      <p>Consultório: <strong>${esc(a.consultorio_nome || 'qualquer')}</strong> · Horário ${esc(a.hora)}</p>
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
      <label>Profissional (opcional, só consultórios) <input name="profissional" maxlength="80" value="${esc(l?.profissional || '')}" placeholder="Ex.: Dra. Ana Souza"></label>
      <label class="linha-check"><input type="checkbox" name="ativo" ${!l || l.ativo ? 'checked' : ''}> Ativo</label>`,
    aoConfirmar: async (d) => {
      await api(l ? `/locais/${l.id}` : '/locais', { metodo: l ? 'PUT' : 'POST', corpo: d });
      avisar('Local salvo.', 'ok');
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
async function renderConfig() {
  const c = await api('/admin/config');
  conteudo.innerHTML = `
    <div class="cabecalho"><h1>Configurações</h1></div>
    <form id="form-config" class="cartao modal-corpo" style="max-width:640px">
      <label>Nome da clínica <input name="nome_clinica" required maxlength="80" value="${esc(c.nome_clinica)}"></label>
      <label>Nome do paciente na TV (senhas de consultório)
        <select name="tv_nome_formato">
          <option value="abreviado" ${c.tv_nome_formato === 'abreviado' ? 'selected' : ''}>Abreviado — "Maria S." (recomendado / LGPD)</option>
          <option value="completo" ${c.tv_nome_formato === 'completo' ? 'selected' : ''}>Completo</option>
          <option value="oculto" ${c.tv_nome_formato === 'oculto' ? 'selected' : ''}>Não exibir (somente a senha)</option>
        </select>
      </label>
      <label class="linha-check"><input type="checkbox" name="tv_voz" ${c.tv_voz === '1' ? 'checked' : ''}> Anunciar chamadas por voz na TV</label>
      <label>Mensagem do totem <input name="totem_mensagem" maxlength="120" value="${esc(c.totem_mensagem)}"></label>
      <label class="linha-check"><input type="checkbox" name="totem_impressao" ${c.totem_impressao === '1' ? 'checked' : ''}> Imprimir senha no totem</label>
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
        },
      });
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
  encaminhar: ({ id }) => executar(() => modalEncaminhar(Number(id))),
  senhaRecepcao: ({ prioridade }) => executar(async () => {
    const s = await api('/senhas', { metodo: 'POST', corpo: { fila: 'recepcao', prioridade: prioridade === '1' } });
    mostrarResultado(s);
  }),

  diaAgenda: ({ delta }) => {
    if (delta === '0') estado.dataAgenda = hojeISO();
    else {
      const d = new Date(`${estado.dataAgenda}T12:00:00`);
      d.setDate(d.getDate() + Number(delta));
      estado.dataAgenda = hojeISO(d);
    }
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

iniciar();
