/** @import { Senha } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { areaDeConteudo, elemento } from '../../nucleo/elementos-da-pagina.js';
import { opcoesDeConsultorio } from '../../nucleo/opcoes-de-consultorio.js';
import { rotuloDoTipo, tipoDaSenha } from '../../nucleo/tipo-da-senha.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';

/** @param {Senha} senha @returns {void} */
function mostrarSenhaEmitida(senha) {
  const resultado = document.getElementById('resultado-emissao');
  if (!resultado) return mostrarAviso(`Senha ${senha.codigo} gerada.`, 'ok');
  const onde = senha.consultorio_nome || (senha.fila === 'consultorio' ? 'Qualquer consultório' : 'Recepção');
  resultado.innerHTML = `
    <div class="codigo-grande">${escaparHtml(senha.codigo)}</div>
    ${senha.paciente ? `<p class="resultado-paciente">${escaparHtml(senha.paciente)}</p>` : ''}
    <p class="tipo"><i class="ponto ${tipoDaSenha(senha)}"></i>Atendimento ${rotuloDoTipo(senha)}</p>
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

/** @returns {void} */
export function desenharEmitir() {
  areaDeConteudo().innerHTML = `
    <div class="cabecalho"><h1>Emitir senha</h1></div>
    <div class="grade duas">
      <div class="cartao">
        <h2>Senha para consultório</h2>
        <form id="form-emitir" class="modal-corpo">
          <label>Nome do paciente <input name="paciente" required maxlength="120"></label>
          <label>Consultório <select name="consultorio_id">${opcoesDeConsultorio(null, { qualquer: true })}</select></label>
          <label class="linha-check"><input type="checkbox" name="prioridade"> Atendimento preferencial</label>
          <button class="btn grande" type="submit">Gerar senha</button>
        </form>
        <p class="dica nota-rodape">Pacientes agendados: use o botão <strong>Check-in</strong> na Agenda ou em "Agendados hoje", no Atendimento do guichê.</p>
      </div>
      <div class="coluna-dir">
        <section class="cartao">
          <h2>Resultado</h2>
          <div id="resultado-emissao" class="resultado-senha" aria-live="polite"><p class="vazio-msg">A senha gerada aparece aqui.</p></div>
        </section>
        <section class="cartao">
          <h2>Contingência: senha da recepção</h2>
          <p class="dica">Use apenas se o totem estiver indisponível.</p>
          <div class="botoes-contingencia">
            <button class="btn secundario" data-acao="senhaRecepcao" data-prioridade="0"><i class="ponto normal"></i>Normal (N)</button>
            <button class="btn secundario" data-acao="senhaRecepcao" data-prioridade="1"><i class="ponto preferencial"></i>Preferencial (P)</button>
          </div>
        </section>
      </div>
    </div>`;
  elemento('#form-emitir').addEventListener('submit', (evento) => emitirParaConsultorio(/** @type {SubmitEvent} */ (evento)));
}

/** Contingência: senha da recepção pelo painel, quando o totem está fora. @returns {void} */
export function registrarAcoesDeEmissao() {
  registrarAcoes({
    senhaRecepcao: ({ prioridade }) => executarComTratamento(async () => {
      mostrarSenhaEmitida(await chamarApi('/senhas', { metodo: 'POST', corpo: { fila: 'recepcao', prioridade: prioridade === '1' } }));
    }),
  });
}
