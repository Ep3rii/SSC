// Como o aviso fica na TV: a miniatura da lista de reprodução e a prévia grande, numa janela em 16:9.
/** @import { AvisoDaTv } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { duracaoPorExtenso, resumoDaProgramacao } from './regras-da-programacao.js';

/** @param {AvisoDaTv} aviso @param {boolean} tocar na prévia grande o vídeo toca; na lista, fica parado no primeiro quadro @returns {string} */
function conteudoDoAviso({ tipo, titulo, mensagem, imagem, video }, tocar) {
  if (tipo === 'imagem') return `<img src="/midia-da-tv/${escaparHtml(imagem ?? '')}" alt="">`;
  if (tipo === 'video') return `<video src="/midia-da-tv/${escaparHtml(video ?? '')}" muted playsinline preload="metadata" ${tocar ? 'autoplay loop' : ''}></video>`;
  return `<div class="previa-texto"><strong>${escaparHtml(titulo ?? '')}</strong>${mensagem ? `<span>${escaparHtml(mensagem)}</span>` : ''}</div>`;
}

/** @param {AvisoDaTv} aviso @returns {string} */
export const miniaturaDoAviso = (aviso) => `<div class="previa-do-aviso">${conteudoDoAviso(aviso, false)}</div>`;

/** @param {AvisoDaTv} aviso @returns {void} */
export function abrirPreviaDoAviso(aviso) {
  const tempo = aviso.tipo === 'video' ? `o vídeo inteiro (${duracaoPorExtenso(aviso.duracao)}), sem som` : duracaoPorExtenso(aviso.duracao);
  abrirJanela({
    titulo: `Prévia: ${aviso.titulo || (aviso.tipo === 'video' ? 'Vídeo' : 'Imagem')}`,
    ok: 'Fechar', semCancelar: true, largo: true,
    corpo: `
      <div class="previa-na-tv">${conteudoDoAviso(aviso, true)}</div>
      <p class="dica">Na TV: ${escaparHtml(tempo)} · ${escaparHtml(resumoDaProgramacao(aviso))}.</p>`,
    aoConfirmar: async () => {},
  });
}
