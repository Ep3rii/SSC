/** @import { RelatorioDoPeriodo } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { comPlural } from '../../../shared/plural.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { baixarArquivoDaApi } from '../../nucleo/baixar-arquivo.js';
import { areaDeConteudo, campoDoEvento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { ATALHOS_DE_PERIODO, periodoDoAtalho } from '../../nucleo/periodos.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { indicadoresDoPeriodo, senhasPorHora } from './indicadores-do-relatorio.js';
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

/** @param {{ de: string, ate: string }} periodo @returns {string} */
function filtroDoPeriodo(periodo) {
  const hoje = dataIsoLocal();
  const atalhos = ATALHOS_DE_PERIODO.map(([atalho, texto]) => {
    const { de, ate } = periodoDoAtalho(atalho);
    const ativo = de === periodo.de && ate === periodo.ate;
    return `<button class="btn pequeno ${ativo ? '' : 'secundario'}" data-acao="relPeriodo" data-atalho="${atalho}" aria-pressed="${ativo}">${texto}</button>`;
  }).join('');
  return `<section class="cartao filtro-do-relatorio">
      <div class="atalhos-periodo" role="group" aria-label="Período rápido">${atalhos}</div>
      <div class="datas-do-relatorio">
        <label>De <input type="date" id="rel-de" value="${periodo.de}" max="${hoje}"></label>
        <label>Até <input type="date" id="rel-ate" value="${periodo.ate}" max="${hoje}"></label>
      </div>
    </section>`;
}

/** @returns {Promise<void>} */
export async function desenharRelatorios() {
  const periodo = estadoDoPainel.periodoDoRelatorio;
  const [relatorio, pendentes] = await Promise.all([
    /** @type {Promise<RelatorioDoPeriodo>} */ (chamarApi(`/relatorios?de=${periodo.de}&ate=${periodo.ate}`)),
    /** @type {Promise<{ total: number | null }>} */ (chamarApi('/admin/pendentes')).catch(() => ({ total: null })),
  ]);
  const variosDias = periodo.de !== periodo.ate;
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Relatórios</h1>
        <div class="subtitulo">${textoDoPeriodo(periodo)}<span class="so-na-impressao">${escaparHtml(estadoDoPainel.configuracao.nome_clinica || '')}</span></div>
      </div>
      <div class="ferramentas">
        <button class="btn secundario" data-acao="relPlanilha" title="Uma aba por tabela, para ver e analisar no Excel">Exportar planilha</button>
        <button class="btn secundario" data-acao="relDados" title="Uma linha por senha, sem nome de paciente, para importar em outro sistema">Exportar dados (CSV)</button>
        <button class="btn secundario" data-acao="relImprimir">Imprimir / PDF</button>
      </div>
    </div>
    ${filtroDoPeriodo(periodo)}
    <div class="indicadores">
      ${indicadoresDoPeriodo(relatorio)}
    </div>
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
  ligarDatas();
}

/** Datas invertidas: a outra ponta acompanha a que acabou de mudar. @returns {void} */
function ligarDatas() {
  for (const [id, campo] of /** @type {const} */ ([['#rel-de', 'de'], ['#rel-ate', 'ate']])) {
    areaDeConteudo().querySelector(id)?.addEventListener('change', (evento) => {
      const valor = campoDoEvento(evento.target).value || dataIsoLocal();
      const novo = { ...estadoDoPainel.periodoDoRelatorio, [campo]: valor };
      if (novo.de > novo.ate) Object.assign(novo, campo === 'de' ? { ate: valor } : { de: valor });
      estadoDoPainel.periodoDoRelatorio = novo;
      renderizar();
    });
  }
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
    await baixarArquivoDaApi(`/api/relatorios.xlsx?de=${de}&ate=${ate}`, `ssc-relatorio-${de}_a_${ate}.xlsx`);
    mostrarAviso('Planilha exportada: uma aba por tabela. Abra no Excel, no LibreOffice ou no Google Planilhas.', 'ok');
    return;
  }
  await baixarArquivoDaApi(`/api/relatorios/senhas.csv?de=${de}&ate=${ate}`, `ssc-senhas-${de}_a_${ate}.csv`);
  mostrarAviso('Dados exportados: uma linha por senha, sem nome de paciente, para importar em outro sistema.', 'ok');
}

/** @returns {void} */
export function registrarAcoesDosRelatorios() {
  registrarAcoes({
    encerrarDia: () => executarComTratamento(encerrarPendentes),
    relPeriodo: ({ atalho }) => {
      estadoDoPainel.periodoDoRelatorio = periodoDoAtalho(atalho || 'hoje');
      renderizar();
    },
    relPlanilha: () => executarComTratamento(() => exportar('planilha')),
    relDados: () => executarComTratamento(() => exportar('dados')),
    // a impressão do navegador também salva em PDF; o estilo de impressão tira o menu e os botões
    relImprimir: () => window.print(),
  });
}
