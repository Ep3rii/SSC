// Acompanhamento da senha pelo celular (/fila/?s=<token>): a situação da senha, que se atualiza pelo tempo real
// e, como reserva, a cada 20 s. Vibra quando é a vez do paciente (nos celulares que permitem).
/** @import { SituacaoDaSenha } from './regras-da-fila.js' */
import { chamarApi } from '../shared/cliente-da-api.js';
import { registrarErroNoConsole } from '../shared/erros-no-console.js';
import { aplicarMarcaDaClinica } from '../shared/marca-da-clinica.js';
import { textosDaSituacao } from './regras-da-fila.js';

const CONSULTAR_SEMPRE_MS = 20_000;
const AGRUPAR_MUDANCAS_MS = 400;
const token = (new URLSearchParams(location.search).get('s') ?? '').slice(0, 40);
/** @type {string | null} */
let situacaoAnterior = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let consultaAgendada;

/** @param {string} id @returns {HTMLElement} */
const elemento = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/** @param {SituacaoDaSenha} senha @returns {void} */
function mostrarSenha(senha) {
  const { titulo, detalhe, destaque } = textosDaSituacao(senha);
  elemento('codigo').textContent = senha.codigo;
  elemento('titulo').textContent = titulo;
  elemento('detalhe').textContent = detalhe;
  elemento('cartao').classList.toggle('sua-vez', destaque);
  document.title = destaque ? `Sua vez! ${senha.codigo}` : `Senha ${senha.codigo}`;
  if (destaque && situacaoAnterior !== 'chamada') navigator.vibrate?.([400, 200, 400, 200, 400]);
  situacaoAnterior = senha.situacao;
}

/** Senha de outro dia ou QR lido pela metade: explica e para de consultar. @param {string} mensagem @returns {void} */
function mostrarInvalida(mensagem) {
  elemento('cartao').classList.add('invalida');
  elemento('codigo').textContent = '—';
  elemento('titulo').textContent = 'Senha não encontrada';
  elemento('detalhe').textContent = mensagem;
  elemento('rodape').textContent = 'Acompanhe a chamada na TV da clínica.';
}

/** @returns {Promise<boolean>} se vale continuar consultando */
async function consultar() {
  try {
    mostrarSenha(await chamarApi(`/fila/${encodeURIComponent(token)}`));
    return true;
  } catch (erro) {
    const status = /** @type {{ status?: number }} */ (erro).status;
    if (status === 404 || status === 410) {
      mostrarInvalida(erro instanceof Error ? erro.message : '');
      return false;
    }
    registrarErroNoConsole('fila_consulta_falhou', erro);
    return true;
  }
}

/** Várias mudanças seguidas na fila viram uma consulta só. @returns {void} */
function consultarEmBreve() {
  clearTimeout(consultaAgendada);
  consultaAgendada = setTimeout(consultar, AGRUPAR_MUDANCAS_MS);
}

/** A página segue a marca da clínica (a mesma da página inicial). @returns {Promise<void>} */
async function mostrarMarcaDaClinica() {
  try {
    /** @type {{ nome_clinica: string, logo_da_clinica: string | null, nomes?: Record<string, string> }} */
    const publica = await chamarApi('/config');
    aplicarMarcaDaClinica(publica, { tela: 'inicio' });
    elemento('nome-clinica').textContent = publica.nomes?.inicio ?? publica.nome_clinica;
  } catch (erro) {
    registrarErroNoConsole('fila_configuracao_falhou', erro);
  }
}

/** @returns {Promise<void>} */
async function iniciar() {
  mostrarMarcaDaClinica();
  if (!token) {
    mostrarInvalida('Leia de novo o QR code impresso na sua senha.');
    return;
  }
  if (!(await consultar())) return;
  const intervalo = setInterval(async () => { if (!(await consultar())) clearInterval(intervalo); }, CONSULTAR_SEMPRE_MS);
  const canal = io();
  canal.on('atualizacao', consultarEmBreve);
  canal.on('chamada', consultarEmBreve);
}

iniciar();
