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
import { novidadesEmHtml } from './novidades-da-versao.js';

/** @type {SituacaoDaAtualizacao | null} */
let ultimaSituacao = null;

/** @param {NonNullable<SituacaoDaAtualizacao['disponivel']>} disponivel @returns {string} link seguro para fora do painel */
const botaoDeBaixar = ({ instalador, pagina }) => `<a class="btn pequeno" href="${escaparHtml(instalador?.endereco ?? pagina)}" target="_blank" rel="noopener noreferrer">${instalador ? 'Baixar instalador' : 'Abrir página da versão'}</a>`;

/** @param {NonNullable<SituacaoDaAtualizacao['disponivel']>} disponivel @returns {string} o passo a passo do sistema deste servidor */
function comoAtualizar({ instalador }) {
  const nome = escaparHtml(instalador?.nome ?? '');
  const passo = nome.endsWith('.run')
    ? `no servidor (Linux), baixe o <code>${nome}</code> e rode <code>sudo sh ${nome}</code>`
    : 'no computador servidor (Windows), baixe o instalador e rode por cima do SSC instalado';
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
      ${botaoDeBaixar(disponivel)}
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
  if (!disponivel) return;
  const publicada = disponivel.publicadaEm ? ` · publicada em ${dataBrasileira(disponivel.publicadaEm.slice(0, 10))}` : '';
  abrirJanela({
    titulo: `Novidades do SSC ${disponivel.versao}`,
    ok: 'Entendi',
    largo: true,
    corpo: `
      <p class="dica">Você usa a ${escaparHtml(ultimaSituacao?.atual ?? '')}${publicada}.</p>
      <div class="novidades-da-versao">${novidadesEmHtml(disponivel.novidades)}</div>
      ${comoAtualizar(disponivel)}
      <p>${botaoDeBaixar(disponivel)} <a class="btn pequeno secundario" href="${escaparHtml(disponivel.pagina)}" target="_blank" rel="noopener noreferrer">Página da versão</a></p>`,
    aoConfirmar: async () => {},
  });
}

/** @returns {void} */
export function registrarAcoesDoAvisoDeAtualizacao() {
  registrarAcoes({
    atualizacaoNovidades: () => abrirNovidades(),
    atualizacaoAgoraNao: () => executarComTratamento(async () => {
      const versao = ultimaSituacao?.disponivel?.versao;
      if (!versao) return;
      await mostrarAvisoDeAtualizacao(await chamarApi('/admin/atualizacao/dispensar', { metodo: 'POST', corpo: { versao } }));
    }),
  });
}
