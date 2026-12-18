const { OPERACOES_DA_PASTA } = require('../../server/manutencao/pasta-da-copia');

/**
 * As operações da pasta da cópia na própria thread do teste (o servidor as roda numa thread separada); medir pode ser
 * trocado para simular um disco quase cheio ou uma pasta que não responde.
 * @param {{ medir?: (destino: string) => Promise<{ livre: number, total: number } | null> }} [trocas]
 */
function pastaDaCopiaNaHora(trocas = {}) {
  return {
    conferirGravavel: async (/** @type {string} */ destino) => OPERACOES_DA_PASTA.conferirGravavel(destino),
    copiar: async (/** @type {any} */ pedido) => OPERACOES_DA_PASTA.copiar(pedido),
    listar: async (/** @type {string} */ destino) => OPERACOES_DA_PASTA.listar(destino),
    medir: async (/** @type {string} */ destino) => OPERACOES_DA_PASTA.medir(destino),
    trazer: async (/** @type {any} */ pedido) => OPERACOES_DA_PASTA.trazer(pedido),
    ...trocas,
  };
}

module.exports = { pastaDaCopiaNaHora };
