// O pareamento com o servidor: no primeiro contato o programa baixa o certificado da autoridade da clínica e o fixa.
// Dali em diante fala só por HTTPS e só com quem apresenta um certificado assinado por ela. Um aparelho da rede que
// diga ser o SSC não recebe o segredo deste computador, e ninguém o lê no caminho.
/** @import { Pedir } from './pedido-seguro' */
const { X509Certificate } = require('node:crypto');
const { ehOServidorDoSsc } = require('./conexao-com-o-servidor');
const { criarPedidoSeguro } = require('./pedido-seguro');

const PRAZO_DA_PERGUNTA_MS = 3000;

/**
 * @typedef {{ base: string, pedir: Pedir, autoridade: string | null, nova: boolean }} CanalDoServidor
 *   base: onde chamar a API; autoridade: o certificado fixado (null: servidor sem HTTPS automático, segue em HTTP);
 *   nova: fixada agora, falta guardar
 * @typedef {{ pedirSemCriptografia?: typeof fetch, criarPedido?: (autoridade: string) => Pedir }} DependenciasDoCanal
 */

/**
 * @param {string} endereco ex.: http://192.168.0.10:3000, onde a busca achou o servidor
 * @param {string | null} autoridadeFixada o certificado do pareamento, se já houver
 * @param {DependenciasDoCanal} [dependencias]
 * @returns {Promise<CanalDoServidor>}
 */
async function prepararCanal(endereco, autoridadeFixada, { pedirSemCriptografia = fetch, criarPedido = criarPedidoSeguro } = {}) {
  const https = await lerHttpsDoServidor(endereco, pedirSemCriptografia);
  const porta = https.automatico === true && Number(https.porta) > 0 ? Number(https.porta) : null;
  if (autoridadeFixada) {
    // depois do pareamento, nunca volta ao HTTP: seria o jeito de um impostor ler o segredo
    if (!porta) throw new Error(`O servidor em ${endereco} não oferece a conexão segura com que este computador foi pareado.`);
    return { base: enderecoSeguro(endereco, porta), pedir: criarPedido(autoridadeFixada), autoridade: autoridadeFixada, nova: false };
  }
  // HTTPS automático desligado na clínica: continua como antes da 2.42
  if (!porta) return { base: endereco, pedir: pedirSemCriptografia, autoridade: null, nova: false };
  const autoridade = await baixarAutoridade(endereco, String(https.impressao_digital ?? ''), pedirSemCriptografia);
  return { base: enderecoSeguro(endereco, porta), pedir: criarPedido(autoridade), autoridade, nova: true };
}

/**
 * Na busca, um servidor só conta se responder pela conexão segura com o certificado fixado: um impostor no endereço
 * salvo não impede de achar o servidor de verdade em outro IP.
 * @param {string} endereco @param {string | null} autoridadeFixada @param {DependenciasDoCanal} [dependencias]
 * @returns {Promise<boolean>} nunca rejeita: o que não responde ou não confere vale false
 */
async function servidorConfere(endereco, autoridadeFixada, dependencias = {}) {
  if (!(await ehOServidorDoSsc(endereco, dependencias.pedirSemCriptografia).catch(() => false))) return false;
  if (!autoridadeFixada) return true;
  // certificado de outra autoridade: o TLS recusa, e o endereço não conta
  const canal = await prepararCanal(endereco, autoridadeFixada, dependencias).catch(() => null);
  return canal !== null && ehOServidorDoSsc(canal.base, canal.pedir, PRAZO_DA_PERGUNTA_MS).catch(() => false);
}

/** @param {string} endereco @param {typeof fetch} pedir @returns {Promise<Record<string, unknown>>} vazio se não responder */
async function lerHttpsDoServidor(endereco, pedir) {
  const resposta = await pedir(`${endereco}/api/https`, { signal: AbortSignal.timeout(PRAZO_DA_PERGUNTA_MS) });
  if (!resposta.ok) return {};
  return resposta.json().catch(() => ({}));
}

/**
 * O certificado vem por HTTP; a impressão digital que /api/https informa precisa bater com ele.
 * @param {string} endereco @param {string} impressaoDigital @param {typeof fetch} pedir @returns {Promise<string>}
 */
async function baixarAutoridade(endereco, impressaoDigital, pedir) {
  const resposta = await pedir(`${endereco}/certificado/ssc-certificado-clinica.pem`, { signal: AbortSignal.timeout(PRAZO_DA_PERGUNTA_MS) });
  if (!resposta.ok) throw new Error(`O servidor em ${endereco} não entregou o certificado da clínica (status ${resposta.status}).`);
  const pem = await resposta.text();
  const recebida = new X509Certificate(pem).fingerprint256;
  if (recebida !== impressaoDigital) {
    throw new Error(`O certificado da clínica em ${endereco} não confere: esperada a impressão digital ${impressaoDigital}, recebida ${recebida}.`);
  }
  return pem;
}

/** @param {string} endereco @param {number} porta @returns {string} o mesmo host, na porta HTTPS */
function enderecoSeguro(endereco, porta) {
  const url = new URL(endereco);
  url.protocol = 'https:';
  url.port = String(porta);
  return url.origin;
}

module.exports = { prepararCanal, servidorConfere };
