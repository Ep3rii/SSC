// TVs › Avisos: textos e imagens que as TVs mostram na área principal, nos intervalos entre as chamadas.
/** @import { AvisoDaTv, TvCadastrada } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { abrirCadastroDoAviso } from './janela-do-aviso.js';

/** A última lista recebida e as TVs (para os nomes e a janela). @type {{ avisos: AvisoDaTv[], tvs: TvCadastrada[] }} */
const estadoDosAvisos = { avisos: [], tvs: [] };

/** @returns {string} a seção vazia; a lista chega por carregarAvisos */
export const secaoDeAvisos = () => `
    <section class="cartao secao-dos-avisos" id="secao-avisos">
      <div class="topo-da-secao">
        <h2>Avisos nas TVs</h2>
        <div class="acoes-da-secao">
          <button type="button" class="btn" data-aviso="novo" data-tipo="texto">+ Aviso de texto</button>
          <button type="button" class="btn secundario" data-aviso="novo" data-tipo="imagem">+ Aviso de imagem</button>
        </div>
      </div>
      <p class="dica">Os avisos aparecem no lugar da chamada atual depois de 20 segundos sem chamada, um de cada vez. Uma chamada sempre interrompe o aviso.</p>
      <div class="conteudo-dos-avisos"><p class="dica">Lendo os avisos…</p></div>
    </section>`;

/** @param {AvisoDaTv} aviso @returns {string} */
function situacaoDoAviso({ ativo, inicio, fim }) {
  const hoje = dataIsoLocal();
  if (!ativo) return '<span class="selo cancelado">Inativo</span>';
  if (inicio && inicio > hoje) return `<span class="selo">A partir de ${dataBrasileira(inicio)}</span>`;
  if (fim && fim < hoje) return '<span class="selo cancelado">Período encerrado</span>';
  return 'No ar';
}

/** @param {AvisoDaTv} aviso @returns {string} */
function periodoDoAviso({ inicio, fim }) {
  if (!inicio && !fim) return 'Sempre';
  if (inicio && fim) return `De ${dataBrasileira(inicio)} a ${dataBrasileira(fim)}`;
  return inicio ? `A partir de ${dataBrasileira(inicio)}` : `Até ${dataBrasileira(/** @type {string} */ (fim))}`;
}

/** @param {number[] | null} tvs @returns {string} */
const nomesDasTvs = (tvs) => (tvs ? tvs.map((id) => estadoDosAvisos.tvs.find((tv) => tv.id === id)?.nome ?? `TV ${id}`).join(', ') : 'Todas as TVs');

/** Como o aviso fica na TV, em miniatura. @param {AvisoDaTv} aviso @returns {string} */
const previaDoAviso = ({ tipo, titulo, mensagem, imagem }) => `
          <div class="previa-do-aviso">${tipo === 'imagem'
    ? `<img src="/midia-da-tv/${escaparHtml(imagem ?? '')}" alt="">`
    : `<div class="previa-texto"><strong>${escaparHtml(titulo ?? '')}</strong>${mensagem ? `<span>${escaparHtml(mensagem)}</span>` : ''}</div>`}</div>`;

/** @param {AvisoDaTv} aviso @param {number} posicao @returns {string} */
const cartaoDoAviso = (aviso, posicao) => `
        <li class="cartao-aviso">
          ${previaDoAviso(aviso)}
          <div class="dados-do-aviso">
            <strong>${escaparHtml(aviso.titulo || (aviso.tipo === 'imagem' ? 'Imagem' : ''))}</strong>
            <span class="dica">${periodoDoAviso(aviso)} · ${aviso.duracao} s · ${escaparHtml(nomesDasTvs(aviso.tvs))}</span>
            <span>${situacaoDoAviso(aviso)}</span>
          </div>
          <div class="acoes">
            <button type="button" class="btn pequeno secundario" data-aviso="mover" data-direcao="cima" data-id="${aviso.id}" ${posicao === 0 ? 'disabled' : ''} aria-label="Mostrar antes">↑</button>
            <button type="button" class="btn pequeno secundario" data-aviso="mover" data-direcao="baixo" data-id="${aviso.id}"
              ${posicao === estadoDosAvisos.avisos.length - 1 ? 'disabled' : ''} aria-label="Mostrar depois">↓</button>
            <button type="button" class="btn pequeno secundario" data-aviso="editar" data-id="${aviso.id}">Editar</button>
            <button type="button" class="btn pequeno secundario" data-aviso="excluir" data-id="${aviso.id}">Excluir</button>
          </div>
        </li>`;

/** @returns {void} */
function mostrarAvisos() {
  const conteudo = document.querySelector('#secao-avisos .conteudo-dos-avisos');
  if (!conteudo) return;
  conteudo.innerHTML = estadoDosAvisos.avisos.length
    ? `<ol class="lista-de-avisos">${estadoDosAvisos.avisos.map(cartaoDoAviso).join('')}</ol>`
    : '<p class="dica">Nenhum aviso ainda. As TVs mostram só as chamadas.</p>';
}

/** @param {TvCadastrada[]} tvs @returns {Promise<void>} */
export async function carregarAvisos(tvs) {
  estadoDosAvisos.tvs = tvs;
  estadoDosAvisos.avisos = await chamarApi('/avisos-da-tv');
  mostrarAvisos();
}

/** @param {AvisoDaTv} aviso @returns {void} */
function confirmarExclusao(aviso) {
  abrirJanela({
    titulo: 'Excluir este aviso?', ok: 'Excluir',
    corpo: `<p>"${escaparHtml(aviso.titulo || 'Imagem')}" sai de todas as TVs.</p>`,
    aoConfirmar: async () => {
      await chamarApi(`/avisos-da-tv/${aviso.id}`, { metodo: 'DELETE' });
      mostrarAviso('Aviso excluído.', 'ok');
      await carregarAvisos(estadoDosAvisos.tvs);
    },
  });
}

/** @param {HTMLElement} botao @returns {void} */
function aoClicar(botao) {
  const { aviso: acao, id, tipo, direcao } = botao.dataset;
  const aviso = estadoDosAvisos.avisos.find((existente) => existente.id === Number(id)) ?? null;
  const aoSalvar = () => carregarAvisos(estadoDosAvisos.tvs);
  if (acao === 'novo') return abrirCadastroDoAviso({ tipo: tipo === 'imagem' ? 'imagem' : 'texto', aviso: null, tvs: estadoDosAvisos.tvs, aoSalvar });
  if (!aviso) return undefined;
  if (acao === 'editar') return abrirCadastroDoAviso({ tipo: aviso.tipo, aviso, tvs: estadoDosAvisos.tvs, aoSalvar });
  if (acao === 'excluir') return confirmarExclusao(aviso);
  executarComTratamento(async () => {
    estadoDosAvisos.avisos = await chamarApi(`/avisos-da-tv/${aviso.id}/mover`, { metodo: 'POST', corpo: { direcao } });
    mostrarAvisos();
  });
  return undefined;
}

/** @param {TvCadastrada[]} tvs @returns {void} */
export function ligarSecaoDeAvisos(tvs) {
  document.getElementById('secao-avisos')?.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-aviso]'));
    if (botao && !(/** @type {HTMLButtonElement} */ (botao).disabled)) aoClicar(botao);
  });
  executarComTratamento(() => carregarAvisos(tvs));
}
