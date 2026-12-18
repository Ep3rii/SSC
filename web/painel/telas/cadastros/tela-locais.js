/** @import { LocalDeAtendimento } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { carregarLocais, carregarProfissionais } from '../../nucleo/cadastros-carregados.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel, profissionaisDoConsultorio } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { botaoEditar, caixaAtivo, situacaoDoCadastro } from './situacao-do-cadastro.js';
import { botaoDeRemocao, carregarRemocao, secaoDeArquivados } from './remocao-de-cadastros.js';

/** @param {LocalDeAtendimento} local @returns {string} */
function linhaDoLocal(local) {
  const profissional = profissionaisDoConsultorio(local.id) || local.profissional || '';
  return `
          <tr>
            <td data-rotulo="Nome"><strong>${escaparHtml(local.nome)}</strong></td>
            <td data-rotulo="Tipo">${local.tipo === 'guiche' ? 'Guichê' : 'Consultório'}</td>
            <td data-rotulo="Profissional">${escaparHtml(profissional) || '<span class="dica">—</span>'}</td>
            <td data-rotulo="Situação">${situacaoDoCadastro(local.ativo)}</td>
            <td class="celula-acoes">${botaoEditar('editarLocal', local.id, botaoDeRemocao('locais', local))}</td>
          </tr>`;
}

/** @returns {Promise<void>} */
export async function desenharLocais() {
  await Promise.all([carregarLocais(), carregarProfissionais(), carregarRemocao('locais')]);
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div><h1>Guichês e consultórios</h1><div class="subtitulo">Guichês chamam as senhas do totem; consultórios chamam as senhas emitidas pelo painel</div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarLocal">+ Novo local</button></div>
    </div>
    <div class="cartao">
      <table class="tabela em-cartoes">
        <thead><tr><th>Nome</th><th>Tipo</th><th>Profissional</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody>${estadoDoPainel.locais.map(linhaDoLocal).join('')}
        </tbody>
      </table>
      ${secaoDeArquivados('locais')}
    </div>`;
}

/** @param {LocalDeAtendimento | null} local null para um local novo @returns {void} */
function abrirCadastroDeLocal(local) {
  const selecionado = (/** @type {string} */ tipo) => (local?.tipo === tipo ? 'selected' : '');
  abrirJanela({
    titulo: local ? 'Editar local' : 'Novo local',
    corpo: `
      <label>Nome (como aparece na TV) <input name="nome" required maxlength="60" value="${escaparHtml(local?.nome || '')}" placeholder="Ex.: Guichê 3, Consultório 4"></label>
      <label>Tipo
        <select name="tipo">
          <option value="guiche" ${selecionado('guiche')}>Guichê (recepção)</option>
          <option value="consultorio" ${selecionado('consultorio')}>Consultório</option>
        </select>
      </label>
      <label>Profissional exibido na TV (opcional, só consultórios) <span class="dica">Para a agenda, cadastre em "Profissionais".</span><input name="profissional" maxlength="80" value="${escaparHtml(local?.profissional || '')}" placeholder="Ex.: Dra. Ana Souza"></label>
      ${caixaAtivo(local)}`,
    aoConfirmar: async (dados) => {
      await chamarApi(local ? `/locais/${local.id}` : '/locais', { metodo: local ? 'PUT' : 'POST', corpo: dados });
      mostrarAviso('Local salvo.', 'ok');
      renderizar();
    },
  });
}

/** @returns {void} */
export function registrarAcoesDeLocais() {
  registrarAcoes({ editarLocal: ({ id }) => abrirCadastroDeLocal(estadoDoPainel.locais.find((local) => local.id === Number(id)) ?? null) });
}
