/** @import { MetasDoRelatorio, RelatorioDoPeriodo } from '../../tipos-do-painel' */
/** @import { OpcoesDosFiltros } from './barra-de-filtros.js' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira } from '../../../shared/formatos-de-data.js';
import { comPlural } from '../../../shared/plural.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { baixarArquivoDaApi } from '../../nucleo/baixar-arquivo.js';
import { carregarTiposDeSenha } from '../../nucleo/cadastros-carregados.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { barraDeFiltros, consultaDoRelatorio, ligarBarraDeFiltros, textoCurtoDoPeriodo, textoDosFiltros } from './barra-de-filtros.js';
import { gruposDeIndicadores, senhasPorHora } from './indicadores-do-relatorio.js';
import { abrirMetas } from './janela-de-metas.js';
import { tabelaPorAtendente, tabelaPorConsultorio, tabelaPorDia, tabelaPorProfissional, tabelaPorTipo } from './tabelas-do-relatorio.js';

/** @param {{ de: string, ate: string }} periodo @returns {string} */
const textoDoPeriodo = ({ de, ate }) => (de === ate ? dataBrasileira(de) : `De ${dataBrasileira(de)} a ${dataBrasileira(ate)}`);

/** @param {number | null} pendentes @returns {string} */
function cartaoDoFechamento(pendentes) {
  const texto = pendentes ? `Encerrar ${pendentes} pendente${pendentes === 1 ? '' : 's'}` : 'Encerrar pendentes';
  return `<section class="cartao fechamento">
      <div>
        <h2>Fechamento do dia</h2>
        <p class="dica">Cancela todas as senhas ainda aguardando, chamadas ou em atendimento de <strong>hoje e dos dias anteriores</strong>, independentemente do período escolhido acima. Elas saem da fila e da TV.</p>
      </div>
      <button class="btn perigo-contorno" data-acao="encerrarDia">
        ${texto}
      </button>
    </section>`;
}

/** As opções dos filtros: cadastros já carregados no painel e os atendentes (usuários). @returns {Promise<OpcoesDosFiltros>} */
async function opcoesDosFiltros() {
  if (!estadoDoPainel.tiposDeSenha.length) await carregarTiposDeSenha().catch(() => {});
  const atendentes = /** @type {{ id: number, nome: string }[]} */ (await chamarApi('/usuarios').catch(() => []));
  return {
    tipos: estadoDoPainel.tiposDeSenha, atendentes,
    locais: estadoDoPainel.locais.map(({ id, nome, tipo }) => ({ id, nome, tipo })),
    profissionais: estadoDoPainel.profissionais.map(({ id, nome }) => ({ id, nome })),
  };
}

/** @param {RelatorioDoPeriodo} relatorio @returns {string} a linha que diz com o que os indicadores são comparados */
const linhaDaComparacao = ({ anterior }) => (anterior
  ? `<p class="dica comparacao-do-relatorio">Abaixo de cada número, a diferença em relação a <strong>${textoCurtoDoPeriodo(anterior.de, anterior.ate)}</strong>, com os mesmos filtros:
      <span class="variacao melhor">verde</span> melhorou, <span class="variacao pior">laranja</span> piorou. O alerta laranja no cartão só aparece acima de uma meta (botão Metas).</p>` : '');

/** @returns {Promise<void>} */
export async function desenharRelatorios() {
  const periodo = estadoDoPainel.periodoDoRelatorio;
  const [relatorio, pendentes, opcoes] = await Promise.all([
    /** @type {Promise<RelatorioDoPeriodo>} */ (chamarApi(`/relatorios${consultaDoRelatorio()}`)),
    /** @type {Promise<{ total: number | null }>} */ (chamarApi('/admin/pendentes')).catch(() => ({ total: null })),
    opcoesDosFiltros(),
  ]);
  const variosDias = periodo.de !== periodo.ate;
  const filtros = textoDosFiltros(opcoes);
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Relatórios</h1>
        <div class="subtitulo">${textoDoPeriodo(periodo)}${filtros ? ` · ${escaparHtml(filtros)}` : ''}<span class="so-na-impressao">${escaparHtml(estadoDoPainel.configuracao.nome_clinica || '')}</span></div>
      </div>
      <div class="ferramentas">
        <button class="btn secundario" data-acao="relPlanilha" title="Uma aba por tabela, para ver e analisar no Excel">Exportar planilha</button>
        <button class="btn secundario" data-acao="relDados" title="Uma linha por senha, sem nome de paciente, para importar em outro sistema">Exportar dados (CSV)</button>
        <button class="btn secundario" data-acao="relImprimir">Imprimir / PDF</button>
      </div>
    </div>
    ${barraDeFiltros(opcoes)}
    ${linhaDaComparacao(relatorio)}
    ${gruposDeIndicadores(relatorio, estadoDoPainel.filtrosDoRelatorio)}
    <div class="grade duas largas no-topo">
      ${tabelaPorTipo(relatorio)}
      ${variosDias ? tabelaPorDia(relatorio) : senhasPorHora(relatorio)}
    </div>
    <div class="grade duas largas no-topo">
      ${tabelaPorProfissional(relatorio)}
      ${tabelaPorConsultorio(relatorio)}
    </div>
    <div class="grade duas largas no-topo">
      ${variosDias ? senhasPorHora(relatorio) : ''}
      ${tabelaPorAtendente(relatorio)}
    </div>
    ${cartaoDoFechamento(pendentes.total)}`;
  ligarBarraDeFiltros(areaDeConteudo());
  metasNaTela = relatorio.metas;
}

/** As metas do último relatório desenhado: a janela abre com elas. @type {MetasDoRelatorio} */
let metasNaTela = { espera_recepcao: null, espera_consultorio: null, fila: null, faltas: null };

/** Cancela as pendentes de hoje e de dias anteriores esquecidos. @returns {Promise<void>} */
async function encerrarPendentes() {
  /** @type {{ total: number }} */
  const { total } = await chamarApi('/admin/pendentes');
  if (!total) {
    mostrarAviso('Nenhuma senha pendente.', 'ok');
    renderizar();
    return;
  }
  const plural = total === 1 ? '' : 's';
  if (!window.confirm(`Cancelar ${total} senha${plural} pendente${plural} (hoje e dias anteriores)?\nElas sairão da fila e da TV.`)) return;
  /** @type {{ encerradas: number }} */
  const { encerradas } = await chamarApi('/admin/encerrar-dia', { metodo: 'POST' });
  mostrarAviso(`${comPlural(encerradas, 'senha encerrada', 'senhas encerradas')}.`, 'ok');
  renderizar();
}

/** @param {'planilha' | 'dados'} formato @returns {Promise<void>} */
async function exportar(formato) {
  const { de, ate } = estadoDoPainel.periodoDoRelatorio;
  if (formato === 'planilha') {
    await baixarArquivoDaApi(`/api/relatorios.xlsx${consultaDoRelatorio()}`, `ssc-relatorio-${de}_a_${ate}.xlsx`);
    mostrarAviso('Planilha exportada: uma aba por tabela. Abra no Excel, no LibreOffice ou no Google Planilhas.', 'ok');
    return;
  }
  await baixarArquivoDaApi(`/api/relatorios/senhas.csv${consultaDoRelatorio()}`, `ssc-senhas-${de}_a_${ate}.csv`);
  mostrarAviso('Dados exportados: uma linha por senha, sem nome de paciente, para importar em outro sistema.', 'ok');
}

/** @returns {void} */
export function registrarAcoesDosRelatorios() {
  registrarAcoes({
    encerrarDia: () => executarComTratamento(encerrarPendentes),
    relMetas: () => abrirMetas(metasNaTela),
    relLimparFiltros: () => {
      estadoDoPainel.filtrosDoRelatorio = { fila: '', tipo_id: '', local_id: '', usuario_id: '', profissional_id: '' };
      renderizar();
    },
    relPlanilha: () => executarComTratamento(() => exportar('planilha')),
    relDados: () => executarComTratamento(() => exportar('dados')),
    // a impressão do navegador também salva em PDF; o estilo de impressão tira o menu e os botões
    relImprimir: () => window.print(),
  });
}
