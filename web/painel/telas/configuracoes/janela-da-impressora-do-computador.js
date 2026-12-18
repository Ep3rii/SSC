// Configurações › Impressoras do totem: a impressora de um computador do totem, escolhida entre as que o programa de
// impressão daquele computador informou. Aprovar um computador abre esta janela, para ele já sair imprimindo.
/** @import { DadosDoFormulario, ImpressoraDoTotem, ProgramaDeImpressao } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';

/** Como o programa do computador imprime (server/impressoras/linguagens-de-impressao.js). @type {Record<string, string>} */
export const NOMES_DAS_LINGUAGENS = {
  automatico: 'Automático (Zebra, TSC, Elgin L42, Xprinter e Argox direto; as outras pelo driver)',
  driver: 'Pelo driver do Windows',
  escpos: 'ESC/POS direto (térmicas de cupom)',
  epl: 'EPL direto (Zebra TLP/LP 2844 e 2824, Argox)',
  zpl: 'ZPL direto (Zebra ZD, GK, GC, ZT)',
  tspl: 'TSPL direto (TSC, Elgin L42 PRO, Xprinter de etiqueta)',
};

/**
 * Só no Windows o programa manda a senha direto na linguagem da impressora; no Linux vai pelo CUPS, e no tablet a
 * linguagem é escolhida no próprio app.
 * @param {ProgramaDeImpressao} programa @param {string | undefined} escolhida @returns {string}
 */
function campoDaLinguagem(programa, escolhida) {
  if (programa.sistema !== 'windows') return '';
  const opcoes = Object.entries(NOMES_DAS_LINGUAGENS)
    .map(([valor, nome]) => `<option value="${valor}" ${valor === (escolhida ?? 'automatico') ? 'selected' : ''}>${escaparHtml(nome)}</option>`).join('');
  return `
      <label>Como imprimir <select name="linguagem">${opcoes}</select></label>
      <p class="dica">No automático, o SSC reconhece a impressora pelo nome. Se a senha sair errada, com papel a mais ou cortada, escolha a
        linguagem da impressora (está no manual dela) e use "Imprimir teste": a senha de teste diz como saiu.</p>`;
}

/** @type {Record<string, string>} */
const SITUACAO_NA_LISTA = { desligada: 'desligada', sem_papel: 'sem papel', pouco_papel: 'papel acabando', com_erro: 'com erro' };

/** @param {ProgramaDeImpressao} programa @param {string | null} escolhida @returns {string} */
function opcoesDeImpressora(programa, escolhida) {
  const atual = escolhida ?? programa.impressoras.find(({ padrao }) => padrao)?.nome ?? programa.impressoras[0]?.nome;
  return programa.impressoras.map(({ nome, situacao }) => {
    const detalhe = SITUACAO_NA_LISTA[situacao] ? ` (${SITUACAO_NA_LISTA[situacao]})` : '';
    return `<option value="${escaparHtml(nome)}" ${nome === atual ? 'selected' : ''}>${escaparHtml(nome)}${detalhe}</option>`;
  }).join('');
}

/** O tablet desenha a senha como imagem; o computador, pelo driver. @param {ProgramaDeImpressao} programa @returns {string} */
const comoSaiASenha = ({ sistema }) => (sistema === 'android'
  ? 'A senha sai como imagem, sem janela, na linguagem da impressora escolhida no app do tablet (ESC/POS, EPL ou ZPL). Confira com o teste do app.'
  : 'A senha sai pelo driver da impressora, no tamanho exato do papel, sem janela. Serve para térmicas, impressoras de etiqueta e comuns; '
    + 'no Windows, as Zebra recebem a senha direto, em papel contínuo.');

/** @param {ProgramaDeImpressao} programa @param {Partial<ImpressoraDoTotem>} impressora @returns {string} */
const camposDaImpressoraDoComputador = (programa, impressora) => `
      <p>${programa.sistema === 'android' ? 'Tablet' : 'Computador'} <strong>${escaparHtml(programa.computador)}</strong></p>
      <label>Impressora <select name="impressora_local" required>${opcoesDeImpressora(programa, impressora.impressora_local ?? null)}</select></label>
      <label>Nome no SSC <input name="nome" required maxlength="40" value="${escaparHtml(impressora.nome ?? programa.computador)}"></label>
      <label>Largura do papel
        <select name="largura">
          <option value="80" ${impressora.largura === 58 ? '' : 'selected'}>80 mm</option>
          <option value="58" ${impressora.largura === 58 ? 'selected' : ''}>58 mm</option>
        </select>
      </label>
      ${campoDaLinguagem(programa, impressora.linguagem)}
      <label class="linha-check"><input type="checkbox" name="padrao" ${impressora.padrao ? 'checked' : ''}> Impressora padrão (a dos totens que não escolhem outra)</label>
      <p class="dica">${comoSaiASenha(programa)}</p>`;

/**
 * @param {ProgramaDeImpressao} programa @param {Partial<ImpressoraDoTotem>} impressora vazia para uma nova
 * @param {() => Promise<void>} aoSalvar @returns {void}
 */
export function abrirImpressoraDoComputador(programa, impressora, aoSalvar) {
  if (!programa.impressoras.length) {
    mostrarAviso(`O computador ${programa.computador} não informou nenhuma impressora instalada.`, 'erro');
    return;
  }
  abrirJanela({
    titulo: impressora.id ? 'Editar impressora' : `Impressora do ${programa.sistema === 'android' ? 'tablet' : 'computador'} do totem`,
    corpo: camposDaImpressoraDoComputador(programa, impressora),
    aoConfirmar: async (/** @type {DadosDoFormulario} */ dados) => {
      const corpo = {
        nome: dados.nome, programa_id: programa.id, impressora_local: dados.impressora_local, largura: Number(dados.largura), padrao: dados.padrao === true,
        linguagem: dados.linguagem ?? 'automatico',
      };
      await chamarApi(impressora.id ? `/admin/impressoras/${impressora.id}` : '/admin/impressoras', { metodo: impressora.id ? 'PUT' : 'POST', corpo });
      mostrarAviso('Impressora salva.', 'ok');
      await aoSalvar();
    },
  });
}
