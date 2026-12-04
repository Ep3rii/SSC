// Totem de auto-atendimento: emite senhas da fila da recepção (paciente -> atendente)
import { api, esc, avisar, relogio } from '/shared/util.js';

const $ = (s) => document.querySelector(s);
let config = { nome_clinica: 'SSC', totem_impressao: true };
let timerVoltar;

relogio($('#relogio'));

async function carregarConfig() {
  try {
    config = await api('/config');
    $('#mensagem').textContent = config.totem_mensagem || 'Escolha o tipo de atendimento';
    $('#rodape-titulo').textContent = config.totem_impressao ? 'Retire sua senha na saída abaixo' : 'Guarde o número da sua senha';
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

const tipoTexto = (s) => (s.prioridade ? 'Atendimento Preferencial' : 'Atendimento Normal');
const aFrenteTexto = (n) => (n === 0 ? 'Você é o próximo!' : `${n} ${n === 1 ? 'pessoa' : 'pessoas'} à sua frente`);

function imprimir(s) {
  const agora = new Date();
  $('#impressao').innerHTML = `
    <div class="i-clinica">${esc(config.nome_clinica)}</div>
    <div class="i-rotulo">SUA SENHA</div>
    <div class="i-codigo">${esc(s.codigo)}</div>
    <div class="i-tipo">${tipoTexto(s)}</div>
    <div class="i-frente">${aFrenteTexto(s.a_frente)}</div>
    <div class="i-corte"></div>
    <div class="i-rodape">Acompanhe a chamada na TV.</div>
    <div class="i-data">${agora.toLocaleDateString('pt-BR')} · ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>`;
  window.print();
}

async function emitir(prioridade) {
  document.querySelectorAll('.opcao').forEach((b) => { b.disabled = true; });
  try {
    const s = await api('/totem/senha', { metodo: 'POST', corpo: { prioridade } });
    $('#senha-codigo').textContent = s.codigo;
    $('#senha-tipo').textContent = tipoTexto(s);
    $('#senha-info').textContent = aFrenteTexto(s.a_frente);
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
