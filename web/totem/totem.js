// Totem de auto-atendimento: emite senhas da fila da recepção (paciente -> atendente)
import { api, esc, relogio } from '/shared/util.js';
import '/shared/pwa.js';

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

let timerContagem;
function voltar() {
  clearTimeout(timerVoltar);
  clearInterval(timerContagem);
  mostrar('escolha');
  $('#resultado').classList.remove('erro');
  $('#voltar').textContent = 'Concluir';
  document.querySelectorAll('.opcao').forEach((b) => {
    b.disabled = false;
    const desc = b.querySelector('.descricao');
    if (desc.dataset.original) desc.textContent = desc.dataset.original;
  });
}

// Volta sozinho para o início depois de `segundos`, mostrando a contagem no botão
function voltarEm(segundos) {
  clearTimeout(timerVoltar);
  clearInterval(timerContagem);
  let resta = segundos;
  const botao = $('#voltar');
  const mostrarContagem = () => { botao.textContent = `Concluir (${resta})`; };
  mostrarContagem();
  timerContagem = setInterval(() => { resta -= 1; if (resta > 0) mostrarContagem(); }, 1000);
  timerVoltar = setTimeout(voltar, segundos * 1000);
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
  document.querySelectorAll('.opcao').forEach((b) => {
    b.disabled = true;
    // o botão tocado mostra que a senha está sendo gerada
    if (b.dataset.prioridade === prioridade) {
      const desc = b.querySelector('.descricao');
      desc.dataset.original ||= desc.textContent;
      desc.textContent = 'Gerando sua senha…';
    }
  });
  try {
    const s = await api('/totem/senha', { metodo: 'POST', corpo: { prioridade } });
    $('#senha-rotulo').textContent = 'SUA SENHA';
    $('#senha-codigo').textContent = s.codigo;
    $('#senha-tipo').textContent = tipoTexto(s);
    $('#senha-tipo').className = `tipo ${s.prioridade ? 'preferencial' : 'normal'}`;
    $('#senha-info').textContent = aFrenteTexto(s.a_frente);
    mostrar('resultado');
    if (config.totem_impressao) setTimeout(() => imprimir(s), 100);
    // sem impressão, o paciente precisa de mais tempo para memorizar o número
    voltarEm(config.totem_impressao ? 12 : 20);
  } catch (e) {
    // erro em tela cheia, legível de pé, no lugar do aviso pequeno do painel
    $('#resultado').classList.add('erro');
    $('#senha-rotulo').textContent = 'NÃO FOI POSSÍVEL GERAR A SENHA';
    $('#senha-codigo').textContent = '';
    $('#senha-tipo').textContent = 'Por favor, procure a recepção.';
    $('#senha-tipo').className = 'tipo erro';
    $('#senha-info').textContent = e.message || '';
    mostrar('resultado');
    voltarEm(6);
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
