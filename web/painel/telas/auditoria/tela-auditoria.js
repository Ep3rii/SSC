/** @import { FiltroDaAuditoria } from '../../tipos-do-painel' */
/** @import { PaginaDaAuditoria } from './partes-da-auditoria.js' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { areaDeConteudo, campoDoEvento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { consultaDoFiltro, filtroPadraoDaAuditoria, mudarFiltro } from './filtro-da-auditoria.js';
import { baixarArquivoDaApi } from '../../nucleo/baixar-arquivo.js';
import { inicioDoPeriodo, periodoDoAtalho } from '../../nucleo/periodos.js';
import { cartaoDosFiltros, faixaDaIntegridade, resumoDaAuditoria, tabelaDaAuditoria } from './partes-da-auditoria.js';

const ESPERA_DA_BUSCA_MS = 400;

/** @returns {FiltroDaAuditoria} */
function filtroAtual() {
  estadoDoPainel.filtroDaAuditoria ||= filtroPadraoDaAuditoria();
  return estadoDoPainel.filtroDaAuditoria;
}

/** @param {keyof FiltroDaAuditoria} campo @param {string} valor @returns {void} */
function aplicarFiltro(campo, valor) {
  estadoDoPainel.filtroDaAuditoria = mudarFiltro(filtroAtual(), campo, valor);
  renderizar();
}

/** @returns {void} */
function ligarFiltros() {
  const area = areaDeConteudo();
  /** @type {[string, keyof FiltroDaAuditoria][]} */
  const campos = [['#aud-de', 'de'], ['#aud-ate', 'ate'], ['#aud-usuario', 'usuario'], ['#aud-categoria', 'categoria']];
  for (const [seletor, campo] of campos) area.querySelector(seletor)?.addEventListener('change', (evento) => aplicarFiltro(campo, campoDoEvento(evento.target).value));
  area.querySelector('#aud-periodo')?.addEventListener('change', (evento) => {
    const seletor = /** @type {HTMLSelectElement} */ (evento.target);
    if (seletor.value === 'personalizado') return;
    // "Todo o histórico": do primeiro registro da auditoria até hoje
    const periodo = seletor.value === 'tudo' ? { de: seletor.dataset.primeiro || inicioDoPeriodo(1), ate: inicioDoPeriodo(1) } : periodoDoAtalho(seletor.value);
    Object.assign(filtroAtual(), { ...periodo, pagina: 1 });
    renderizar();
  });
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let espera;
  area.querySelector('#aud-busca')?.addEventListener('input', (evento) => {
    clearTimeout(espera);
    espera = setTimeout(() => aplicarFiltro('q', campoDoEvento(evento.target).value.trim()), ESPERA_DA_BUSCA_MS);
  });
}

/** @returns {Promise<void>} */
export async function desenharAuditoria() {
  const filtro = filtroAtual();
  /** @type {PaginaDaAuditoria} */
  const pagina = await chamarApi(`/admin/auditoria?${consultaDoFiltro(filtro)}`);
  filtro.pagina = pagina.pagina;
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div><h1>Auditoria</h1><div class="subtitulo">Acessos, ações administrativas e operações. Dados de pacientes não são registrados.</div></div>
      <div class="ferramentas">
        <button class="btn secundario" data-acao="audVerificar">Verificar integridade</button>
        <button class="btn" data-acao="audExportar" ${pagina.total ? '' : 'disabled'}>Exportar CSV</button>
      </div>
    </div>
    ${faixaDaIntegridade(estadoDoPainel.integridadeDaAuditoria)}
    ${cartaoDosFiltros(filtro, pagina.usuarios, pagina.primeiro)}
    ${resumoDaAuditoria(pagina.resumo)}
    <section class="cartao">
      ${tabelaDaAuditoria(pagina)}
    </section>`;
  ligarFiltros();
}

/** @returns {Promise<void>} */
async function exportarCsv() {
  const filtro = filtroAtual();
  await baixarArquivoDaApi(`/api/admin/auditoria.csv?${consultaDoFiltro({ ...filtro, pagina: '' })}`, `ssc-auditoria-${filtro.de}_a_${filtro.ate}.csv`);
  mostrarAviso('Auditoria exportada.', 'ok');
}

/** @returns {void} */
export function registrarAcoesDaAuditoria() {
  registrarAcoes({
    audPagina: ({ delta }) => {
      filtroAtual().pagina += Number(delta);
      renderizar();
    },
    audLimpar: () => {
      Object.assign(filtroAtual(), { usuario: '', categoria: '', q: '', pagina: 1 });
      renderizar();
    },
    audExportar: () => executarComTratamento(exportarCsv),
    audVerificar: () => executarComTratamento(async () => {
      estadoDoPainel.integridadeDaAuditoria = await chamarApi('/admin/auditoria/integridade');
      renderizar();
    }),
  });
}
