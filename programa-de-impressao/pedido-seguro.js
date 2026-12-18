// O fetch do Node não aceita uma autoridade certificadora própria por pedido: o programa fala HTTPS pelo node:https,
// confiando só no certificado da clínica que fixou no primeiro contato.
const https = require('node:https');

/**
 * @typedef {{ method?: string, headers?: Record<string, string>, body?: string, signal?: AbortSignal }} OpcoesDoPedido
 * @typedef {{ ok: boolean, status: number, json: () => Promise<any> }} RespostaDoPedido
 * @typedef {(url: string, opcoes?: OpcoesDoPedido) => Promise<RespostaDoPedido>} Pedir
 */

/**
 * @param {string} autoridadePem o certificado da autoridade da clínica: o único em que o pedido confia
 * @returns {Pedir}
 */
function criarPedidoSeguro(autoridadePem) {
  return (url, { method = 'GET', headers = {}, body, signal } = {}) => new Promise((resolver, rejeitar) => {
    // o nome conferido é o IP ou o nome da máquina usados no endereço, como no navegador
    const pedido = https.request(url, { method, headers, ca: autoridadePem, signal }, (resposta) => {
      /** @type {Buffer[]} */
      const pedacos = [];
      resposta.on('data', (pedaco) => pedacos.push(pedaco));
      resposta.on('error', rejeitar);
      resposta.on('end', () => {
        const status = resposta.statusCode ?? 0;
        const texto = Buffer.concat(pedacos).toString('utf8');
        resolver({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(texto) });
      });
    });
    pedido.on('error', rejeitar);
    pedido.end(body);
  });
}

module.exports = { criarPedidoSeguro };
