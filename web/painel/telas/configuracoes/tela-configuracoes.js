/** @import { ConfiguracoesSalvas } from './campos-das-configuracoes.js' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { areaDeConteudo, elemento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { lerImpressaoDaSenha, lerNomesOcultos, ligarNomesDasTelas, secaoDaAgenda, secaoDePrivacidadeESeguranca, secoesDaClinicaTvETotem } from './campos-das-configuracoes.js';
import { lerAparencia, ligarSecaoDaAparencia, secaoDaAparencia } from './secao-da-aparencia.js';
import { ligarSecaoDaRede, secaoDaRede } from './secao-da-rede.js';
import { ligarSecaoDeBackups, secaoDeBackups } from './secao-de-backups.js';
import { ligarSecaoDeAtualizacoes, secaoDeAtualizacoes } from './secao-de-atualizacoes.js';
import { ligarSecaoDeDiagnostico, secaoDeDiagnostico } from './secao-de-diagnostico.js';
import { ligarSecaoDasImpressoras, secaoDasImpressoras } from './secao-das-impressoras.js';
import { ligarSecaoDePerfisDeAparencia, secaoDePerfisDeAparencia } from './secao-de-perfis-de-aparencia.js';
import { ligarVozesDaTv } from './vozes-da-tv.js';
import { confirmarReducaoDaRetencao } from './prazo-de-retencao.js';
import { limparPendente, marcarPendente } from '../../nucleo/alteracoes-pendentes.js';

const CAMPOS_DE_VALOR = [
  'nome_clinica', 'nome_painel', 'nome_tv', 'nome_totem', 'nome_inicio', 'nome_impressao', 'nome_celular',
  'tv_nome_formato', 'tv_voz_velocidade', 'tv_destaque_segundos', 'tv_voz_nome', 'tv_tema', 'totem_tema', 'totem_papel', 'totem_mensagem', 'endereco_celular', 'wifi_paciente', 'agenda_inicio', 'agenda_fim', 'agenda_intervalo', 'retencao_dias', 'inatividade_min', 'inicio_do_dia',
];
const CAIXAS_DE_MARCAR = ['tv_voz', 'totem_qr'];

/** O servidor guarda as caixas de marcar como '1' e '0'. @param {HTMLFormElement} formulario @returns {Record<string, string>} */
function lerConfiguracoes(formulario) {
  /** @param {string} nome */
  const campo = (nome) => /** @type {HTMLInputElement} */ (formulario.elements.namedItem(nome));
  return Object.fromEntries([
    ...CAMPOS_DE_VALOR.map((nome) => [nome, campo(nome).value]),
    ...CAIXAS_DE_MARCAR.map((nome) => [nome, campo(nome).checked ? '1' : '0']),
    ...Object.entries(lerImpressaoDaSenha(formulario)),
    ...Object.entries(lerAparencia(formulario)),
    ['nomes_ocultos', lerNomesOcultos(formulario)],
  ]);
}

/** O que um perfil de aparência guarda; o resto do formulário só vai com "Salvar configurações". */
const CAMPOS_DO_PERFIL = ['nome_clinica', 'nome_painel', 'nome_tv', 'nome_totem', 'nome_inicio', 'nome_impressao', 'nome_celular', 'tv_tema', 'totem_tema', 'nomes_ocultos'];

/** @param {HTMLFormElement} formulario @param {{ soAAparencia?: boolean }} [opcoes] @returns {Promise<void>} */
async function gravarFormulario(formulario, { soAAparencia = false } = {}) {
  const todas = lerConfiguracoes(formulario);
  const aparencia = Object.keys(lerAparencia(formulario));
  const corpo = soAAparencia ? Object.fromEntries(Object.entries(todas).filter(([chave]) => [...CAMPOS_DO_PERFIL, ...aparencia].includes(chave))) : todas;
  await chamarApi('/admin/config', { metodo: 'PUT', corpo });
  estadoDoPainel.configuracao = await chamarApi('/config');
}

/** @param {SubmitEvent} evento @param {string | undefined} retencaoSalva @returns {void} */
function salvarConfiguracoes(evento, retencaoSalva) {
  evento.preventDefault();
  const formulario = /** @type {HTMLFormElement} */ (evento.target);
  executarComTratamento(async () => {
    const retencao = /** @type {HTMLSelectElement} */ (formulario.elements.namedItem('retencao_dias')).value;
    if (!(await confirmarReducaoDaRetencao(retencaoSalva, retencao))) return;
    await gravarFormulario(formulario);
    limparPendente();
    mostrarAviso('Configurações salvas.', 'ok');
    // redesenha para mostrar algum ajuste de cor feito pelo servidor
    renderizar();
  });
}

/** Atalhos para as partes da página, que é longa: o formulário (com Salvar) e as seções que valem na hora. */
const ATALHOS_DAS_CONFIGURACOES = `
    <nav class="atalhos-das-configuracoes" aria-label="Partes das Configurações">
      <a href="#form-config">Clínica, TV, totem e aparência</a>
      <span class="separador-dos-atalhos">Valem na hora:</span>
      <a href="#secao-perfis">Perfis de aparência</a><a href="#secao-impressoras">Impressoras do totem</a><a href="#secao-backups">Backups</a>
      <a href="#secao-rede">Rede</a><a href="#secao-atualizacoes">Atualizações</a><a href="#secao-diagnostico">Diagnóstico</a>
    </nav>`;

/**
 * Mudou algo no formulário: o rodapé avisa e trocar de tela pergunta antes (alteracoes-pendentes.js). O logo, que vale
 * na hora, não conta.
 * @param {HTMLFormElement} formulario @returns {void}
 */
function ligarAvisoDePendencia(formulario) {
  const marcar = (/** @type {Event} */ evento) => {
    if (/** @type {HTMLElement} */ (evento.target).closest('.acoes-logo, .logo-da-tela, input[type=file]')) return;
    marcarPendente('nas Configurações');
    elemento('#config-pendente').hidden = false;
  };
  formulario.addEventListener('input', marcar);
  formulario.addEventListener('change', marcar);
}

/** @returns {Promise<void>} */
export async function desenharConfiguracoes() {
  /** @type {ConfiguracoesSalvas} */
  const salvas = await chamarApi('/admin/config');
  limparPendente();
  areaDeConteudo().innerHTML = `
    <div class="cabecalho"><div><h1>Configurações</h1><div class="subtitulo">Valem para todos os computadores, TVs e totens da clínica · SSC versão ${escaparHtml(salvas._versao || '')}</div></div></div>
    ${ATALHOS_DAS_CONFIGURACOES}
    <form id="form-config" class="cartao form-secoes">
      ${secoesDaClinicaTvETotem(salvas)}
      ${secaoDaAgenda(salvas)}
      ${secaoDaAparencia(salvas, estadoDoPainel.configuracao.logo_da_clinica)}
      ${secaoDePrivacidadeESeguranca(salvas)}
      <div class="rodape-form">
        <span class="aviso-pendente" id="config-pendente" role="status" hidden>Alterações não salvas</span>
        <button class="btn" type="submit">Salvar configurações</button>
      </div>
    </form>
    <p class="dica zona-na-hora" id="valem-na-hora">As seções abaixo valem na hora, sem o botão "Salvar configurações".</p>
    ${secaoDePerfisDeAparencia()}
    ${secaoDasImpressoras()}
    ${secaoDeBackups()}
    ${secaoDaRede()}
    ${secaoDeAtualizacoes()}
    ${secaoDeDiagnostico()}`;
  const formulario = /** @type {HTMLFormElement} */ (elemento('#form-config'));
  formulario.addEventListener('submit', (evento) => salvarConfiguracoes(/** @type {SubmitEvent} */ (evento), salvas.retencao_dias));
  ligarAvisoDePendencia(formulario);
  ligarSecaoDaAparencia(formulario);
  ligarNomesDasTelas(formulario);
  ligarVozesDaTv(formulario);
  // o perfil guarda a aparência que está na tela: grava só ela (nome, cores, modos), não o resto do formulário
  ligarSecaoDePerfisDeAparencia(() => gravarFormulario(formulario, { soAAparencia: true }));
  // fora do formulário: a rede muda na hora, com a senha confirmada, e não pelo "Salvar configurações"
  ligarSecaoDaRede();
  ligarSecaoDasImpressoras();
  ligarSecaoDeBackups();
  ligarSecaoDeAtualizacoes();
  ligarSecaoDeDiagnostico();
}
