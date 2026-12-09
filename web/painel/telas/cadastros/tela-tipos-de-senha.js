/** @import { TipoDeSenha } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { carregarTiposDeSenha } from '../../nucleo/cadastros-carregados.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { botaoEditar, caixaAtivo, situacaoDoCadastro } from './situacao-do-cadastro.js';

/** @param {TipoDeSenha} tipo @returns {string} */
function linhaDoTipo(tipo) {
  const marcador = tipo.preferencial ? 'preferencial' : 'normal';
  return `
          <tr>
            <td class="codigo"><span class="senha-com-tipo"><i class="ponto ${marcador}"></i>${escaparHtml(tipo.letra)}</span><div class="dica">${escaparHtml(tipo.letra)}001, ${escaparHtml(tipo.letra)}002…</div></td>
            <td><strong>${escaparHtml(tipo.nome)}</strong>${tipo.descricao ? `<div class="dica">${escaparHtml(tipo.descricao)}</div>` : ''}</td>
            <td>${tipo.preferencial ? 'Preferencial' : 'Comum'}</td>
            <td>${tipo.ordem ?? ''}</td>
            <td>${situacaoDoCadastro(tipo.ativo)}</td>
            <td>${botaoEditar('editarTipoDeSenha', tipo.id)}</td>
          </tr>`;
}

/** @returns {Promise<void>} */
export async function desenharTiposDeSenha() {
  await carregarTiposDeSenha();
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div><h1>Tipos de senha</h1><div class="subtitulo">Cada tipo vira um botão no totem. Preferenciais são chamados antes dos comuns; entre si, por ordem de chegada.</div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarTipoDeSenha">+ Novo tipo</button></div>
    </div>
    <div class="cartao">
      <table class="tabela">
        <thead><tr><th>Letra</th><th>Nome no totem</th><th>Fila</th><th>Ordem</th><th>Situação</th><th></th></tr></thead>
        <tbody>${estadoDoPainel.tiposDeSenha.map(linhaDoTipo).join('')}
        </tbody>
      </table>
      <p class="dica nota-rodape">A letra C é das senhas de consultório. Para tirar um tipo do totem sem perder o histórico, desmarque "Ativo".</p>
    </div>`;
}

/** Tipo novo começa comum, ativo e no fim do totem. @param {TipoDeSenha | null} tipo @returns {TipoDeSenha} */
function tipoParaEditar(tipo) {
  const proximaOrdem = Math.max(0, ...estadoDoPainel.tiposDeSenha.map(({ ordem }) => ordem ?? 0)) + 1;
  return tipo ?? { id: 0, nome: '', letra: '', descricao: '', preferencial: 0, ativo: 1, ordem: proximaOrdem };
}

/** @param {TipoDeSenha | null} existente null para um tipo novo @returns {void} */
function abrirCadastroDeTipo(existente) {
  const tipo = tipoParaEditar(existente);
  abrirJanela({
    titulo: existente ? 'Editar tipo de senha' : 'Novo tipo de senha',
    corpo: `
      <label>Nome no totem <input name="nome" required maxlength="40" value="${escaparHtml(tipo.nome)}" placeholder="Ex.: Exames, Retorno, Vacinação"></label>
      <label>Descrição (texto menor do botão, opcional)
        <input name="descricao" maxlength="120" value="${escaparHtml(tipo.descricao)}" placeholder="Ex.: Coleta e entrega de resultados"></label>
      <div class="linha-campos">
        <label>Letra do código <input name="letra" required maxlength="1" pattern="[A-Za-z]" value="${escaparHtml(tipo.letra)}" class="campo-letra"><span class="dica">Ex.: E → senhas E001, E002…</span></label>
        <label>Ordem no totem <input name="ordem" type="number" min="1" max="99" value="${tipo.ordem}"></label>
      </div>
      <label class="linha-check"><input type="checkbox" name="preferencial" ${tipo.preferencial ? 'checked' : ''}> Preferencial (chamado antes dos comuns)</label>
      ${caixaAtivo(existente)}`,
    aoConfirmar: async (dados) => {
      await chamarApi(existente ? `/tipos-de-senha/${tipo.id}` : '/tipos-de-senha', { metodo: existente ? 'PUT' : 'POST', corpo: dados });
      mostrarAviso('Tipo de senha salvo. O totem já mostra a mudança.', 'ok');
      renderizar();
    },
  });
}

/** @returns {void} */
export function registrarAcoesDeTiposDeSenha() {
  registrarAcoes({
    editarTipoDeSenha: ({ id }) => abrirCadastroDeTipo(estadoDoPainel.tiposDeSenha.find((tipo) => tipo.id === Number(id)) ?? null),
  });
}
