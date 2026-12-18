// Faixa no topo do painel, só para o administrador, quando sai uma versão nova do SSC.
/** @import { SituacaoDaAtualizacao } from '../tipos-do-painel' */
import { chamarApi } from '../../shared/cliente-da-api.js';
import { escaparHtml } from '../../shared/escapar-html.js';
import { dataBrasileira } from '../../shared/formatos-de-data.js';
import { registrarAcoes } from '../nucleo/acoes-de-clique.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';
import { usuarioTemPerfil } from '../nucleo/estado-do-painel.js';
import { abrirJanela } from '../nucleo/janela-modal.js';
import { executarComTratamento } from '../nucleo/tratamento-de-erros.js';
import { markdownSimplesEmHtml } from '../nucleo/markdown-simples.js';
import { pedirAtualizacao, rotuloDoAtualizar } from './atualizar-agora.js';

/** @type {SituacaoDaAtualizacao | null} */
let ultimaSituacao = null;

/**
 * Edição AT: o botão que atualiza pelo painel; sem instalador para este servidor, o link da página da versão.
 * @param {SituacaoDaAtualizacao} situacao @returns {string}
 */
function botaoDeAtualizar(situacao) {
  const rotulo = rotuloDoAtualizar(situacao);
  if (rotulo) return `<button type="button" class="btn pequeno" data-acao="atualizacaoAgora">${rotulo}</button>`;
  return `<a class="btn pequeno" href="${escaparHtml(situacao.disponivel?.pagina ?? '')}" target="_blank" rel="noopener noreferrer">Abrir página da versão</a>`;
}

/** @type {Record<string, string>} o passo a passo, pelo botão que este servidor tem */
const PASSO_DA_ATUALIZACAO = {
  'Atualizar agora': 'clique em <strong>Atualizar agora</strong>: o servidor baixa, confere e instala a versão nova, e fica fora do ar por cerca de 1 minuto',
  'Baixar no servidor': 'clique em <strong>Baixar no servidor</strong> e rode no servidor (Linux) o comando que aparecer',
};

/** @param {SituacaoDaAtualizacao} situacao @returns {string} */
function comoAtualizar(situacao) {
  const passo = PASSO_DA_ATUALIZACAO[rotuloDoAtualizar(situacao) ?? ''] ?? 'baixe o instalador na página da versão e rode no servidor, por cima do SSC instalado';
  return `<p><strong>Como atualizar:</strong> ${passo}. Os dados são mantidos; por garantia, faça antes um backup em Configurações › Backups.</p>`;
}

/** @param {SituacaoDaAtualizacao | null} [situacao] já buscada (ex.: pela seção Atualizações) @returns {Promise<void>} */
export async function mostrarAvisoDeAtualizacao(situacao) {
  const faixa = elemento('#faixa-atualizacao');
  ultimaSituacao = situacao ?? (usuarioTemPerfil('admin')
    ? await /** @type {Promise<SituacaoDaAtualizacao>} */ (chamarApi('/admin/atualizacao')).catch(() => null) : null);
  const disponivel = ultimaSituacao?.disponivel;
  const mostrar = Boolean(disponivel && ultimaSituacao?.dispensada !== disponivel.versao);
  faixa.classList.toggle('oculto', !mostrar);
  if (!mostrar || !disponivel || !ultimaSituacao) return;
  faixa.innerHTML = `<p><strong>SSC ${escaparHtml(disponivel.versao)} disponível.</strong> Este servidor usa a ${escaparHtml(ultimaSituacao.atual)}.</p>
    <div class="acoes-da-faixa">
      <button class="btn pequeno secundario" data-acao="atualizacaoNovidades">Ver novidades</button>
      ${botaoDeAtualizar(ultimaSituacao)}
      <button class="btn pequeno link" data-acao="atualizacaoAgoraNao">Agora não</button>
    </div>`;
}

/** @returns {void} */
export function esconderAvisoDeAtualizacao() {
  elemento('#faixa-atualizacao').classList.add('oculto');
}

/** @returns {void} */
export function abrirNovidades() {
  const disponivel = ultimaSituacao?.disponivel;
  if (!disponivel || !ultimaSituacao) return;
  const situacao = ultimaSituacao;
  const publicada = disponivel.publicadaEm ? ` · publicada em ${dataBrasileira(disponivel.publicadaEm.slice(0, 10))}` : '';
  abrirJanela({
    titulo: `Novidades do SSC ${disponivel.versao}`,
    ok: 'Entendi',
    largo: true,
    corpo: `
      <p class="dica">Você usa a ${escaparHtml(ultimaSituacao?.atual ?? '')}${publicada}.</p>
      <div class="novidades-da-versao">${markdownSimplesEmHtml(disponivel.novidades)}</div>
      ${comoAtualizar(situacao)}
      <p>${botaoDeAtualizar(situacao)} <a class="btn pequeno secundario" href="${escaparHtml(disponivel.pagina)}" target="_blank" rel="noopener noreferrer">Página da versão</a></p>`,
    aoConfirmar: async () => {},
  });
}

/** @returns {void} */
export function registrarAcoesDoAvisoDeAtualizacao() {
  registrarAcoes({
    atualizacaoNovidades: () => abrirNovidades(),
    atualizacaoAgora: () => executarComTratamento(() => pedirAtualizacao(ultimaSituacao)),
    atualizacaoAgoraNao: () => executarComTratamento(async () => {
      const versao = ultimaSituacao?.disponivel?.versao;
      if (!versao) return;
      await mostrarAvisoDeAtualizacao(await chamarApi('/admin/atualizacao/dispensar', { metodo: 'POST', corpo: { versao } }));
    }),
  });
}
