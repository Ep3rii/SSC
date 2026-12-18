// Cadastro de um aviso das TVs: texto (título e mensagem), imagem (PNG, JPEG ou WebP, até 2 MB) ou vídeo
// (MP4 ou WebM, até 100 MB e 5 minutos, sem som), com duração, período, programação (dias, horários e
// frequência), TVs e situação.
/** @import { AvisoDaTv, DadosDoFormulario, TvCadastrada } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { camposDaProgramacao, lerProgramacao } from './campos-da-programacao.js';
import { ligarEnvioDaMidia, previaDaMidia } from './midia-do-aviso.js';
import { duracaoPorExtenso } from './regras-da-programacao.js';

/** @typedef {'texto' | 'imagem' | 'video'} TipoDoAviso */

const LEMBRETE_LGPD = '<p class="dica">Não coloque nomes nem outros dados de pacientes nos avisos: a TV fica na sala de espera.</p>';
/** @type {Record<TipoDoAviso, string>} */
const NOME_DO_TIPO = { texto: 'de texto', imagem: 'de imagem', video: 'de vídeo' };
/** @type {Record<'imagem' | 'video', { aceita: string, rotulo: string, dica: string }>} */
const ARQUIVO_DO_TIPO = {
  imagem: { aceita: 'image/png,image/jpeg,image/webp', rotulo: 'Escolher imagem', dica: 'PNG, JPEG ou WebP, até 2 MB. Melhor deitada, em 1920×1080.' },
  video: { aceita: 'video/mp4,video/webm', rotulo: 'Escolher vídeo', dica: 'MP4 (H.264) ou WebM, até 100 MB e 5 minutos. A TV toca sem som.' },
};

/** @param {AvisoDaTv | null} aviso @returns {string} */
const camposDoTexto = (aviso) => `
      <label>Título <input name="titulo" required maxlength="60" value="${escaparHtml(aviso?.titulo ?? '')}" placeholder="Ex.: Campanha de vacinação contra a gripe"></label>
      <label>Mensagem (opcional) <textarea name="mensagem" rows="3" maxlength="200" placeholder="Ex.: De 1º a 30 de abril, das 8h às 17h.">${escaparHtml(aviso?.mensagem ?? '')}</textarea></label>`;

/** @param {'imagem' | 'video'} tipo @param {AvisoDaTv | null} aviso @returns {string} */
function camposDaMidia(tipo, aviso) {
  const nome = (tipo === 'video' ? aviso?.video : aviso?.imagem) ?? '';
  const { aceita, rotulo, dica } = ARQUIVO_DO_TIPO[tipo];
  return `
      <div class="imagem-do-aviso">
        <div class="previa-do-aviso" id="previa-da-midia">${nome ? previaDaMidia(tipo, nome) : `<span class="dica">Nenhum arquivo</span>`}</div>
        <label class="btn secundario pequeno">${rotulo}<input type="file" id="arquivo-do-aviso" accept="${aceita}" class="campo-de-arquivo"></label>
        <span class="dica">${dica}</span>
        ${tipo === 'video' ? `<span class="dica" id="duracao-do-video">${aviso ? `Duração do vídeo: ${duracaoPorExtenso(aviso.duracao)}.` : ''}</span>` : ''}
        <input type="hidden" name="${tipo}" value="${escaparHtml(nome)}">
      </div>
      <label>Descrição, para a lista (opcional) <input name="titulo" maxlength="60" value="${escaparHtml(aviso?.titulo ?? '')}" placeholder="Ex.: Cartaz da campanha"></label>`;
}

/** O vídeo fica o tempo dele, lido do arquivo; texto e imagem, de 5 a 60 s. @param {TipoDoAviso} tipo @param {AvisoDaTv | null} aviso @returns {string} */
const campoDaDuracao = (tipo, aviso) => (tipo === 'video'
  ? `<input type="hidden" name="duracao" value="${aviso?.duracao ?? ''}">`
  : `<label>Tempo na tela (segundos) <input type="number" name="duracao" min="5" max="60" required value="${aviso?.duracao ?? 10}"></label>`);

/** @param {AvisoDaTv | null} aviso @returns {string} */
function camposDoPeriodo(aviso) {
  const comPeriodo = Boolean(aviso?.inicio || aviso?.fim);
  return `
      <label class="linha-check"><input type="checkbox" name="com_periodo" ${comPeriodo ? 'checked' : ''}> Só num período</label>
      <div class="periodo-do-aviso">
        <label>De <input type="date" name="inicio" value="${escaparHtml(aviso?.inicio ?? '')}"></label>
        <label>Até <input type="date" name="fim" value="${escaparHtml(aviso?.fim ?? '')}"></label>
      </div>`;
}

/** @param {AvisoDaTv | null} aviso @param {TvCadastrada[]} tvs @returns {string} */
function camposDasTvs(aviso, tvs) {
  if (!tvs.length) return '<p class="dica">O aviso aparece em todas as TVs.</p>';
  const todas = !aviso?.tvs;
  return `
      <fieldset class="locais-da-tv">
        <legend>Em quais TVs</legend>
        <label class="linha-check"><input type="radio" name="quais_tvs" value="todas" ${todas ? 'checked' : ''}> Em todas</label>
        <label class="linha-check"><input type="radio" name="quais_tvs" value="algumas" ${todas ? '' : 'checked'}> Só nestas:</label>
        <div class="lista-de-locais-da-tv">${tvs.map(({ id, nome }) => `
          <label class="linha-check"><input type="checkbox" name="tv_${id}" ${aviso?.tvs?.includes(id) ? 'checked' : ''}> ${escaparHtml(nome)}</label>`).join('')}
        </div>
      </fieldset>`;
}

/** @param {DadosDoFormulario} dados @returns {number[] | null} */
function tvsEscolhidas(dados) {
  if (dados.quais_tvs !== 'algumas') return null;
  const ids = Object.entries(dados).filter(([nome, marcado]) => nome.startsWith('tv_') && marcado === true).map(([nome]) => Number(nome.slice(3)));
  if (!ids.length) throw new Error('Escolha pelo menos uma TV, ou marque "Em todas".');
  return ids;
}

/** @param {TipoDoAviso} tipo @param {DadosDoFormulario} dados @returns {object} o corpo para a API */
function corpoDoAviso(tipo, dados) {
  const comPeriodo = dados.com_periodo === true;
  if (tipo === 'video' && !dados.video) throw new Error('Escolha o vídeo do aviso.');
  return {
    tipo, titulo: dados.titulo, mensagem: dados.mensagem, imagem: dados.imagem, video: dados.video, duracao: Number(dados.duracao),
    inicio: comPeriodo ? dados.inicio : null, fim: comPeriodo ? dados.fim : null, tvs: tvsEscolhidas(dados), ativo: dados.ativo, ...lerProgramacao(dados),
  };
}

/**
 * @param {{ tipo: TipoDoAviso, aviso: AvisoDaTv | null, tvs: TvCadastrada[], aoSalvar: () => Promise<void> }} opcoes
 * @returns {void}
 */
export function abrirCadastroDoAviso({ tipo, aviso, tvs, aoSalvar }) {
  abrirJanela({
    titulo: `${aviso ? 'Editar' : 'Novo'} aviso ${NOME_DO_TIPO[tipo]}`,
    largo: true,
    corpo: `
      ${tipo === 'texto' ? camposDoTexto(aviso) : camposDaMidia(tipo, aviso)}
      ${campoDaDuracao(tipo, aviso)}
      ${camposDaProgramacao(aviso)}
      ${camposDoPeriodo(aviso)}
      ${camposDasTvs(aviso, tvs)}
      <label class="linha-check"><input type="checkbox" name="ativo" ${!aviso || aviso.ativo ? 'checked' : ''}> Ativo</label>
      ${LEMBRETE_LGPD}`,
    aoConfirmar: async (dados) => {
      await chamarApi(aviso ? `/avisos-da-tv/${aviso.id}` : '/avisos-da-tv', { metodo: aviso ? 'PUT' : 'POST', corpo: corpoDoAviso(tipo, dados) });
      mostrarAviso('Aviso salvo. As TVs já receberam.', 'ok');
      await aoSalvar();
    },
  });
  if (tipo !== 'texto') ligarEnvioDaMidia(tipo);
}
