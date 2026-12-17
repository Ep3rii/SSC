// TVs › Avisos: a lista de reprodução de uma TV (ou de todas), na ordem da rodada. Arrastar um aviso (ou usar
// ↑ e ↓) muda a ordem só entre os avisos que aparecem na lista; os das outras TVs ficam onde estão.
/** @import { AvisoDaTv } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { miniaturaDoAviso } from './previa-do-aviso.js';
import { duracaoPorExtenso, noArHoje, resumoDaProgramacao } from './regras-da-programacao.js';

/** @type {Record<AvisoDaTv['tipo'], string>} */
const NOME_DO_TIPO = { texto: 'Texto', imagem: 'Imagem', video: 'Vídeo' };

/** @param {AvisoDaTv} aviso @returns {string} */
function situacaoDoAviso(aviso) {
  const hoje = dataIsoLocal();
  if (!aviso.ativo) return '<span class="selo cancelado">Inativo</span>';
  if (aviso.inicio && aviso.inicio > hoje) return `<span class="selo">A partir de ${dataBrasileira(aviso.inicio)}</span>`;
  if (aviso.fim && aviso.fim < hoje) return '<span class="selo cancelado">Período encerrado</span>';
  if (!noArHoje(aviso, hoje, new Date().getDay())) return '<span class="selo">Não passa hoje</span>';
  return '<span class="selo no-ar">No ar hoje</span>';
}

/** @param {AvisoDaTv} aviso @returns {string} */
function periodoDoAviso({ inicio, fim }) {
  if (!inicio && !fim) return '';
  if (inicio && fim) return ` · de ${dataBrasileira(inicio)} a ${dataBrasileira(fim)}`;
  return inicio ? ` · a partir de ${dataBrasileira(inicio)}` : ` · até ${dataBrasileira(/** @type {string} */ (fim))}`;
}

/**
 * @param {AvisoDaTv} aviso @param {number} posicao @param {number} total @param {(tvs: number[] | null) => string} nomesDasTvs
 * @returns {string}
 */
const itemDaLista = (aviso, posicao, total, nomesDasTvs) => `
        <li class="item-da-reproducao" draggable="true" data-id="${aviso.id}">
          <span class="alca-de-arrastar" aria-hidden="true" title="Arraste para mudar a ordem">⠿</span>
          <button type="button" class="botao-da-previa" data-aviso="previa" data-id="${aviso.id}" aria-label="Ver a prévia">${miniaturaDoAviso(aviso)}</button>
          <div class="dados-do-aviso">
            <strong>${escaparHtml(aviso.titulo || NOME_DO_TIPO[aviso.tipo])}</strong>
            <span class="dica">${NOME_DO_TIPO[aviso.tipo]} · ${duracaoPorExtenso(aviso.duracao)} · ${escaparHtml(resumoDaProgramacao(aviso))}${periodoDoAviso(aviso)}</span>
            <span class="dica">${escaparHtml(nomesDasTvs(aviso.tvs))}</span>
            <span>${situacaoDoAviso(aviso)}</span>
          </div>
          <div class="acoes">
            <button type="button" class="btn pequeno secundario" data-aviso="subir" data-id="${aviso.id}" ${posicao === 0 ? 'disabled' : ''} aria-label="Mostrar antes">↑</button>
            <button type="button" class="btn pequeno secundario" data-aviso="descer" data-id="${aviso.id}" ${posicao === total - 1 ? 'disabled' : ''} aria-label="Mostrar depois">↓</button>
            <button type="button" class="btn pequeno secundario" data-aviso="editar" data-id="${aviso.id}">Editar</button>
            <button type="button" class="btn pequeno secundario" data-aviso="excluir" data-id="${aviso.id}">Excluir</button>
          </div>
        </li>`;

/** @param {AvisoDaTv[]} avisos na ordem da rodada @param {(tvs: number[] | null) => string} nomesDasTvs @returns {string} */
export const listaDeReproducao = (avisos, nomesDasTvs) => `<ol class="lista-de-reproducao">${avisos.map((aviso, posicao) => itemDaLista(aviso, posicao, avisos.length, nomesDasTvs)).join('')}</ol>`;

/** @param {HTMLElement} lista @returns {number[]} os ids na ordem em que estão na tela */
const idsNaTela = (lista) => [...lista.querySelectorAll('[data-id].item-da-reproducao')].map((item) => Number(/** @type {HTMLElement} */ (item).dataset.id));

/**
 * Arrastar e soltar: o item vai para antes ou depois do item sob o ponteiro; ao soltar, manda a ordem nova.
 * @param {HTMLElement} area onde a lista é desenhada (o ouvinte fica nela e serve para os redesenhos)
 * @param {(ids: number[]) => void} aoReordenar
 * @returns {void}
 */
export function ligarArrastar(area, aoReordenar) {
  /** @type {HTMLElement | null} */
  let arrastado = null;
  area.addEventListener('dragstart', (evento) => {
    arrastado = /** @type {HTMLElement} */ (evento.target).closest('.item-da-reproducao');
    arrastado?.classList.add('arrastando');
  });
  area.addEventListener('dragover', (evento) => {
    const alvo = /** @type {HTMLElement} */ (evento.target).closest('.item-da-reproducao');
    if (!arrastado || !alvo || alvo === arrastado) return;
    evento.preventDefault();
    const { top, height } = alvo.getBoundingClientRect();
    alvo.parentElement?.insertBefore(arrastado, evento.clientY < top + height / 2 ? alvo : alvo.nextSibling);
  });
  area.addEventListener('dragend', () => {
    if (!arrastado) return;
    arrastado.classList.remove('arrastando');
    const lista = /** @type {HTMLElement} */ (arrastado.parentElement);
    arrastado = null;
    aoReordenar(idsNaTela(lista));
  });
}
