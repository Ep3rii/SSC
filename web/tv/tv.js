// Tela da TV: exibe e anuncia as chamadas da recepção (totem) e dos consultórios (painel)
// Parâmetros de URL opcionais:
//   ?fila=recepcao | ?fila=consultorio  -> mostra só uma fila (para usar duas TVs)
//   ?som=auto  -> não exibe o aviso "ativar som" (use com Chrome em modo quiosque)
//   ?som=off   -> TV muda (sem campainha nem voz)
import { api, esc } from '/shared/util.js';
import '/shared/pwa.js';

const params = new URLSearchParams(location.search);
const filaUnica = ['recepcao', 'consultorio'].includes(params.get('fila')) ? params.get('fila') : null;
const modoSom = params.get('som') || 'manual';
let config = { tv_voz: true };

const $ = (s) => document.querySelector(s);

// ---------------- relógio: "sex, 04 dez" + "14:35" ----------------
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function tique() {
  const d = new Date();
  $('#data').textContent = `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${MESES[d.getMonth()]}`;
  $('#hora').textContent = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
tique();
setInterval(tique, 1000);

// ---------------- renderização ----------------
function blocoChamada(c) {
  return `
    <div class="rotulo">SENHA</div>
    <div class="codigo">${esc(c.codigo)}</div>
    ${c.paciente ? `<div class="paciente">${esc(c.paciente)}</div>` : ''}
    <div class="traco"></div>
    <div class="local">${esc(c.local || '')}</div>
    ${c.profissional ? `<div class="profissional">${esc(c.profissional)}</div>` : ''}`;
}

let ultimaChave = null;
function renderizar(estado) {
  const filas = filaUnica ? [filaUnica] : ['recepcao', 'consultorio'];
  const chamadas = filas.flatMap((f) => estado[f] || [])
    .sort((a, b) => (b.chamada_em || '').localeCompare(a.chamada_em || '') || b.id - a.id);
  const [atual, ...anteriores] = chamadas;
  const el = $('#atual');
  if (atual) {
    const chave = `${atual.id}-${atual.vezes_chamada}`;
    el.className = 'chamada-atual';
    el.innerHTML = blocoChamada(atual);
    compactarSeNaoCouber(el);
    if (ultimaChave && ultimaChave !== chave) { void el.offsetWidth; el.classList.add('nova'); }
    ultimaChave = chave;
  } else {
    el.className = 'chamada-atual vazio';
    el.innerHTML = '<img class="simbolo" src="/shared/marca/ssc-simbolo-cor.svg" alt=""><p>Aguardando chamadas</p>';
  }
  $('#historico').innerHTML = anteriores.slice(0, 3).map((c) => `
    <li class="${c.prioridade ? 'preferencial' : c.agendada ? 'agendada' : ''}">
      <span class="h-codigo">${esc(c.codigo)}</span>
      <span class="h-local">${esc(c.local || '')}</span>
      ${c.paciente ? `<span class="h-paciente">${esc(c.paciente)}</span>` : ''}
    </li>`).join('');
  limitarHistorico();
}

// Local ou nome muito longo: usa a versão compacta; no histórico, tira cartões que não cabem
function compactarSeNaoCouber(el) {
  el.classList.remove('compacta');
  if (el.scrollHeight > el.clientHeight + 2) el.classList.add('compacta');
}
function limitarHistorico() {
  const lista = $('#historico');
  while (lista.children.length > 1 && lista.scrollHeight > lista.clientHeight + 2) lista.lastElementChild.remove();
}

async function atualizar() {
  try {
    renderizar(await api('/tv'));
  } catch (e) {
    console.error(e);
  }
}

let timerAtualizar;
const atualizarEmBreve = () => { clearTimeout(timerAtualizar); timerAtualizar = setTimeout(atualizar, 300); };

async function carregarConfig() {
  try {
    config = await api('/config');
    $('#nome-clinica').textContent = config.nome_clinica;
    $('#mensagem-rodape').textContent = config.tv_voz && modoSom !== 'off' ? 'Fique atento à TV e ao chamado por voz' : 'Fique atento à TV';
    document.title = `${config.nome_clinica} - TV`;
  } catch (e) { console.error(e); }
}

// ---------------- som ----------------
let audioCtx = null;
function liberarAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  audioCtx?.resume();
  if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
}

function campainha() {
  if (!audioCtx || modoSom === 'off') return Promise.resolve();
  const notas = [[784, 0], [659, 0.35], [523, 0.7]];
  const t0 = audioCtx.currentTime + 0.05;
  for (const [freq, atraso] of notas) {
    const osc = audioCtx.createOscillator();
    const ganho = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    ganho.gain.setValueAtTime(0.0001, t0 + atraso);
    ganho.gain.exponentialRampToValueAtTime(0.5, t0 + atraso + 0.02);
    ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + atraso + 0.9);
    osc.connect(ganho).connect(audioCtx.destination);
    osc.start(t0 + atraso);
    osc.stop(t0 + atraso + 1);
  }
  return esperar(1500);
}

let vozPtBr = null;
function escolherVoz() {
  const vozes = speechSynthesis.getVoices();
  vozPtBr = vozes.find((v) => v.lang === 'pt-BR' && /google|microsoft/i.test(v.name))
    || vozes.find((v) => v.lang === 'pt-BR')
    || vozes.find((v) => v.lang?.startsWith('pt')) || null;
}
if ('speechSynthesis' in window) {
  escolherVoz();
  speechSynthesis.onvoiceschanged = escolherVoz;
}

function falar(texto) {
  if (!('speechSynthesis' in window) || !config.tv_voz || modoSom === 'off') return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'pt-BR';
    if (vozPtBr) u.voice = vozPtBr;
    u.rate = 0.9;
    // Alguns navegadores não disparam onend: garante a continuação
    const limite = setTimeout(resolve, Math.max(4000, texto.length * 110));
    u.onend = u.onerror = () => { clearTimeout(limite); resolve(); };
    speechSynthesis.speak(u);
  });
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// "N012" -> "N 12" para a voz não soletrar os zeros
const codigoFalado = (codigo) => `${codigo[0]}, ${Number.parseInt(codigo.slice(1), 10)}`;

function textoChamada(c) {
  const local = c.local ? `, ${c.local}` : '';
  if (c.fila === 'consultorio' && c.primeiro_nome) return `${c.primeiro_nome}, senha ${codigoFalado(c.codigo)}${local}.`;
  return `Senha ${codigoFalado(c.codigo)}${local}.`;
}

// ---------------- fila de anúncios ----------------
const anuncios = [];
let anunciando = false;

async function processarAnuncios() {
  if (anunciando) return;
  anunciando = true;
  const destaque = $('#destaque');
  while (anuncios.length) {
    const c = anuncios.shift();
    destaque.innerHTML = blocoChamada(c);
    destaque.classList.remove('oculto', 'compacta');
    if (destaque.scrollHeight > destaque.clientHeight + 2) destaque.classList.add('compacta');
    const inicio = Date.now();
    await campainha();
    const texto = textoChamada(c);
    await falar(texto);
    await esperar(400);
    await falar(texto);
    const restante = 6000 - (Date.now() - inicio);
    if (restante > 0) await esperar(restante);
    destaque.classList.add('oculto');
    await esperar(300);
  }
  anunciando = false;
}

// ---------------- tempo real ----------------
const socket = io();
socket.on('connect', () => { $('#conexao').classList.add('oculto'); carregarConfig(); atualizar(); });
socket.on('disconnect', () => $('#conexao').classList.remove('oculto'));
socket.on('atualizacao', atualizarEmBreve);
socket.on('config', carregarConfig);
socket.on('chamada', (c) => {
  atualizarEmBreve();
  if (filaUnica && c.fila !== filaUnica) return;
  anuncios.push(c);
  processarAnuncios();
});

// Garante dados frescos mesmo se algum evento se perder
setInterval(atualizar, 30000);

// ---------------- ativação do som ----------------
if (modoSom === 'manual') {
  const aviso = $('#ativar-som');
  aviso.classList.remove('oculto');
  const ativar = () => {
    liberarAudio();
    aviso.classList.add('oculto');
    document.removeEventListener('keydown', ativar);
  };
  aviso.addEventListener('click', ativar);
  document.addEventListener('keydown', ativar);
} else if (modoSom === 'auto') {
  liberarAudio();
}
console.info('[SSC] TV: para não precisar tocar na tela ao ligar, abra no Chrome em modo quiosque com ?som=auto (veja o README).');
