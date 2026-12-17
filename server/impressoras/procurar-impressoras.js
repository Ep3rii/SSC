// "Procurar na rede": o servidor tenta a porta 9100 (impressão RAW) em cada endereço da rede local dele e lê o
// modelo de quem responde. Só redes privadas (10.x, 172.16–31.x, 192.168.x) e só a /24 de cada placa de rede:
// numa clínica, as impressoras ficam na mesma faixa do servidor.

const PORTA_DAS_TERMICAS = 9100;
const TESTES_SIMULTANEOS = 64;

/** @param {string} ip @returns {boolean} */
function ipPrivado(ip) {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/**
 * Os 253 vizinhos de cada IP privado do servidor (a /24 dele, sem ele mesmo).
 * @param {string[]} ipsDoServidor @returns {string[]}
 */
function vizinhosNaRede(ipsDoServidor) {
  const proprios = new Set(ipsDoServidor);
  const faixas = [...new Set(ipsDoServidor.filter(ipPrivado).map((ip) => ip.split('.').slice(0, 3).join('.')))];
  return faixas.flatMap((faixa) => Array.from({ length: 254 }, (_, posicao) => `${faixa}.${posicao + 1}`)).filter((ip) => !proprios.has(ip));
}

/**
 * @param {{ candidatos: { endereco: string, porta: number }[], portaAberta: (endereco: string, porta: number) => Promise<boolean>,
 *   modelo: (endereco: string, porta: number) => Promise<string | null> }} dependencias
 * @returns {Promise<{ endereco: string, porta: number, modelo: string | null }[]>} as que responderam, com o modelo quando ele vem
 */
async function procurarImpressoras({ candidatos, portaAberta, modelo }) {
  /** @type {{ endereco: string, porta: number }[]} */
  const abertas = [];
  for (let inicio = 0; inicio < candidatos.length; inicio += TESTES_SIMULTANEOS) {
    const lote = candidatos.slice(inicio, inicio + TESTES_SIMULTANEOS);
    const respostas = await Promise.all(lote.map(({ endereco, porta }) => portaAberta(endereco, porta)));
    abertas.push(...lote.filter((_, posicao) => respostas[posicao]));
  }
  return Promise.all(abertas.map(async ({ endereco, porta }) => ({ endereco, porta, modelo: await modelo(endereco, porta).catch(() => null) })));
}

module.exports = { PORTA_DAS_TERMICAS, procurarImpressoras, vizinhosNaRede };
