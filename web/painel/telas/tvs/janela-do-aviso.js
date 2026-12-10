// Cadastro de um aviso das TVs: texto (título e mensagem) ou imagem (PNG, JPEG ou WebP, até 2 MB), com duração,
// período opcional, TVs e situação. A imagem sobe assim que é escolhida, e o aviso guarda só o nome dela.
/** @import { AvisoDaTv, DadosDoFormulario, TvCadastrada } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';

const LEMBRETE_LGPD = '<p class="dica">Não coloque nomes nem outros dados de pacientes nos avisos: a TV fica na sala de espera.</p>';

/** @param {AvisoDaTv | null} aviso @returns {string} */
const camposDoTexto = (aviso) => `
      <label>Título <input name="titulo" required maxlength="60" value="${escaparHtml(aviso?.titulo ?? '')}" placeholder="Ex.: Campanha de vacinação contra a gripe"></label>
      <label>Mensagem (opcional) <textarea name="mensagem" rows="3" maxlength="200" placeholder="Ex.: De 1º a 30 de abril, das 8h às 17h.">${escaparHtml(aviso?.mensagem ?? '')}</textarea></label>`;

/** @param {AvisoDaTv | null} aviso @returns {string} */
const camposDaImagem = (aviso) => `
      <div class="imagem-do-aviso">
        <div class="previa-do-aviso" id="previa-da-imagem">${aviso?.imagem ? `<img src="/midia-da-tv/${escaparHtml(aviso.imagem)}" alt="">` : '<span class="dica">Nenhuma imagem</span>'}</div>
        <label class="btn secundario pequeno">Escolher imagem<input type="file" id="arquivo-do-aviso" accept="image/png,image/jpeg,image/webp" hidden></label>
        <span class="dica">PNG, JPEG ou WebP, até 2 MB. Melhor deitada, em 1920×1080.</span>
        <input type="hidden" name="imagem" value="${escaparHtml(aviso?.imagem ?? '')}">
      </div>
      <label>Descrição, para a lista (opcional) <input name="titulo" maxlength="60" value="${escaparHtml(aviso?.titulo ?? '')}" placeholder="Ex.: Cartaz da campanha"></label>`;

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

/** A imagem sobe ao ser escolhida; a janela guarda o nome devolvido pelo servidor. @returns {void} */
function ligarEnvioDaImagem() {
  const arquivo = /** @type {HTMLInputElement | null} */ (document.getElementById('arquivo-do-aviso'));
  arquivo?.addEventListener('change', () => executarComTratamento(async () => {
    const escolhido = arquivo.files?.[0];
    if (!escolhido) return;
    /** @type {{ imagem: string }} */
    const { imagem } = await chamarApi('/avisos-da-tv/imagem', { metodo: 'POST', arquivo: escolhido });
    /** @type {HTMLInputElement} */ (document.querySelector('#modal-corpo [name=imagem]')).value = imagem;
    /** @type {HTMLElement} */ (document.getElementById('previa-da-imagem')).innerHTML = `<img src="/midia-da-tv/${escaparHtml(imagem)}" alt="">`;
  }));
}

/**
 * @param {{ tipo: 'texto' | 'imagem', aviso: AvisoDaTv | null, tvs: TvCadastrada[], aoSalvar: () => Promise<void> }} opcoes
 * @returns {void}
 */
export function abrirCadastroDoAviso({ tipo, aviso, tvs, aoSalvar }) {
  abrirJanela({
    titulo: `${aviso ? 'Editar' : 'Novo'} aviso ${tipo === 'imagem' ? 'de imagem' : 'de texto'}`,
    largo: true,
    corpo: `
      ${tipo === 'imagem' ? camposDaImagem(aviso) : camposDoTexto(aviso)}
      <label>Tempo na tela (segundos) <input type="number" name="duracao" min="5" max="60" required value="${aviso?.duracao ?? 10}"></label>
      ${camposDoPeriodo(aviso)}
      ${camposDasTvs(aviso, tvs)}
      <label class="linha-check"><input type="checkbox" name="ativo" ${!aviso || aviso.ativo ? 'checked' : ''}> Ativo</label>
      ${LEMBRETE_LGPD}`,
    aoConfirmar: async (dados) => {
      const comPeriodo = dados.com_periodo === true;
      const corpo = {
        tipo, titulo: dados.titulo, mensagem: dados.mensagem, imagem: dados.imagem, duracao: Number(dados.duracao),
        inicio: comPeriodo ? dados.inicio : null, fim: comPeriodo ? dados.fim : null, tvs: tvsEscolhidas(dados), ativo: dados.ativo,
      };
      await chamarApi(aviso ? `/avisos-da-tv/${aviso.id}` : '/avisos-da-tv', { metodo: aviso ? 'PUT' : 'POST', corpo });
      mostrarAviso('Aviso salvo. As TVs já receberam.', 'ok');
      await aoSalvar();
    },
  });
  ligarEnvioDaImagem();
}
