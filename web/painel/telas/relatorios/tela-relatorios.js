/** @import { RelatorioDoDia } from './indicadores-do-relatorio.js' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { areaDeConteudo, campoDoEvento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { indicadoresDoDia, senhasPorHora } from './indicadores-do-relatorio.js';
import { comPlural } from '../../../shared/plural.js';

/** @param {RelatorioDoDia} relatorio @returns {string} */
function cartaoDasChamadasPorAtendente({ porUsuario }) {
  const tabela = porUsuario.length ? `<table class="tabela"><thead><tr><th>Atendente</th><th>Fila</th><th>Chamadas</th></tr></thead><tbody>
          ${porUsuario.map(({ nome, fila, chamadas }) => `<tr><td>${escaparHtml(nome)}</td><td>${fila === 'recepcao' ? 'Recepção' : 'Consultório'}</td><td>${chamadas}</td></tr>`).join('')}
        </tbody></table>` : '<p class="vazio-msg">Sem dados.</p>';
  return `<div class="cartao">
        <h2>Chamadas por atendente</h2>
        ${tabela}
      </div>`;
}

/** @param {number | null} pendentes @returns {string} */
function cartaoDoFechamento(pendentes) {
  const texto = pendentes ? `Encerrar ${pendentes} pendente${pendentes === 1 ? '' : 's'}` : 'Encerrar pendentes';
  return `<section class="cartao fechamento">
      <div>
        <h2>Fechamento do dia</h2>
        <p class="dica">Cancela todas as senhas ainda aguardando, chamadas ou em atendimento de <strong>hoje e dos dias anteriores</strong>, independentemente da data escolhida acima. Elas saem da fila e da TV.</p>
      </div>
      <button class="btn perigo-contorno" data-acao="encerrarDia">
        ${texto}
      </button>
    </section>`;
}

/** @returns {Promise<void>} */
export async function desenharRelatorios() {
  const [relatorio, pendentes] = await Promise.all([
    /** @type {Promise<RelatorioDoDia>} */ (chamarApi(`/relatorios?data=${estadoDoPainel.dataDoRelatorio}`)),
    /** @type {Promise<{ total: number | null }>} */ (chamarApi('/admin/pendentes')).catch(() => ({ total: null })),
  ]);
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Relatórios</h1>
        <div class="subtitulo">Movimento do dia escolhido</div>
      </div>
      <div class="ferramentas">
        <input type="date" id="data-rel" value="${estadoDoPainel.dataDoRelatorio}" max="${dataIsoLocal()}" aria-label="Data do relatório">
      </div>
    </div>
    <div class="indicadores">
      ${indicadoresDoDia(relatorio)}
    </div>
    <div class="grade duas">
      ${senhasPorHora(relatorio)}
      ${cartaoDasChamadasPorAtendente(relatorio)}
    </div>
    ${cartaoDoFechamento(pendentes.total)}`;
  areaDeConteudo().querySelector('#data-rel')?.addEventListener('change', (evento) => {
    estadoDoPainel.dataDoRelatorio = campoDoEvento(evento.target).value || dataIsoLocal();
    renderizar();
  });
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

/** @returns {void} */
export function registrarAcoesDosRelatorios() {
  registrarAcoes({ encerrarDia: () => executarComTratamento(encerrarPendentes) });
}
