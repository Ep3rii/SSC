// Registro estruturado do empacotamento: "[empacotar] evento campo=valor …", uma linha por evento.

/** @typedef {import('./tipos-do-empacotamento.mjs').RegistrarEvento} RegistrarEvento */

/** @param {string | number | boolean} valor @returns {string} */
const formatarValor = (valor) => (/\s/.test(String(valor)) ? JSON.stringify(String(valor)) : String(valor));

/** @param {NodeJS.WritableStream} [saida] @returns {RegistrarEvento} */
export function criarRegistroDoEmpacotamento(saida = process.stdout) {
  return (evento, campos = {}) => {
    const pares = Object.entries(campos).map(([nome, valor]) => `${nome}=${formatarValor(valor)}`);
    saida.write(`${['[empacotar]', evento, ...pares].join(' ')}\n`);
  };
}
