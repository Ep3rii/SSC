// Bloqueio do painel por inatividade.
// Conta o tempo sem teclado, mouse ou toque (atualizações automáticas da tela não contam como uso).
// Um minuto antes do limite mostra um aviso; no limite, encerra a sessão no servidor e cobre a tela
// com o pedido de senha do mesmo usuário. O servidor também aplica o limite (cabeçalho X-SSC-Ocioso),
// então a sessão vence mesmo se esta página parar de funcionar.
import { api, token, uso } from '/shared/util.js';

const $ = (s) => document.querySelector(s);
const MINUTO = 60000;

let ultimaAtividade = Date.now();
let ultimoEnvio = Date.now();
let limiteMin = 15;
let ativo = false;
let bloqueada = false;
let avisado = false;
let opcoes = {};

uso.segundosOcioso = () => Math.floor((Date.now() - ultimaAtividade) / 1000);
uso.aoEnviar = () => { ultimoEnvio = Date.now(); };

function marcarAtividade() {
  if (bloqueada) return;
  ultimaAtividade = Date.now();
  if (avisado) { avisado = false; $('#aviso-inatividade').classList.add('oculto'); }
}
for (const evento of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll']) {
  document.addEventListener(evento, marcarAtividade, { passive: true, capture: true });
}

setInterval(() => {
  if (!ativo || bloqueada) return;
  const restante = limiteMin * MINUTO - (Date.now() - ultimaAtividade);
  if (restante <= 0) { bloquearTela(); return; }
  if (restante <= MINUTO && !avisado) {
    avisado = true;
    $('#aviso-inatividade').classList.remove('oculto');
  }
  // em uso, mas sem falar com o servidor (ex.: preenchendo um formulário): avisa que a sessão segue em uso
  if (ultimaAtividade > ultimoEnvio && Date.now() - ultimoEnvio > MINUTO) {
    api('/auth/atividade', { metodo: 'POST' }).catch(() => {});
  }
}, 5000);

export const telaBloqueada = () => bloqueada;
export function definirLimite(minutos) { limiteMin = Number(minutos) || 15; }

/** Liga a contagem depois do login. opcoes: { usuario, aoBloquear, aoDesbloquear(resposta), aoTrocarUsuario } */
export function iniciarInatividade({ minutos, ...outras }) {
  opcoes = outras;
  definirLimite(minutos);
  ultimaAtividade = Date.now();
  ultimoEnvio = Date.now();
  avisado = false;
  ativo = true;
  bloqueada = false;
}

export function pararInatividade() {
  ativo = false;
  bloqueada = false;
  avisado = false;
  $('#aviso-inatividade').classList.add('oculto');
  $('#tela-bloqueio').classList.add('oculto');
  $('#tela-app').inert = false;
  document.documentElement.classList.remove('bloqueado');
}

/** Bloqueia a tela. avisarServidor=false quando o próprio servidor já encerrou a sessão. */
export async function bloquearTela({ avisarServidor = true } = {}) {
  if (bloqueada || !ativo) return;
  bloqueada = true;
  $('#aviso-inatividade').classList.add('oculto');
  if (avisarServidor && token.get()) await api('/auth/bloquear', { metodo: 'POST' }).catch(() => {});
  token.limpar();
  opcoes.aoBloquear?.();
  const u = opcoes.usuario?.() || {};
  const partes = String(u.nome || '').trim().split(/\s+/);
  $('#bloqueio-iniciais').textContent = ((partes[0]?.[0] || '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
  $('#bloqueio-nome').textContent = u.nome || '';
  const form = $('#form-bloqueio');
  form.usuario.value = u.usuario || '';
  form.senha.value = '';
  $('#bloqueio-erro').textContent = '';
  $('#tela-app').inert = true;
  document.documentElement.classList.add('bloqueado');
  $('#tela-bloqueio').classList.remove('oculto');
  form.senha.focus();
}

$('#form-bloqueio').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const botao = form.querySelector('button[type=submit]');
  botao.disabled = true;
  $('#bloqueio-erro').textContent = '';
  try {
    const r = await api('/auth/login', { metodo: 'POST', corpo: { usuario: form.usuario.value, senha: form.senha.value, desbloqueio: true } });
    token.set(r.token);
    bloqueada = false;
    ultimaAtividade = Date.now();
    ultimoEnvio = Date.now();
    form.senha.value = '';
    $('#tela-bloqueio').classList.add('oculto');
    $('#tela-app').inert = false;
    document.documentElement.classList.remove('bloqueado');
    opcoes.aoDesbloquear?.(r);
  } catch (e) {
    $('#bloqueio-erro').textContent = e.status === 401 ? 'Senha incorreta.' : (e.message || 'Não foi possível desbloquear.');
    form.senha.select();
  } finally {
    botao.disabled = false;
  }
});

$('#bloqueio-trocar').addEventListener('click', () => {
  pararInatividade();
  opcoes.aoTrocarUsuario?.();
});
