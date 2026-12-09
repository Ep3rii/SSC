/** @import { FiltroDaAuditoria } from '../../tipos-do-painel' */
/** @import { PaginaDaAuditoria } from './partes-da-auditoria.js' */
import { chamarApi, tokenDaSessao } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { areaDeConteudo, campoDoEvento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { consultaDoFiltro, filtroPadraoDaAuditoria, inicioDoPeriodo, mudarFiltro } from './filtro-da-auditoria.js';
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
    ${cartaoDosFiltros(filtro, pagina.usuarios)}
    ${resumoDaAuditoria(pagina.resumo)}
    <section class="cartao">
      ${tabelaDaAuditoria(pagina)}
    </section>`;
  ligarFiltros();
}

/** O CSV vem com o token no cabeçalho: um link comum não levaria o login. @returns {Promise<void>} */
async function exportarCsv() {
  const filtro = filtroAtual();
  const resposta = await fetch(`/api/admin/auditoria.csv?${consultaDoFiltro({ ...filtro, pagina: '' })}`, { headers: { Authorization: `Bearer ${tokenDaSessao.ler()}` } });
  if (!resposta.ok) throw new Error(`Não foi possível exportar a auditoria (erro ${resposta.status}).`);
  const endereco = URL.createObjectURL(await resposta.blob());
  const link = Object.assign(document.createElement('a'), { href: endereco, download: `ssc-auditoria-${filtro.de}_a_${filtro.ate}.csv` });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 5000);
  mostrarAviso('Auditoria exportada.', 'ok');
}

/** @returns {void} */
export function registrarAcoesDaAuditoria() {
  registrarAcoes({
    audPreset: ({ dias }) => {
      Object.assign(filtroAtual(), { de: inicioDoPeriodo(Number(dias)), ate: inicioDoPeriodo(1), pagina: 1 });
      renderizar();
    },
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
