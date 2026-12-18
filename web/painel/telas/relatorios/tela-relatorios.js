/** @import { RelatorioDoPeriodo } from '../../tipos-do-painel' */
/** @import { OpcoesDosFiltros } from './barra-de-filtros.js' */
import { confirmar } from '../../nucleo/confirmacao.js';
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { comPlural } from '../../../shared/plural.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { baixarArquivoDaApi } from '../../nucleo/baixar-arquivo.js';
import { carregarTiposDeSenha } from '../../nucleo/cadastros-carregados.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { barraDeFiltros, consultaDoRelatorio, ligarBarraDeFiltros, textoDosFiltros } from './barra-de-filtros.js';
import { gruposDeIndicadores, senhasPorHora } from './indicadores-do-relatorio.js';
import { referenciaDaComparacao } from './comparacao.js';
import { ligarIconesDeInformacao } from './icone-de-informacao.js';
import { tabelaPorAtendente, tabelaPorConsultorio, tabelaPorDia, tabelaPorProfissional, tabelaPorTipo } from './tabelas-do-relatorio.js';

/** @param {{ de: string, ate: string }} periodo @returns {string} */
const textoDoPeriodo = ({ de, ate }) => (de === ate ? dataBrasileira(de) : `De ${dataBrasileira(de)} a ${dataBrasileira(ate)}`);

/** @param {number | null} pendentes @returns {string} */
function cartaoDoFechamento(pendentes) {
  const texto = pendentes ? `Cancelar ${pendentes} pendente${pendentes === 1 ? '' : 's'}` : 'Cancelar pendentes';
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
const linhaDaComparacao = (relatorio) => (relatorio.anterior
  ? `<p class="dica comparacao-do-relatorio">${referenciaDaComparacao(relatorio, relatorio.hoje ?? relatorio.ate).legenda}</p>` : '');

/**
 * Só no papel (e no PDF): quem é a clínica, o que é o documento, o período, os filtros e quando foi gerado.
 * @param {string} periodo @param {string} filtros @returns {string}
 */
function cabecalhoDaImpressao(periodo, filtros) {
  const { configuracao, usuario } = estadoDoPainel;
  const logo = configuracao.logos?.painel ?? configuracao.logo_da_clinica ?? '/shared/marca/ssc-logo-horizontal-cor.svg';
  const agora = new Date();
  return `
    <header class="cabecalho-da-impressao" aria-hidden="true">
      <div class="marca-da-impressao">
        <img src="${escaparHtml(logo)}" alt="">
        <div><strong>${escaparHtml(configuracao.nomes?.painel || configuracao.nome_clinica || '')}</strong><span>Relatório de atendimento</span></div>
      </div>
      <dl>
        <div><dt>Período</dt><dd>${escaparHtml(periodo)}</dd></div>
        <div><dt>Filtros</dt><dd>${escaparHtml(filtros || 'Nenhum (todos os atendimentos)')}</dd></div>
        <div><dt>Gerado em</dt><dd>${dataBrasileira(dataIsoLocal(agora))} às ${horaMinutoLocal(agora)}${usuario ? `, por ${escaparHtml(usuario.nome)}` : ''}</dd></div>
      </dl>
    </header>`;
}

/** @returns {Promise<void>} */
export async function desenharRelatorios() {
  const periodo = estadoDoPainel.periodoDoRelatorio;
  // anos de histórico levam alguns segundos: o relatório anterior fica esmaecido até o novo chegar
  areaDeConteudo().setAttribute('aria-busy', 'true');
  const [relatorio, pendentes, opcoes] = await Promise.all([
    /** @type {Promise<RelatorioDoPeriodo>} */ (chamarApi(`/relatorios${consultaDoRelatorio()}`)),
    /** @type {Promise<{ total: number | null }>} */ (chamarApi('/admin/pendentes')).catch(() => ({ total: null })),
    opcoesDosFiltros(),
  ]).finally(() => areaDeConteudo().removeAttribute('aria-busy'));
  const variosDias = periodo.de !== periodo.ate;
  const filtros = textoDosFiltros(opcoes);
  areaDeConteudo().innerHTML = `
    ${cabecalhoDaImpressao(textoDoPeriodo(periodo), filtros)}
    <div class="cabecalho cabecalho-da-tela">
      <div>
        <h1>Relatórios</h1>
        <div class="subtitulo">${textoDoPeriodo(periodo)}${filtros ? ` · ${escaparHtml(filtros)}` : ''}</div>
      </div>
      <div class="ferramentas">
        <button class="btn secundario" data-acao="relPlanilha" title="Uma aba por tabela, para ver e analisar no Excel">Exportar planilha</button>
        <button class="btn secundario" data-acao="relDados" title="Uma linha por senha, sem nome de paciente, para importar em outro sistema">Exportar dados (CSV)</button>
        <button class="btn secundario" data-acao="relImprimir">Imprimir / PDF</button>
      </div>
    </div>
    ${barraDeFiltros(opcoes, relatorio.primeiro_dia)}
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
  ligarIconesDeInformacao();
}

/** Cancela as pendentes de hoje e de dias anteriores esquecidos. @returns {Promise<void>} */
async function encerrarPendentes() {
  /** @type {{ total: number }} */
  const { total } = await chamarApi('/admin/pendentes');
  if (!total) {
    mostrarAviso('Nenhuma senha pendente.', 'ok');
    renderizar();
    return;
  }
  const pendentes = comPlural(total, 'senha pendente', 'senhas pendentes');
  const cancelar = await confirmar({
    titulo: `Cancelar ${pendentes}?`, ok: `Cancelar ${pendentes}`, cancelar: 'Manter', perigo: true,
    mensagem: 'São as senhas aguardando, chamadas ou em atendimento de hoje e dos dias anteriores. Elas saem da fila e da TV, e não dá para desfazer.',
  });
  if (!cancelar) return;
  /** @type {{ encerradas: number }} */
  const { encerradas } = await chamarApi('/admin/encerrar-dia', { metodo: 'POST' });
  mostrarAviso(`${comPlural(encerradas, 'senha cancelada', 'senhas canceladas')}.`, 'ok');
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
