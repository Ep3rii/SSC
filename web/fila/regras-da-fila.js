// Textos da página do celular (/fila) que não dependem da página (testados em unidade). "Dirija-se a: X" e "Próximo
// local: X" servem a qualquer nome de local (o guichê, a sala, a triagem), sem errar o artigo.

/**
 * @typedef {{ codigo: string, situacao: 'aguardando' | 'chamada' | 'encaminhada' | 'em_atendimento' | 'concluida' | 'ausente' | 'cancelada',
 *   a_frente: number, local: string | null, espera_media_min: number, chamadas: number }} SituacaoDaSenha
 */

/**
 * Cada chamada nova tem a sua chave: a primeira, cada rechamada e a chamada no consultório depois do encaminhamento.
 * A página avisa (som, vibração e destaque) quando a chave muda.
 * @param {SituacaoDaSenha} senha @returns {string | null} null quando não é a vez do paciente
 */
export const chaveDoAviso = ({ situacao, codigo, chamadas }) => (situacao === 'chamada' ? `${codigo}-${chamadas}` : null);

/** @param {number} pessoas @returns {string} */
const pessoasNaFrente = (pessoas) => (pessoas === 0 ? 'Você é o próximo!' : `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'} à sua frente`);

/** @param {SituacaoDaSenha} senha @returns {string} */
function detalheDaEspera({ a_frente: aFrente, espera_media_min: espera }) {
  return [pessoasNaFrente(aFrente), espera > 0 ? `espera média hoje: ${espera} min` : ''].filter(Boolean).join(' · ');
}

/** @param {SituacaoDaSenha} senha @returns {{ titulo: string, detalhe: string, destaque: boolean }} destaque: é a vez do paciente */
export function textosDaSituacao(senha) {
  const { situacao, local, codigo } = senha;
  const comum = { destaque: false };
  if (situacao === 'chamada') return { titulo: 'Sua vez!', detalhe: local ? `Dirija-se a: ${local}` : 'Veja o local na TV', destaque: true };
  if (situacao === 'aguardando') return { ...comum, titulo: 'Aguarde ser chamado', detalhe: detalheDaEspera(senha) };
  if (situacao === 'encaminhada') {
    return { ...comum, titulo: local ? `Próximo local: ${local}` : 'Aguarde a próxima chamada', detalhe: `Sua senha agora é ${codigo} · ${pessoasNaFrente(senha.a_frente)}` };
  }
  if (situacao === 'em_atendimento') return { ...comum, titulo: 'Em atendimento', detalhe: local ?? '' };
  if (situacao === 'concluida') return { ...comum, titulo: 'Atendimento concluído', detalhe: 'Obrigado pela visita!' };
  if (situacao === 'ausente') return { ...comum, titulo: 'Sua senha foi chamada', detalhe: 'A chamada passou. Procure a recepção para ser chamado de novo.' };
  return { ...comum, titulo: 'Senha cancelada', detalhe: 'Procure a recepção.' };
}

/** 410: a senha é de outro dia (as senhas valem só no dia); 404 ou sem token: o QR não leva a senha nenhuma. @param {number | undefined} status @returns {string} */
export const tituloDaSenhaInvalida = (status) => (status === 410 ? 'Senha de outro dia' : 'Senha não encontrada');

/**
 * Wi-Fi da clínica instável é comum: uma falha isolada não vale um aviso para quem já vê a senha. Antes da primeira
 * resposta, a primeira falha já avisa, para o "Carregando…" não ficar sozinho na tela.
 * @param {number} falhasSeguidas @param {boolean} jaCarregou @returns {boolean}
 */
export const avisarSemConexao = (falhasSeguidas, jaCarregou) => falhasSeguidas >= (jaCarregou ? 2 : 1);
