// Tela da TV: exibe e anuncia as chamadas da recepção (totem) e dos consultórios (painel)
// Parâmetros de URL opcionais:
//   ?fila=recepcao | ?fila=consultorio  -> mostra só uma fila (para usar duas TVs)
//   ?som=auto  -> não exibe o aviso "ativar som" (use com Chrome em modo quiosque)
//   ?som=off   -> TV muda (sem campainha nem voz)
import { api, esc, relogio } from '/shared/util.js';

const params = new URLSearchParams(location.search);
const filaUnica = ['recepcao', 'consultorio'].includes(params.get('fila')) ? params.get('fila') : null;
const modoSom = params.get('som') || 'manual';
let config = { tv_voz: true };

const $ = (s) => document.querySelector(s);
relogio($('#relogio'), { comData: true });

if (filaUnica) {
  $('#colunas').classList.add('unica');
  document.querySelectorAll('.coluna').forEach((c) => c.classList.toggle('oculta', c.dataset.fila !== filaUnica));
}

// ---------------- renderização ----------------
function blocoChamada(c) {
  const partes = [];
  if (c.paciente) partes.push(`<div class="paciente">${esc(c.paciente)}</div>`);
  partes.push(`<div class="codigo">${esc(c.codigo)}</div>`);
  partes.push(`<div class="local">${esc(c.local || '')}</div>`);
  if (c.profissional) partes.push(`<div class="profissional">${esc(c.profissional)}</div>`);
  return partes.join('');
}

let ultimoIdExibido = {};
function renderizar(estado) {
  for (const fila of ['recepcao', 'consultorio']) {
    const coluna = document.querySelector(`.coluna[data-fila="${fila}"]`);
    const [atual, ...anteriores] = estado[fila] || [];
    const elAtual = coluna.querySelector('.atual');
    if (atual) {
      elAtual.className = 'atual';
      elAtual.innerHTML = blocoChamada(atual);
      const chave = `${atual.id}-${atual.vezes_chamada}`;
      if (ultimoIdExibido[fila] && ultimoIdExibido[fila] !== chave) {
        void elAtual.offsetWidth;
        elAtual.classList.add('piscar');
      }
      ultimoIdExibido[fila] = chave;
    } else {
      elAtual.className = 'atual vazio';
      elAtual.innerHTML = '<p>Aguardando chamadas</p>';
    }
    coluna.querySelector('.historico').innerHTML = anteriores.slice(0, 5).map((c) => `
      <li>
        <span class="h-codigo">${esc(c.codigo)}</span>
        <span class="h-nome">${esc(c.paciente || '')}</span>
        <span class="h-local">${esc(c.local || '')}</span>
      </li>`).join('');
  }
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
    destaque.innerHTML = `<div class="rotulo">${c.fila === 'recepcao' ? 'Recepção' : 'Consultório'}</div>${blocoChamada(c)}`;
    destaque.classList.remove('oculto');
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
