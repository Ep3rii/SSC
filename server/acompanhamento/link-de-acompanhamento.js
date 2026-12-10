/** @import { Configuracoes, Senha } from '../tipos' */
const { svgDoQrCode } = require('./qr-code');

/**
 * O endereço que o celular do paciente abre: o configurado, ou o IP atual do servidor com a porta HTTP
 * (o celular não confia no certificado HTTPS da clínica).
 * @param {Pick<Configuracoes, 'endereco_celular'>} salvas @param {{ ip: string | null, porta: number }} servidor
 * @returns {string} sem a barra final
 */
function enderecoParaOCelular({ endereco_celular: configurado }, { ip, porta }) {
  if (configurado) return configurado.replace(/\/+$/, '');
  return `http://${ip || 'localhost'}:${porta}`;
}

/**
 * O que vai na senha do totem quando o QR está ligado; desligado, nada.
 * @param {Senha} senha @param {Configuracoes} salvas @param {{ ip: string | null, porta: number }} servidor
 * @returns {{ endereco: string, qr_svg: string, wifi: string } | null}
 */
function linkDeAcompanhamento(senha, salvas, servidor) {
  if (salvas.totem_qr !== '1' || !senha.token_publico) return null;
  const endereco = `${enderecoParaOCelular(salvas, servidor)}/fila/?s=${senha.token_publico}`;
  return { endereco, qr_svg: svgDoQrCode(endereco), wifi: salvas.wifi_paciente };
}

module.exports = { enderecoParaOCelular, linkDeAcompanhamento };
