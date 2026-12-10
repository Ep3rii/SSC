/** @import { BancoDeDados } from '../banco/banco-de-dados' */
const fs = require('node:fs');

/**
 * VACUUM INTO gera cópia íntegra com o sistema em uso; renomear no fim evita backup pela metade.
 * Só o dono lê a cópia: ela tem dados de pacientes.
 * @param {BancoDeDados} banco
 * @param {string} destino
 * @returns {void}
 */
function copiarBancoPara(banco, destino) {
  const temporario = `${destino}.tmp`;
  fs.rmSync(temporario, { force: true });
  banco.executar('VACUUM INTO ?', temporario);
  fs.chmodSync(temporario, 0o600);
  fs.renameSync(temporario, destino);
}

module.exports = { copiarBancoPara };
