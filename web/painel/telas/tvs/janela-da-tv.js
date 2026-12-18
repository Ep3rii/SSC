// Cadastro de uma TV: nome, locais (todos ou alguns), estilo da tela, som, avisos e situação. O endereço vem do nome e
// não muda ao renomear, para não desconfigurar uma TV já instalada.
/** @import { DadosDoFormulario, LocalDeAtendimento, TvCadastrada } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { caixaAtivo } from '../cadastros/situacao-do-cadastro.js';

/** [valor, rótulo] */
export const SONS_DA_TV = [['padrao', 'Igual às Configurações (campainha e voz)'], ['campainha', 'Só a campainha, sem voz'], ['mudo', 'Sem som']];

/** [valor, rótulo, para que serve] */
export const ESTILOS_DA_TV = [
  ['padrao', 'Padrão', 'a chamada atual grande e as últimas ao lado'],
  ['guiches', 'Painel de guichês', 'um quadro com cada guichê e consultório e a última senha de cada um; para vários atendimentos ao mesmo tempo'],
  ['serena', 'Recepção serena', 'os avisos e vídeos na tela toda, com as chamadas numa faixa na cor da clínica; para pouco movimento'],
];

/** @param {TvCadastrada | null} tv @returns {string} */
const campoDoEstilo = (tv, escolhido = tv?.estilo ?? 'padrao') => `
      <label>Estilo da tela
        <select name="estilo">${ESTILOS_DA_TV.map(([valor, rotulo]) => `<option value="${valor}" ${valor === escolhido ? 'selected' : ''}>${rotulo}</option>`).join('')}</select>
      </label>
      <ul class="dica estilos-da-tv">${ESTILOS_DA_TV.map(([, rotulo, uso]) => `<li><strong>${rotulo}:</strong> ${uso}.</li>`).join('')}</ul>`;

/** @param {LocalDeAtendimento} local @param {number[] | null} escolhidos @returns {string} */
const caixaDoLocal = ({ id, nome, tipo }, escolhidos) => `
          <label class="linha-check"><input type="checkbox" name="local_${id}" ${escolhidos?.includes(id) ? 'checked' : ''}>
            ${escaparHtml(nome)} <span class="dica">${tipo === 'guiche' ? 'guichê' : 'consultório'}</span></label>`;

/** @param {TvCadastrada | null} tv @returns {string} */
function camposDosLocais(tv) {
  const todos = !tv || tv.locais === null;
  return `
      <fieldset class="locais-da-tv">
        <legend>Chamadas que esta TV mostra</legend>
        <label class="linha-check"><input type="radio" name="quais_locais" value="todos" ${todos ? 'checked' : ''}> De todos os guichês e consultórios</label>
        <label class="linha-check"><input type="radio" name="quais_locais" value="alguns" ${todos ? '' : 'checked'}> Só destes:</label>
        <div class="lista-de-locais-da-tv">${estadoDoPainel.locais.map((local) => caixaDoLocal(local, tv?.locais ?? null)).join('')}</div>
      </fieldset>`;
}

/** @param {DadosDoFormulario} dados @returns {number[] | null} */
function locaisEscolhidos(dados) {
  if (dados.quais_locais !== 'alguns') return null;
  const ids = Object.entries(dados).filter(([nome, marcado]) => nome.startsWith('local_') && marcado === true).map(([nome]) => Number(nome.slice(6)));
  if (!ids.length) throw new Error('Escolha pelo menos um guichê ou consultório, ou marque "De todos".');
  return ids;
}

/** @param {DadosDoFormulario} dados @returns {Record<string, unknown>} o que vai ao servidor */
const corpoDaTv = (dados) => ({
  nome: dados.nome, locais: locaisEscolhidos(dados), estilo: dados.estilo, som: dados.som, mostrar_avisos: dados.mostrar_avisos, ativa: dados.ativo,
});

/** @param {TvCadastrada | null} tv null para uma TV nova @returns {void} */
export function abrirCadastroDaTv(tv) {
  const som = tv?.som ?? 'padrao';
  abrirJanela({
    titulo: tv ? 'Editar TV' : 'Nova TV',
    largo: true,
    corpo: `
      <label>Nome <input name="nome" required maxlength="40" value="${escaparHtml(tv?.nome || '')}" placeholder="Ex.: TV da recepção, TV do 2º andar"></label>
      ${tv ? `<p class="dica">Endereço desta TV: <code>/tv/?tela=${escaparHtml(tv.endereco)}</code> (não muda ao renomear).</p>` : ''}
      ${camposDosLocais(tv)}
      ${campoDoEstilo(tv)}
      <label>Som
        <select name="som">${SONS_DA_TV.map(([valor, rotulo]) => `<option value="${valor}" ${valor === som ? 'selected' : ''}>${rotulo}</option>`).join('')}</select>
      </label>
      <label class="linha-check"><input type="checkbox" name="mostrar_avisos" ${!tv || tv.mostrar_avisos ? 'checked' : ''}> Mostrar os avisos nos intervalos entre as chamadas</label>
      ${caixaAtivo(tv ? { ativo: tv.ativa } : null)}`,
    aoConfirmar: async (dados) => {
      const corpo = corpoDaTv(dados);
      await chamarApi(tv ? `/tvs/${tv.id}` : '/tvs', { metodo: tv ? 'PUT' : 'POST', corpo });
      mostrarAviso('TV salva. Se ela estiver aberta, já mudou.', 'ok');
      renderizar();
    },
  });
}
