// Textos da página do celular (/fila) que não dependem da página (testados em unidade).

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
const pessoasNaFrente = (pessoas) => (pessoas === 0 ? 'Você é o próximo!' : `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'} na sua frente`);

/** @param {SituacaoDaSenha} senha @returns {string} */
function detalheDaEspera({ a_frente: aFrente, espera_media_min: espera }) {
  return [pessoasNaFrente(aFrente), espera > 0 ? `espera média hoje: ${espera} min` : ''].filter(Boolean).join(' · ');
}

/** @param {SituacaoDaSenha} senha @returns {{ titulo: string, detalhe: string, destaque: boolean }} destaque: é a vez do paciente */
export function textosDaSituacao(senha) {
  const { situacao, local, codigo } = senha;
  const comum = { destaque: false };
  if (situacao === 'chamada') return { titulo: 'Sua vez!', detalhe: `Dirija-se ao ${local ?? 'local indicado na TV'}`, destaque: true };
  if (situacao === 'aguardando') return { ...comum, titulo: 'Aguarde ser chamado', detalhe: detalheDaEspera(senha) };
  if (situacao === 'encaminhada') {
    return { ...comum, titulo: `Aguarde no ${local ?? 'consultório'}`, detalhe: `Sua senha agora é ${codigo} · ${pessoasNaFrente(senha.a_frente)}` };
  }
  if (situacao === 'em_atendimento') return { ...comum, titulo: 'Em atendimento', detalhe: local ?? '' };
  if (situacao === 'concluida') return { ...comum, titulo: 'Atendimento concluído', detalhe: 'Obrigado pela visita!' };
  if (situacao === 'ausente') return { ...comum, titulo: 'Sua senha foi chamada', detalhe: 'Você não compareceu: procure a recepção.' };
  return { ...comum, titulo: 'Senha cancelada', detalhe: 'Procure a recepção.' };
}
