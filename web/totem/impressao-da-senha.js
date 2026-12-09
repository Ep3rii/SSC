import { escaparHtml } from '../shared/escapar-html.js';
import { pessoasAFrente, tipoDoAtendimento } from './textos-do-totem.js';
import { elementoDoTotem } from './tela-do-totem.js';

/**
 * Comprovante para impressora térmica de 80 mm, só em preto (o logo já está carregado no HTML).
 * @param {{ codigo: string, prioridade: number, tipo_nome?: string | null, a_frente: number }} senha
 * @param {string} nomeDaClinica
 * @returns {void}
 */
export function imprimirSenha(senha, nomeDaClinica) {
  const agora = new Date();
  const quando = `${agora.toLocaleDateString('pt-BR')} · ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  elementoDoTotem('#impressao').innerHTML = `
    <div class="i-clinica">${escaparHtml(nomeDaClinica)}</div>
    <div class="i-rotulo">SUA SENHA</div>
    <div class="i-codigo">${escaparHtml(senha.codigo)}</div>
    <div class="i-tipo">${escaparHtml(tipoDoAtendimento(senha))}</div>
    <div class="i-frente">${pessoasAFrente(senha.a_frente)}</div>
    <div class="i-corte"></div>
    <div class="i-rodape">Acompanhe a chamada na TV.</div>
    <div class="i-data">${quando}</div>`;
  window.print();
}
