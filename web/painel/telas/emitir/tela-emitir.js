/** @import { Senha, TipoDeSenha } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { carregarTiposDeSenha } from '../../nucleo/cadastros-carregados.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { opcoesDeConsultorio } from '../../nucleo/opcoes-de-consultorio.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { estadoVazio } from '../../nucleo/estado-vazio.js';
import { descricaoDoAtendimento, estiloDaCorDoTipo, tipoDaSenha } from '../../nucleo/tipo-da-senha.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';

/** @param {Senha} senha @returns {void} */
function mostrarSenhaEmitida(senha) {
  const resultado = document.getElementById('resultado-emissao');
  if (!resultado) return mostrarAviso(`Senha ${senha.codigo} gerada.`, 'ok');
  const onde = senha.consultorio_nome || (senha.fila === 'consultorio' ? 'Qualquer consultório' : 'Recepção');
  resultado.innerHTML = `
    <div class="codigo-grande">${escaparHtml(senha.codigo)}</div>
    ${senha.paciente ? `<p class="resultado-paciente">${escaparHtml(senha.paciente)}</p>` : ''}
    <p class="tipo"><i class="ponto ${tipoDaSenha(senha)}"${estiloDaCorDoTipo(senha.tipo_cor)}></i>${descricaoDoAtendimento(senha)}</p>
    <p class="dica">${escaparHtml(onde)}</p>`;
  return undefined;
}

/** @param {SubmitEvent} evento @returns {void} */
function emitirParaConsultorio(evento) {
  evento.preventDefault();
  executarComTratamento(async () => {
    const formulario = /** @type {HTMLFormElement} */ (evento.target);
    /** @param {string} nome */
    const campo = (nome) => /** @type {HTMLInputElement} */ (formulario.elements.namedItem(nome));
    /** @type {Senha} */
    const senha = await chamarApi('/senhas', {
      metodo: 'POST',
      corpo: { fila: 'consultorio', paciente: campo('paciente').value, consultorio_id: campo('consultorio_id').value, prioridade: campo('prioridade').checked },
    });
    mostrarSenhaEmitida(senha);
    formulario.reset();
    campo('paciente').focus();
  });
}

/** Um botão por tipo ativo, como no totem. @param {TipoDeSenha} tipo @returns {string} */
const botaoDeContingencia = ({ id, nome, letra, preferencial, cor }) => `
            <button class="btn secundario" data-acao="senhaRecepcao" data-tipo-id="${id}">
              <i class="ponto ${preferencial ? 'preferencial' : 'normal'}"${estiloDaCorDoTipo(cor)}></i>${escaparHtml(nome)} (${escaparHtml(letra)})</button>`;

/** Sem consultório ativo não há para onde mandar a senha: o formulário dá lugar ao próximo passo. @returns {string} */
function cartaoDoConsultorio() {
  const temConsultorio = estadoDoPainel.locais.some(({ tipo, ativo }) => tipo === 'consultorio' && ativo);
  const conteudo = temConsultorio ? `
        <form id="form-emitir" class="modal-corpo">
          <label>Nome do paciente <input name="paciente" required maxlength="120"></label>
          <label>Consultório <select name="consultorio_id">${opcoesDeConsultorio(null, { qualquer: true })}</select></label>
          <label class="linha-check"><input type="checkbox" name="prioridade"> Atendimento preferencial</label>
          <button class="btn grande" type="submit">Gerar senha</button>
        </form>
        <p class="dica nota-rodape">Pacientes agendados: use o botão <strong>Check-in</strong> na Agenda ou em "Agendados hoje", no Atendimento do guichê.</p>`
    : estadoVazio({
      titulo: 'Nenhum consultório cadastrado',
      texto: 'As senhas de consultório chamam o paciente para um consultório. Cadastre os consultórios para emiti-las.',
      passo: { rotulo: 'Cadastrar consultórios', perfil: 'gerente', tela: 'locais' },
    });
  return `<div class="cartao">
        <h2>Senha para consultório</h2>${conteudo}
      </div>`;
}

/** @returns {Promise<void>} */
export async function desenharEmitir() {
  await carregarTiposDeSenha();
  const ativos = estadoDoPainel.tiposDeSenha.filter(({ ativo }) => ativo);
  areaDeConteudo().innerHTML = `
    <div class="cabecalho"><h1>Emitir senha</h1></div>
    <div class="grade duas no-topo">
      ${cartaoDoConsultorio()}
      <div class="coluna-dir">
        <section class="cartao">
          <h2>Resultado</h2>
          <div id="resultado-emissao" class="resultado-senha" aria-live="polite"><p class="vazio-msg">A senha gerada aparece aqui.</p></div>
        </section>
        <section class="cartao">
          <h2>Contingência: senha da recepção</h2>
          <p class="dica">Use apenas se o totem estiver indisponível.</p>
          <div class="botoes-contingencia">
            ${ativos.map(botaoDeContingencia).join('')}
          </div>
        </section>
      </div>
    </div>`;
  document.getElementById('form-emitir')?.addEventListener('submit', (evento) => emitirParaConsultorio(/** @type {SubmitEvent} */ (evento)));
}

/** Contingência: senha da recepção pelo painel, quando o totem está fora. @returns {void} */
export function registrarAcoesDeEmissao() {
  registrarAcoes({
    senhaRecepcao: ({ tipoId }) => executarComTratamento(async () => {
      mostrarSenhaEmitida(await chamarApi('/senhas', { metodo: 'POST', corpo: { fila: 'recepcao', tipo_id: Number(tipoId) } }));
    }),
  });
}
