// Totem de auto-atendimento: emite senhas da fila da recepção (paciente -> atendente)
import { api, esc, avisar, relogio } from '/shared/util.js';

const $ = (s) => document.querySelector(s);
let config = { nome_clinica: 'SSC', totem_impressao: true };
let timerVoltar;

relogio($('#relogio'));

async function carregarConfig() {
  try {
    config = await api('/config');
    $('#nome-clinica').textContent = config.nome_clinica;
    $('#mensagem').textContent = config.totem_mensagem;
    document.title = `${config.nome_clinica} - Totem`;
  } catch (e) { console.error(e); }
}

function mostrar(tela) {
  $('#escolha').classList.toggle('oculto', tela !== 'escolha');
  $('#resultado').classList.toggle('oculto', tela !== 'resultado');
}

function voltar() {
  clearTimeout(timerVoltar);
  mostrar('escolha');
  document.querySelectorAll('.opcao').forEach((b) => { b.disabled = false; });
}

function imprimir(s) {
  const agora = new Date();
  $('#impressao').innerHTML = `
    <div class="i-clinica">${esc(config.nome_clinica)}</div>
    <div class="i-tipo">${s.prioridade ? 'ATENDIMENTO PREFERENCIAL' : 'ATENDIMENTO'}</div>
    <div class="i-codigo">${esc(s.codigo)}</div>
    <div class="i-data">${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
    <div class="i-rodape">Aguarde ser chamado(a) na TV.<br>${s.a_frente} senha(s) à sua frente.</div>`;
  window.print();
}

async function emitir(prioridade) {
  document.querySelectorAll('.opcao').forEach((b) => { b.disabled = true; });
  try {
    const s = await api('/totem/senha', { metodo: 'POST', corpo: { prioridade } });
    $('#senha-codigo').textContent = s.codigo;
    $('#senha-info').textContent = s.a_frente === 0
      ? 'Você é o próximo!'
      : `${s.a_frente} senha(s) à sua frente`;
    mostrar('resultado');
    if (config.totem_impressao) setTimeout(() => imprimir(s), 100);
    timerVoltar = setTimeout(voltar, 8000);
  } catch (e) {
    avisar(e.message, 'erro');
    setTimeout(voltar, 1500);
  }
}

document.querySelectorAll('.opcao').forEach((b) => b.addEventListener('click', () => emitir(b.dataset.prioridade)));
$('#voltar').addEventListener('click', voltar);

// Bloqueia menu de contexto e zoom acidental em telas touch
document.addEventListener('contextmenu', (e) => e.preventDefault());

const socket = io();
socket.on('connect', carregarConfig);
socket.on('config', carregarConfig);
carregarConfig();
