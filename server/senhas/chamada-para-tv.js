/** @import { Configuracoes, Senha } from '../tipos' */

const FORMATOS_SEM_NOME = ['oculto', 'campainha'];

/** @param {string} nome @param {string} formato @returns {string} */
function nomeNoFormato(nome, formato) {
  const partes = nome.trim().split(/\s+/);
  if (formato === 'completo' || partes.length === 1) return nome.trim();
  return `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.`;
}

/**
 * Só o que pode aparecer na sala de espera. Senhas da recepção nunca levam nome.
 * @param {Senha} senha
 * @param {Pick<Configuracoes, 'tv_nome_formato'>} configuracoes
 * @returns {object}
 */
function chamadaParaTv(senha, { tv_nome_formato: formato }) {
  const mostrarNome = senha.fila === 'consultorio' && !FORMATOS_SEM_NOME.includes(formato);
  const paciente = mostrarNome ? senha.paciente : null;
  return {
    id: senha.id,
    codigo: senha.codigo,
    fila: senha.fila,
    prioridade: senha.prioridade,
    agendada: Boolean(senha.agendamento_id),
    tipo_cor: senha.tipo_cor ?? null,
    paciente: paciente && nomeNoFormato(paciente, formato),
    primeiro_nome: paciente && paciente.trim().split(/\s+/)[0],
    local: senha.local_nome,
    // as TVs cadastradas filtram as chamadas pelos seus locais
    local_id: senha.local_id ?? null,
    profissional: senha.local_tipo === 'consultorio' ? (senha.agenda_profissional || senha.consultorio_profissional) : null,
    chamada_em: senha.chamada_em,
    vezes_chamada: senha.vezes_chamada,
  };
}

module.exports = { chamadaParaTv };
