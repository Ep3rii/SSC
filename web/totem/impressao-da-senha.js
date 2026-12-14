import { escaparHtml } from '../shared/escapar-html.js';
import { pessoasAFrente, tipoDoAtendimento } from './textos-do-totem.js';
import { svgSeguro } from './qr-da-senha.js';
import { elementoDoTotem } from './tela-do-totem.js';

/** @import { AcompanhamentoDaSenha } from './qr-da-senha.js' */

/** @param {AcompanhamentoDaSenha | null | undefined} acompanhar @returns {string} */
function qrImpresso(acompanhar) {
  const svg = acompanhar ? svgSeguro(acompanhar.qr_svg) : '';
  if (!svg) return '';
  return `
    <div class="i-qr">${svg}</div>
    <div class="i-qr-texto">Acompanhe a fila pelo celular</div>
    ${acompanhar?.wifi ? `<div class="i-qr-texto">Wi-Fi: ${escaparHtml(acompanhar.wifi)}</div>` : ''}`;
}

/**
 * Comprovante para impressora térmica de 80 mm, só em preto (o logo já está carregado no HTML).
 * @param {{ codigo: string, prioridade: number, tipo_nome?: string | null, a_frente: number, acompanhar?: AcompanhamentoDaSenha | null }} senha
 * @param {string} nomeDaClinica
 * @returns {void}
 */
export function imprimirSenha(senha, nomeDaClinica) {
  const agora = new Date();
  const quando = `${agora.toLocaleDateString('pt-BR')} · ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  elementoDoTotem('#impressao').innerHTML = `
    <div class="i-clinica">${escaparHtml(nomeDaClinica)}</div>
    <div class="i-rotulo">SUA SENHA</div>
    <div class="i-codigo${senha.codigo.length > 4 ? ' longo' : ''}">${escaparHtml(senha.codigo)}</div>
    <div class="i-tipo">${escaparHtml(tipoDoAtendimento(senha))}</div>
    <div class="i-frente">${pessoasAFrente(senha.a_frente)}</div>
    ${qrImpresso(senha.acompanhar)}
    <div class="i-corte"></div>
    <div class="i-rodape">Acompanhe a chamada na TV.</div>
    <div class="i-data">${quando}</div>`;
  window.print();
}
