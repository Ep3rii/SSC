// Janela do aviso: a imagem ou o vídeo sobe assim que é escolhido, e o aviso guarda só o nome devolvido pelo
// servidor. Do vídeo, o painel lê a duração antes de enviar: é o tempo dele na TV.
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { duracaoPorExtenso } from './regras-da-programacao.js';

/** O mesmo limite do servidor (server/avisos-da-tv/validar-aviso.js). */
const DURACAO_MAXIMA_DO_VIDEO_S = 300;

/** @param {'imagem' | 'video'} tipo @param {string} nome @returns {string} */
export const previaDaMidia = (tipo, nome) => (tipo === 'video'
  ? `<video src="/midia-da-tv/${escaparHtml(nome)}" muted autoplay loop playsinline></video>`
  : `<img src="/midia-da-tv/${escaparHtml(nome)}" alt="">`);

/** @param {File} arquivo @returns {Promise<number>} segundos, arredondados para cima */
function lerDuracaoDoVideo(arquivo) {
  return new Promise((resolver, recusar) => {
    const video = document.createElement('video');
    const endereco = URL.createObjectURL(arquivo);
    /** @param {number} segundos */
    const terminar = (segundos) => { URL.revokeObjectURL(endereco); resolver(Math.ceil(segundos)); };
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration)) return terminar(video.duration);
      // WebM gravado por navegador ou celular pode vir sem a duração: pular para o fim faz o navegador medi-la
      video.ondurationchange = () => { if (Number.isFinite(video.duration)) terminar(video.duration); };
      video.currentTime = Number.MAX_SAFE_INTEGER;
      return undefined;
    };
    video.onerror = () => { URL.revokeObjectURL(endereco); recusar(new Error('Este navegador não abre o vídeo: envie um MP4 (H.264) ou WebM.')); };
    video.src = endereco;
  });
}

/** @param {string} seletor @returns {HTMLInputElement} */
const campo = (seletor) => /** @type {HTMLInputElement} */ (document.querySelector(`#modal-corpo ${seletor}`));

/** @param {File} escolhido @returns {Promise<void>} */
async function enviarVideo(escolhido) {
  const segundos = await lerDuracaoDoVideo(escolhido);
  if (segundos > DURACAO_MAXIMA_DO_VIDEO_S) throw new Error(`O vídeo tem ${duracaoPorExtenso(segundos)}; o máximo na TV é 5 minutos.`);
  const previa = /** @type {HTMLElement} */ (document.getElementById('previa-da-midia'));
  previa.innerHTML = '<span class="dica">Enviando o vídeo…</span>';
  /** @type {{ video: string }} */
  const { video } = await chamarApi('/avisos-da-tv/video', { metodo: 'POST', arquivo: escolhido });
  campo('[name=video]').value = video;
  campo('[name=duracao]').value = String(Math.max(5, segundos));
  /** @type {HTMLElement} */ (document.getElementById('duracao-do-video')).textContent = `Duração do vídeo: ${duracaoPorExtenso(segundos)}.`;
  previa.innerHTML = previaDaMidia('video', video);
}

/** @param {File} escolhido @returns {Promise<void>} */
async function enviarImagem(escolhido) {
  /** @type {{ imagem: string }} */
  const { imagem } = await chamarApi('/avisos-da-tv/imagem', { metodo: 'POST', arquivo: escolhido });
  campo('[name=imagem]').value = imagem;
  /** @type {HTMLElement} */ (document.getElementById('previa-da-midia')).innerHTML = previaDaMidia('imagem', imagem);
}

/** @param {'imagem' | 'video'} tipo @returns {void} */
export function ligarEnvioDaMidia(tipo) {
  const arquivo = /** @type {HTMLInputElement | null} */ (document.getElementById('arquivo-do-aviso'));
  arquivo?.addEventListener('change', () => executarComTratamento(async () => {
    const escolhido = arquivo.files?.[0];
    if (escolhido) await (tipo === 'video' ? enviarVideo(escolhido) : enviarImagem(escolhido));
  }));
}
