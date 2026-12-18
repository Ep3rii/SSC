// TVs: cada TV cadastrada abre em /tv/?tela=<endereço> e mostra só as chamadas dos seus locais, com o seu som.
// Sem cadastro, /tv continua mostrando todas as chamadas. Os avisos das TVs ficam na mesma tela (secao-de-avisos.js).
/** @import { TvCadastrada } from '../../tipos-do-painel' */
import { botaoDeRemocao, carregarRemocao } from '../cadastros/remocao-de-cadastros.js';
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { copiarTexto } from '../../../shared/copiar-texto.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { carregarLocais } from '../../nucleo/cadastros-carregados.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { situacaoDoCadastro } from '../cadastros/situacao-do-cadastro.js';
import { abrirCadastroDaTv, ESTILOS_DA_TV, SONS_DA_TV } from './janela-da-tv.js';
import { ligarSecaoDeAvisos, secaoDeAvisos } from './secao-de-avisos.js';

/** A última lista recebida: a janela de edição parte dela. @type {TvCadastrada[]} */
let tvsCadastradas = [];

/** @param {string} endereco @returns {string} */
const enderecoCompleto = (endereco) => `${location.origin}/tv/?tela=${endereco}`;

/** @param {number[] | null} locais @returns {string} */
function nomesDosLocais(locais) {
  if (!locais) return 'Todos';
  return locais.map((id) => estadoDoPainel.locais.find((local) => local.id === id)?.nome ?? `local ${id}`).join(', ');
}

/** @param {TvCadastrada} tv @returns {string} */
const linhaDaTv = (tv) => `
          <tr>
            <td data-rotulo="Nome"><strong>${escaparHtml(tv.nome)}</strong></td>
            <td data-rotulo="Endereço"><code class="endereco-da-tv">/tv/?tela=${escaparHtml(tv.endereco)}</code></td>
            <td data-rotulo="Locais">${escaparHtml(nomesDosLocais(tv.locais))}</td>
            <td data-rotulo="Estilo">${ESTILOS_DA_TV.find(([valor]) => valor === tv.estilo)?.[1] ?? 'Padrão'}</td>
            <td data-rotulo="Som">${SONS_DA_TV.find(([valor]) => valor === tv.som)?.[1].split(' (')[0] ?? ''}</td>
            <td data-rotulo="Situação">${situacaoDoCadastro(tv.ativa)}</td>
            <td class="celula-acoes"><div class="acoes">
              <button class="btn pequeno secundario" data-acao="copiarEnderecoDaTv" data-endereco="${escaparHtml(tv.endereco)}">Copiar endereço</button>
              <button class="btn pequeno secundario" data-acao="qrDaTv" data-endereco="${escaparHtml(tv.endereco)}" data-nome="${escaparHtml(tv.nome)}">QR</button>
              <a class="btn pequeno secundario" href="/tv/?tela=${encodeURIComponent(tv.endereco)}" target="_blank" rel="noopener">Abrir</a>
              <button class="btn pequeno secundario" data-acao="editarTv" data-id="${tv.id}">Editar</button>
              ${botaoDeRemocao('tvs', { id: tv.id, nome: tv.nome, ativo: tv.ativa })}
            </div></td>
          </tr>`;

/** @returns {string} */
function tabelaDasTvs() {
  if (!tvsCadastradas.length) {
    return '<p class="dica">Nenhuma TV cadastrada: <code>/tv</code> mostra as chamadas de todos os guichês e consultórios.</p>';
  }
  return `
      <div class="tabela-rolagem"><table class="tabela em-cartoes">
        <thead><tr><th>Nome</th><th>Endereço</th><th>Locais</th><th>Estilo</th><th>Som</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody>${tvsCadastradas.map(linhaDaTv).join('')}</tbody>
      </table></div>`;
}

/** @returns {Promise<void>} */
export async function desenharTvs() {
  const [tvs] = await Promise.all([chamarApi('/tvs'), carregarLocais(), carregarRemocao('tvs')]);
  tvsCadastradas = /** @type {TvCadastrada[]} */ (tvs);
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div><h1>TVs</h1><div class="subtitulo">Cada TV pode mostrar só as chamadas de alguns guichês e consultórios, com o seu som</div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarTv">+ Nova TV</button></div>
    </div>
    <section class="cartao secao-das-tvs">
      <p class="dica">Abra o endereço da TV no navegador dela. Sem cadastro, <code>http://IP:PORTA/tv</code> mostra todas as chamadas.</p>
      ${tabelaDasTvs()}
    </section>
    ${secaoDeAvisos()}`;
  ligarSecaoDeAvisos(tvsCadastradas);
}

/** O QR do endereço: na smart TV, basta apontar a câmera do celular e mandar o link para ela. @param {string} endereco @param {string} nome @returns {void} */
function mostrarQrDaTv(endereco, nome) {
  const completo = enderecoCompleto(endereco);
  abrirJanela({
    titulo: `QR da ${nome}`, ok: 'Fechar', semCancelar: true, aoConfirmar: async () => {},
    corpo: `
      <div class="qr-da-tv">
        <img src="/qr.svg?texto=${encodeURIComponent(completo)}" alt="QR code do endereço da TV">
        <code>${escaparHtml(completo)}</code>
        <p class="dica">Aponte a câmera do celular para abrir o endereço e envie-o para a TV, ou digite-o no navegador dela.</p>
      </div>`,
  });
}

/** @returns {void} */
export function registrarAcoesDeTvs() {
  registrarAcoes({
    editarTv: ({ id }) => abrirCadastroDaTv(tvsCadastradas.find((tv) => tv.id === Number(id)) ?? null),
    qrDaTv: ({ endereco = '', nome = '' }) => mostrarQrDaTv(endereco, nome),
    copiarEnderecoDaTv: ({ endereco = '' }) => executarComTratamento(async () => {
      const copiou = await copiarTexto(enderecoCompleto(endereco));
      mostrarAviso(copiou ? 'Endereço copiado.' : `Não foi possível copiar: ${enderecoCompleto(endereco)}`, copiou ? 'ok' : 'erro');
    }),
  });
}
