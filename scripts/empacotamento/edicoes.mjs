// As duas edições de cada versão: AT (com atualização em um clique) e MN (manual, nunca consulta versões novas).
// Os nomes têm de ser os que server/atualizacoes/verificador-de-atualizacao.js procura no release
// (test/unidade/nomes-dos-instaladores.test.js confere).

export const EDICOES = /** @type {const} */ (['AT', 'MN']);

/** @param {string} versao @param {string} edicao @returns {string} ex.: SSC-Instalador-Windows-2.27.0-AT.exe */
export const nomeDoInstaladorWindows = (versao, edicao) => `SSC-Instalador-Windows-${versao}-${edicao}.exe`;

/** @param {string} arquitetura @param {string} versao @param {string} edicao @returns {string} ex.: SSC-Linux-x64-2.27.0-MN.run */
export const nomeDoInstaladorLinux = (arquitetura, versao, edicao) => `SSC-Linux-${arquitetura}-${versao}-${edicao}.run`;
