// Configurações › Impressoras do totem: cadastrar ou editar uma térmica de rede (o que a busca achou já vem preenchido).
/** @import { DadosDoFormulario, ImpressoraDoTotem } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';

/** @typedef {Partial<Pick<ImpressoraDoTotem, 'id' | 'nome' | 'endereco' | 'porta' | 'largura' | 'padrao'>>} ImpressoraNaJanela */

/** @param {ImpressoraNaJanela} impressora @returns {string} */
const camposDaImpressora = (impressora) => `
      <label>Nome <input name="nome" required maxlength="40" value="${escaparHtml(impressora.nome ?? '')}" placeholder="Ex.: Totem da entrada"></label>
      <div class="linha-campos">
        <label>Endereço (IP) <input name="endereco" required maxlength="63" value="${escaparHtml(impressora.endereco ?? '')}" placeholder="Ex.: 192.168.0.50"></label>
        <label>Porta <input name="porta" type="number" min="1" max="65535" value="${impressora.porta ?? 9100}"></label>
      </div>
      <label>Largura do papel
        <select name="largura">
          <option value="80" ${impressora.largura === 58 ? '' : 'selected'}>80 mm</option>
          <option value="58" ${impressora.largura === 58 ? 'selected' : ''}>58 mm</option>
        </select>
      </label>
      <label class="linha-check"><input type="checkbox" name="padrao" ${impressora.padrao ? 'checked' : ''}> Impressora padrão (a dos totens que não escolhem outra)</label>
      <p class="dica">Dica: reserve o IP da impressora no roteador, para ele não mudar.</p>`;

/** @param {ImpressoraNaJanela} impressora @param {() => Promise<void>} aoSalvar @returns {void} */
export function abrirCadastroDaImpressora(impressora, aoSalvar) {
  abrirJanela({
    titulo: impressora.id ? 'Editar impressora' : 'Nova impressora de rede',
    corpo: camposDaImpressora(impressora),
    aoConfirmar: async (/** @type {DadosDoFormulario} */ dados) => {
      const corpo = { nome: dados.nome, endereco: dados.endereco, porta: Number(dados.porta), largura: Number(dados.largura), padrao: dados.padrao === true };
      await chamarApi(impressora.id ? `/admin/impressoras/${impressora.id}` : '/admin/impressoras', { metodo: impressora.id ? 'PUT' : 'POST', corpo });
      mostrarAviso('Impressora salva.', 'ok');
      await aoSalvar();
    },
  });
}
