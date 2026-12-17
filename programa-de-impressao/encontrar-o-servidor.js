// O programa acha o servidor do SSC sozinho: o endereço da última vez, este computador e a rede local de cada
// IP privado, perguntando por /api/programa-de-impressao/ola.

/** Perguntas ao mesmo tempo na busca pela rede: a /24 inteira em poucos segundos, sem afogar a rede da clínica. */
const PERGUNTAS_POR_VEZ = 64;
const IP_PRIVADO = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/**
 * @param {{ salvo: string | null, ips: string[], portas: number[] }} origem
 * @returns {string[]} endereços (http://ip:porta), na ordem de busca, sem repetir
 */
function enderecosParaProcurar({ salvo, ips, portas }) {
  const prefixos = [...new Set(ips.filter((ip) => IP_PRIVADO.test(ip)).map((ip) => ip.split('.').slice(0, 3).join('.')))];
  const vizinhos = prefixos.flatMap((prefixo) => Array.from({ length: 254 }, (_, indice) => `${prefixo}.${indice + 1}`));
  const enderecos = ['127.0.0.1', ...vizinhos].flatMap((ip) => portas.map((porta) => `http://${ip}:${porta}`));
  return [...new Set([...(salvo ? [salvo] : []), ...enderecos])];
}

/**
 * @param {string[]} enderecos na ordem de preferência
 * @param {(endereco: string) => Promise<boolean>} ehOSsc responde se aquele endereço é um servidor do SSC
 * @returns {Promise<string | null>} o primeiro que responde, na ordem da lista
 */
async function encontrarOServidor(enderecos, ehOSsc) {
  for (let inicio = 0; inicio < enderecos.length; inicio += PERGUNTAS_POR_VEZ) {
    const lote = enderecos.slice(inicio, inicio + PERGUNTAS_POR_VEZ);
    const respostas = await Promise.all(lote.map((endereco) => ehOSsc(endereco).catch(() => false)));
    const indice = respostas.indexOf(true);
    if (indice >= 0) return lote[indice];
  }
  return null;
}

module.exports = { encontrarOServidor, enderecosParaProcurar };
