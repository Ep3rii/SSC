// Regras dos filtros dos Relatórios, sem depender da página (testadas em unidade).

/**
 * O profissional atende só no consultório vinculado: com a recepção, um guichê ou um tipo de senha (que é só da
 * recepção), filtrar por profissional não faz sentido.
 * @param {{ fila: string, tipo_id: string, local_id: string }} filtros @param {{ id: number, tipo?: string }[]} locais
 * @returns {string | null} o motivo, ou null se o filtro de profissional vale
 */
export function motivoSemProfissional(filtros, locais) {
  if (filtros.fila === 'recepcao') return 'Não se aplica à recepção: o profissional atende no consultório.';
  if (filtros.tipo_id) return 'Não se aplica a um tipo de senha (senhas da recepção).';
  const local = locais.find(({ id }) => String(id) === filtros.local_id);
  return local?.tipo === 'guiche' ? 'Não se aplica a um guichê: o profissional atende no consultório.' : null;
}

