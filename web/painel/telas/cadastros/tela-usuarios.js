/** @import { Perfil, UsuarioDoPainel } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { ROTULO_DO_PERFIL, estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { REGRA_DA_SENHA } from '../../sessao/senha-propria.js';
import { botaoEditar, situacaoDoCadastro } from './situacao-do-cadastro.js';
import { botaoDeRemocao, carregarRemocao, secaoDeArquivados } from './remocao-de-cadastros.js';

/** @type {UsuarioDoPainel[]} */
let usuariosCarregados = [];

/** O servidor também confere: gerente só cuida de atendentes. @param {UsuarioDoPainel} usuario @returns {boolean} */
const podeEditar = ({ perfil }) => estadoDoPainel.usuario?.perfil === 'admin' || perfil === 'atendente';

/** @param {UsuarioDoPainel} usuario @returns {string} */
function linhaDoUsuario(usuario) {
  return `
          <tr>
            <td data-rotulo="Nome"><strong>${escaparHtml(usuario.nome)}</strong></td>
            <td data-rotulo="Usuário">${escaparHtml(usuario.usuario)}</td>
            <td data-rotulo="Perfil">${ROTULO_DO_PERFIL[usuario.perfil]}</td>
            <td data-rotulo="Situação">${situacaoDoCadastro(usuario.ativo)}</td>
            <td class="celula-acoes">${podeEditar(usuario) ? botaoEditar('editarUsuario', usuario.id, botaoDeRemocao('usuarios', usuario)) : '<div class="acoes"></div>'}</td>
          </tr>`;
}

/** @returns {Promise<void>} */
export async function desenharUsuarios() {
  const [usuarios] = await Promise.all([chamarApi('/usuarios'), carregarRemocao('usuarios')]);
  usuariosCarregados = /** @type {UsuarioDoPainel[]} */ (usuarios);
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div><h1>Usuários</h1><div class="subtitulo"><span><strong>Administrador</strong>: acesso total</span><span><strong>Gerente</strong>: relatórios, cadastros e atendentes</span><span><strong>Atendente</strong>: agenda, emissão e chamada de senhas</span></div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarUsuario">+ Novo usuário</button></div>
    </div>
    <div class="cartao">
      <table class="tabela em-cartoes">
        <thead><tr><th>Nome</th><th>Usuário</th><th>Perfil</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody>${usuariosCarregados.map(linhaDoUsuario).join('')}
        </tbody>
      </table>
      ${secaoDeArquivados('usuarios')}
    </div>`;
}

/**
 * Criar usuário, definir senha, promover a administrador e reativar pedem a senha de quem está no painel (o servidor
 * confere); só mudar o nome, não.
 * @param {UsuarioDoPainel | null} usuario @returns {string}
 */
function campoDaConfirmacao(usuario) {
  const quando = usuario ? '<span class="dica">(para definir senha, promover a administrador ou reativar)</span>' : '';
  return `<label>Confirme a sua senha ${quando}
        <input name="senha_confirmada" type="password" ${usuario ? '' : 'required'} autocomplete="current-password">
      </label>`;
}

/** Login não muda depois de criado; senha em branco mantém a atual. @param {UsuarioDoPainel | null} usuario @returns {string} */
function camposDoUsuario(usuario) {
  /** @type {Perfil[]} */
  const perfis = estadoDoPainel.usuario?.perfil === 'admin' ? ['atendente', 'gerente', 'admin'] : ['atendente'];
  const editando = { senha: 'Nova senha <span class="dica">(deixe em branco para manter)</span>', login: 'readonly', obrigatoria: '' };
  const novo = { senha: 'Senha provisória', login: '', obrigatoria: 'required' };
  const { senha: rotuloDaSenha, login, obrigatoria } = usuario ? editando : novo;
  return `
      <label>Nome <input name="nome" required maxlength="80" value="${escaparHtml(usuario?.nome || '')}"></label>
      <label>Usuário (login) <input name="usuario" required minlength="3" maxlength="40" pattern="[\\p{L}\\p{N}._\\-]+" title="Letras, números, ponto, hífen ou sublinhado, sem espaços" value="${escaparHtml(usuario?.usuario || '')}" ${login} autocomplete="off"></label>
      <label>Perfil
        <select name="perfil">${perfis.map((perfil) => `<option value="${perfil}" ${usuario?.perfil === perfil ? 'selected' : ''}>${ROTULO_DO_PERFIL[perfil]}</option>`).join('')}</select>
      </label>
      <label>${rotuloDaSenha}
        <input name="senha" type="password" minlength="8" maxlength="128" ${obrigatoria} autocomplete="new-password">
      </label>
      <p class="dica">${REGRA_DA_SENHA} No primeiro acesso, a pessoa será obrigada a criar a própria senha.</p>
      ${usuario ? `<label class="linha-check"><input type="checkbox" name="ativo" ${usuario.ativo ? 'checked' : ''}> Ativo</label>` : ''}
      ${campoDaConfirmacao(usuario)}`;
}

/** @param {UsuarioDoPainel | null} usuario null para um usuário novo @returns {void} */
function abrirCadastroDeUsuario(usuario) {
  abrirJanela({
    titulo: usuario ? 'Editar usuário' : 'Novo usuário',
    corpo: camposDoUsuario(usuario),
    aoConfirmar: async (dados) => {
      await chamarApi(usuario ? `/usuarios/${usuario.id}` : '/usuarios', { metodo: usuario ? 'PUT' : 'POST', corpo: dados });
      mostrarAviso('Usuário salvo.', 'ok');
      renderizar();
    },
  });
}

/** @returns {void} */
export function registrarAcoesDeUsuarios() {
  registrarAcoes({ editarUsuario: ({ id }) => abrirCadastroDeUsuario(usuariosCarregados.find((usuario) => usuario.id === Number(id)) ?? null) });
}
