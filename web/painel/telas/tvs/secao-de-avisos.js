// TVs › Avisos: textos, imagens e vídeos que as TVs mostram na área principal, nos intervalos entre as chamadas.
// A lista é a de reprodução de uma TV (ou de todas), com o tempo da rodada de hoje, a ordem por arrastar e o
// intervalo sem chamada antes de os avisos voltarem.
/** @import { AvisoDaTv, TvCadastrada } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { abrirCadastroDoAviso } from './janela-do-aviso.js';
import { ligarArrastar, listaDeReproducao } from './lista-de-reproducao.js';
import { abrirPreviaDoAviso } from './previa-do-aviso.js';
import { avisosDaTv, duracaoPorExtenso, rodadaDeHoje } from './regras-da-programacao.js';

const INTERVALOS_S = [10, 20, 30, 45, 60, 120, 300];

/**
 * A última lista recebida, as TVs, a TV escolhida no filtro (null = todas) e o intervalo depois da chamada.
 * @type {{ avisos: AvisoDaTv[], tvs: TvCadastrada[], tvId: number | null, intervalo: number }}
 */
const estadoDosAvisos = { avisos: [], tvs: [], tvId: null, intervalo: 20 };

/** @returns {string} a seção vazia; a lista chega por carregarAvisos */
export const secaoDeAvisos = () => `
    <section class="cartao secao-dos-avisos" id="secao-avisos">
      <div class="topo-da-secao">
        <h2>Avisos nas TVs</h2>
        <div class="acoes-da-secao">
          <button type="button" class="btn" data-aviso="novo" data-tipo="texto">+ Texto</button>
          <button type="button" class="btn secundario" data-aviso="novo" data-tipo="imagem">+ Imagem</button>
          <button type="button" class="btn secundario" data-aviso="novo" data-tipo="video">+ Vídeo</button>
        </div>
      </div>
      <div class="controles-dos-avisos"></div>
      <div class="conteudo-dos-avisos"><p class="dica">Lendo os avisos…</p></div>
    </section>`;

/** @param {number[] | null} tvs @returns {string} */
const nomesDasTvs = (tvs) => (tvs ? tvs.map((id) => estadoDosAvisos.tvs.find((tv) => tv.id === id)?.nome ?? `TV ${id}`).join(', ') : 'Todas as TVs');

/** @returns {string} o filtro por TV, o intervalo e o resumo da rodada */
function controles() {
  const { tvs, tvId, intervalo } = estadoDosAvisos;
  const rodada = rodadaDeHoje(avisosDaTv(estadoDosAvisos.avisos, tvId), dataIsoLocal(), new Date().getDay());
  const opcoesDeTv = [`<option value="">Todas as TVs</option>`, ...tvs.map(({ id, nome }) => `<option value="${id}" ${tvId === id ? 'selected' : ''}>${escaparHtml(nome)}</option>`)];
  return `
      <div class="barra-dos-avisos">
        ${tvs.length ? `<label>Lista de reprodução <select id="avisos-tv">${opcoesDeTv.join('')}</select></label>` : ''}
        <label>Tempo sem chamada até os avisos voltarem
          <select id="avisos-intervalo">${INTERVALOS_S.map((segundos) => `<option value="${segundos}" ${segundos === intervalo ? 'selected' : ''}>${duracaoPorExtenso(segundos)}</option>`).join('')}</select></label>
      </div>
      <p class="dica">Rodada de hoje${tvId === null ? '' : ' nesta TV'}: ${rodada.quantos} ${rodada.quantos === 1 ? 'aviso' : 'avisos'}, ${duracaoPorExtenso(rodada.segundos)}.
        Uma chamada sempre interrompe o aviso. Arraste um aviso (ou use ↑ e ↓) para mudar a ordem.</p>`;
}

/** @returns {void} */
function mostrarAvisos() {
  const controlesNaTela = document.querySelector('#secao-avisos .controles-dos-avisos');
  const conteudo = document.querySelector('#secao-avisos .conteudo-dos-avisos');
  if (!controlesNaTela || !conteudo) return;
  controlesNaTela.innerHTML = controles();
  const daTv = avisosDaTv(estadoDosAvisos.avisos, estadoDosAvisos.tvId);
  conteudo.innerHTML = daTv.length ? listaDeReproducao(daTv, nomesDasTvs) : '<p class="dica">Nenhum aviso nesta lista. A TV mostra só as chamadas.</p>';
}

/** @param {TvCadastrada[]} tvs @returns {Promise<void>} */
export async function carregarAvisos(tvs) {
  estadoDosAvisos.tvs = tvs;
  const [avisos, configuracao] = await Promise.all([chamarApi('/avisos-da-tv'), chamarApi('/config')]);
  estadoDosAvisos.avisos = /** @type {AvisoDaTv[]} */ (avisos);
  estadoDosAvisos.intervalo = Number(/** @type {{ tv_intervalo_avisos?: number }} */ (configuracao).tv_intervalo_avisos) || 20;
  mostrarAvisos();
}

/** @param {number[]} ids a ordem nova da lista na tela @returns {void} */
function reordenar(ids) {
  executarComTratamento(async () => {
    estadoDosAvisos.avisos = await chamarApi('/avisos-da-tv/ordem', { metodo: 'POST', corpo: { ids } });
    mostrarAvisos();
  });
}

/** @param {AvisoDaTv} aviso @param {-1 | 1} passo @returns {void} */
function moverUmaCasa(aviso, passo) {
  const ids = avisosDaTv(estadoDosAvisos.avisos, estadoDosAvisos.tvId).map(({ id }) => id);
  const posicao = ids.indexOf(aviso.id);
  [ids[posicao], ids[posicao + passo]] = [ids[posicao + passo], ids[posicao]];
  reordenar(ids);
}

/** @param {AvisoDaTv} aviso @returns {void} */
function confirmarExclusao(aviso) {
  abrirJanela({
    titulo: 'Excluir este aviso?', ok: 'Excluir', perigo: true,
    corpo: `<p>"${escaparHtml(aviso.titulo || 'Sem título')}" sai de todas as TVs.</p>`,
    aoConfirmar: async () => {
      await chamarApi(`/avisos-da-tv/${aviso.id}`, { metodo: 'DELETE' });
      mostrarAviso('Aviso excluído.', 'ok');
      await carregarAvisos(estadoDosAvisos.tvs);
    },
  });
}

/** @param {HTMLElement} botao @returns {void} */
function aoClicar(botao) {
  const { aviso: acao, id, tipo } = botao.dataset;
  const aviso = estadoDosAvisos.avisos.find((existente) => existente.id === Number(id)) ?? null;
  const aoSalvar = () => carregarAvisos(estadoDosAvisos.tvs);
  if (acao === 'novo') {
    abrirCadastroDoAviso({ tipo: tipo === 'imagem' || tipo === 'video' ? tipo : 'texto', aviso: null, tvs: estadoDosAvisos.tvs, aoSalvar });
    return;
  }
  if (!aviso) return;
  /** @type {Record<string, () => void>} */
  const acoes = {
    editar: () => abrirCadastroDoAviso({ tipo: aviso.tipo, aviso, tvs: estadoDosAvisos.tvs, aoSalvar }),
    excluir: () => confirmarExclusao(aviso),
    previa: () => abrirPreviaDoAviso(aviso),
    subir: () => moverUmaCasa(aviso, -1),
    descer: () => moverUmaCasa(aviso, 1),
  };
  acoes[acao ?? '']?.();
}

/** @param {HTMLSelectElement} campo @returns {void} */
function aoMudarControle(campo) {
  if (campo.id === 'avisos-tv') {
    estadoDosAvisos.tvId = campo.value ? Number(campo.value) : null;
    mostrarAvisos();
  }
  if (campo.id === 'avisos-intervalo') {
    executarComTratamento(async () => {
      await chamarApi('/avisos-da-tv/intervalo', { metodo: 'PUT', corpo: { segundos: Number(campo.value) } });
      estadoDosAvisos.intervalo = Number(campo.value);
      mostrarAviso('Intervalo salvo. As TVs já receberam.', 'ok');
    });
  }
}

/** @param {TvCadastrada[]} tvs @returns {void} */
export function ligarSecaoDeAvisos(tvs) {
  const secao = document.getElementById('secao-avisos');
  secao?.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-aviso]'));
    if (botao && !(/** @type {HTMLButtonElement} */ (botao).disabled)) aoClicar(botao);
  });
  secao?.addEventListener('change', (evento) => aoMudarControle(/** @type {HTMLSelectElement} */ (evento.target)));
  if (secao) ligarArrastar(secao, reordenar);
  executarComTratamento(() => carregarAvisos(tvs));
}
