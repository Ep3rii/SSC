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

/** @param {HTMLFormElement} formulario @returns {Promise<void>} */
async function gravarFormulario(formulario) {
  await chamarApi('/admin/config', { metodo: 'PUT', corpo: lerConfiguracoes(formulario) });
  estadoDoPainel.configuracao = await chamarApi('/config');
}

/** @param {SubmitEvent} evento @returns {void} */
function salvarConfiguracoes(evento) {
  evento.preventDefault();
  executarComTratamento(async () => {
    await gravarFormulario(/** @type {HTMLFormElement} */ (evento.target));
    mostrarAviso('Configurações salvas.', 'ok');
    // redesenha para mostrar algum ajuste de cor feito pelo servidor
    renderizar();
  });
}

/** @returns {Promise<void>} */
export async function desenharConfiguracoes() {
  /** @type {ConfiguracoesSalvas} */
  const salvas = await chamarApi('/admin/config');
  areaDeConteudo().innerHTML = `
    <div class="cabecalho"><div><h1>Configurações</h1><div class="subtitulo">Valem para todos os computadores, TVs e totens da clínica · SSC versão ${escaparHtml(salvas._versao || '')}</div></div></div>
    <form id="form-config" class="cartao form-secoes">
      ${secoesDaClinicaTvETotem(salvas)}
      ${secaoDaAgenda(salvas)}
      ${secaoDaAparencia(salvas, estadoDoPainel.configuracao.logo_da_clinica)}
      ${secaoDePrivacidadeESeguranca(salvas)}
      <div class="rodape-form"><button class="btn" type="submit">Salvar configurações</button></div>
    </form>
    ${secaoDePerfisDeAparencia()}
    ${secaoDasImpressoras()}
    ${secaoDeBackups()}
    ${secaoDaRede()}
    ${secaoDeAtualizacoes()}
    ${secaoDeDiagnostico()}`;
  const formulario = /** @type {HTMLFormElement} */ (elemento('#form-config'));
  formulario.addEventListener('submit', (evento) => salvarConfiguracoes(/** @type {SubmitEvent} */ (evento)));
  ligarSecaoDaAparencia(formulario);
  ligarNomesDasTelas(formulario);
  ligarVozesDaTv(formulario);
  // o perfil guarda o que está na tela: grava o formulário antes de criar ou atualizar um perfil
  ligarSecaoDePerfisDeAparencia(() => gravarFormulario(formulario));
  // fora do formulário: a rede muda na hora, com a senha confirmada, e não pelo "Salvar configurações"
  ligarSecaoDaRede();
  ligarSecaoDasImpressoras();
  ligarSecaoDeBackups();
  ligarSecaoDeAtualizacoes();
  ligarSecaoDeDiagnostico();
}
