// Configurações › Atualizações: versão em uso, última consulta, "Verificar agora" e ligar/desligar a consulta.
/** @import { SituacaoDaAtualizacao } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { abrirNovidades, mostrarAvisoDeAtualizacao } from '../../sessao/aviso-de-atualizacao.js';
import { pedirAtualizacao, rotuloDoAtualizar } from '../../sessao/atualizar-agora.js';

/** @type {SituacaoDaAtualizacao | null} */
let situacaoNaSecao = null;

/** @returns {string} a seção vazia; o conteúdo chega por carregarSecaoDeAtualizacoes */
export const secaoDeAtualizacoes = () => `
    <section id="secao-atualizacoes" class="cartao secao-atualizacoes">
      <div class="topo-da-secao">
        <h2>Atualizações</h2>
        <div class="acoes-da-secao"><button type="button" class="btn secundario" data-atualizacao="verificar">Verificar agora</button></div>
      </div>
      <div class="conteudo-das-atualizacoes"><p class="dica">Lendo…</p></div>
    </section>`;

/** @param {string} iso @returns {string} */
const quando = (iso) => `${dataBrasileira(dataIsoLocal(new Date(iso)))} às ${horaMinutoLocal(new Date(iso))}`;

/** @param {SituacaoDaAtualizacao} situacao @returns {string} */
function textoDaSituacao(situacao) {
  const { disponivel, verificadoEm, erro, ligado } = situacao;
  if (disponivel) {
    const rotulo = rotuloDoAtualizar(situacao);
    return `<p class="resultado-da-rede ok"><strong>Versão ${escaparHtml(disponivel.versao)} disponível.</strong>
      ${rotulo ? `<button type="button" class="btn pequeno" data-atualizacao="agora">${rotulo}</button>` : ''}
      <button type="button" class="btn pequeno link" data-atualizacao="novidades">Ver novidades</button></p>`;
  }
  if (erro) return `<p class="dica">Não foi possível consultar a última versão${verificadoEm ? ` (${quando(verificadoEm)})` : ''}: ${escaparHtml(erro)}. Sem internet no servidor, isso é esperado.</p>`;
  if (verificadoEm) return `<p class="situacao-da-rede">Este servidor está na versão mais recente (consultado em ${quando(verificadoEm)}).</p>`;
  return `<p class="dica">${ligado ? 'Ainda não consultado desde que o servidor iniciou.' : 'Consulta desligada.'}</p>`;
}

/** Edição MN: nada de consulta nem de opção; só como atualizar à mão. */
const TEXTO_DA_EDICAO_MANUAL = `<p class="dica">Edição MN (manual): este servidor não procura versões novas. Para atualizar, rode no servidor
      o instalador da versão nova, por cima do SSC instalado; os dados são mantidos.</p>`;

/** @param {SituacaoDaAtualizacao} situacao @returns {string} */
const conteudoDasAtualizacoes = (situacao) => (situacao.edicao === 'MN' ? `
      <p>Versão em uso: <strong>${escaparHtml(situacao.atual)} MN</strong></p>
      ${TEXTO_DA_EDICAO_MANUAL}` : `
      <p>Versão em uso: <strong>${escaparHtml(situacao.atual)} AT</strong></p>
      ${textoDaSituacao(situacao)}
      <label class="linha-check"><input type="checkbox" id="verificar-atualizacoes" ${situacao.ligado ? 'checked' : ''}>
        Verificar novas versões automaticamente</label>
      <p class="dica">Duas vezes por dia o servidor consulta a última versão publicada no GitHub. Nenhum dado da clínica é enviado; o GitHub só vê o endereço de internet da clínica.</p>`);

/** @param {SituacaoDaAtualizacao} situacao @returns {void} */
function desenhar(situacao) {
  situacaoNaSecao = situacao;
  const conteudo = document.querySelector('#secao-atualizacoes .conteudo-das-atualizacoes');
  if (conteudo) conteudo.innerHTML = conteudoDasAtualizacoes(situacao);
  document.querySelector('#secao-atualizacoes [data-atualizacao="verificar"]')?.classList.toggle('oculto', situacao.edicao === 'MN');
  mostrarAvisoDeAtualizacao(situacao);
}

/** @returns {Promise<void>} */
const carregarSecaoDeAtualizacoes = async () => desenhar(await chamarApi('/admin/atualizacao'));

/** @returns {void} */
export function ligarSecaoDeAtualizacoes() {
  const secao = document.getElementById('secao-atualizacoes');
  secao?.addEventListener('click', (evento) => {
    const acao = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-atualizacao]'))?.dataset.atualizacao;
    if (acao === 'novidades') abrirNovidades();
    if (acao === 'agora') executarComTratamento(() => pedirAtualizacao(situacaoNaSecao));
    if (acao === 'verificar') {
      executarComTratamento(async () => {
        /** @type {SituacaoDaAtualizacao} */
        const situacao = await chamarApi('/admin/atualizacao/verificar', { metodo: 'POST' });
        desenhar(situacao);
        if (!situacao.ligado) mostrarAviso('A consulta está desligada: marque "Verificar novas versões automaticamente".', 'erro');
      });
    }
  });
  secao?.addEventListener('change', (evento) => {
    const caixa = /** @type {HTMLInputElement} */ (evento.target);
    if (caixa.id !== 'verificar-atualizacoes') return;
    executarComTratamento(async () => {
      await chamarApi('/admin/config', { metodo: 'PUT', corpo: { verificar_atualizacoes: caixa.checked ? '1' : '0' } });
      mostrarAviso(caixa.checked ? 'O servidor vai consultar novas versões.' : 'Consulta de novas versões desligada.', 'ok');
      await carregarSecaoDeAtualizacoes();
    });
  });
  executarComTratamento(carregarSecaoDeAtualizacoes);
}
