const { execFile } = require('node:child_process');

/**
 * Roda um programa sem janela e devolve o código de saída e o que ele escreveu. Nunca rejeita:
 * falha ao iniciar e tempo esgotado viram código diferente de 0, com o motivo na saída.
 * @param {string} programa
 * @param {string[]} argumentos
 * @param {{ tempoLimiteMs: number }} opcoes
 * @returns {Promise<{ codigo: number, saida: string }>}
 */
function executarProcesso(programa, argumentos, { tempoLimiteMs }) {
  return new Promise((resolver) => {
    execFile(programa, argumentos, { timeout: tempoLimiteMs, windowsHide: true, encoding: 'utf8' }, (erro, saidaPadrao, saidaDeErro) => {
      const saida = `${saidaPadrao}${saidaDeErro}`;
      if (!erro) return resolver({ codigo: 0, saida });
      if (erro.killed) return resolver({ codigo: -1, saida: `tempo esgotado (${tempoLimiteMs / 1000} s). ${saida}` });
      resolver({ codigo: typeof erro.code === 'number' ? erro.code : -1, saida: saida || erro.message });
    });
  });
}

module.exports = { executarProcesso };
