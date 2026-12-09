/**
 * TV e totem não têm onde mostrar erros técnicos: ficam no console do navegador, para quem der suporte.
 * @param {string} evento
 * @param {unknown} erro
 * @returns {void}
 */
export function registrarErroNoConsole(evento, erro) {
  // eslint-disable-next-line no-console -- único ponto de saída de erros das telas sem login
  console.error(JSON.stringify({ evento, mensagem: erro instanceof Error ? erro.message : String(erro) }));
}
