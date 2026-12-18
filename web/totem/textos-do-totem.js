// Textos do totem que não dependem da página (testados em unidade).

/** O nome do tipo cadastrado; servidores anteriores à v2.7 não o enviam. @param {{ prioridade: number, tipo_nome?: string | null }} senha @returns {string} */
export const tipoDoAtendimento = ({ prioridade, tipo_nome: nome }) => nome || (prioridade ? 'Atendimento Preferencial' : 'Atendimento Normal');

/** @param {number} pessoas @returns {string} */
export function pessoasAFrente(pessoas) {
  if (pessoas === 0) return 'Você é o próximo!';
  return `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'} à sua frente`;
}

/** @param {boolean} comImpressao @returns {string} */
export const tituloDoRodape = (comImpressao) => (comImpressao ? 'Retire sua senha na saída abaixo' : 'Guarde o número da sua senha');

/**
 * Sem impressão, o paciente precisa de mais tempo para memorizar o número; com o QR na tela, para apontar a câmera.
 * @param {boolean} comImpressao @param {boolean} [comQr] @returns {number} segundos
 */
export const segundosNaTelaDaSenha = (comImpressao, comQr = false) => Math.max(comImpressao ? 12 : 20, comQr ? 15 : 0);

/**
 * Totem que usa uma impressora de rede própria: o endereço dele traz ?impressora=<id> (o atalho do modo quiosque já
 * vem assim). Sem o parâmetro, o servidor usa a impressora padrão.
 * @param {string} busca location.search @returns {number | null}
 */
export function impressoraDoEndereco(busca) {
  const id = Number(new URLSearchParams(busca).get('impressora'));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * O totem aberto pelo app SSC Totem do tablet Android (?app=android): lá o navegador não imprime sem janela, então
 * o servidor imprime a senha pela impressora do tablet, qualquer que seja o modo escolhido em Configurações.
 * @param {string} busca location.search @returns {boolean}
 */
export const totemNoApp = (busca) => new URLSearchParams(busca).get('app') === 'android';

/**
 * Quando o servidor tentou imprimir e não deu, a senha continua na tela. O motivo técnico (impressora sem papel,
 * fora da rede) vai para o painel, não para o paciente: ele só precisa saber o que fazer.
 * @param {{ ok: boolean, erro: string | null } | null | undefined} impressao @returns {string} vazio quando não há o que avisar
 */
export function avisoDaImpressao(impressao) {
  if (!impressao || impressao.ok) return '';
  return 'Sua senha não foi impressa. Mostre este número na recepção.';
}

/**
 * O que o paciente lê quando a senha não sai: nunca a mensagem técnica do servidor nem "Erro 502".
 * @param {unknown} erro @returns {string}
 */
export function textoDoErroParaOPaciente(erro) {
  const semConexao = /** @type {{ status?: number }} */ (erro)?.status === 0;
  return semConexao ? 'O totem está sem conexão com o sistema da clínica.' : 'O sistema da clínica não conseguiu gerar a senha agora.';
}
