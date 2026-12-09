const assert = require('node:assert/strict');
const { test } = require('node:test');

test('TV: opções da URL, ordem das chamadas e texto falado', async () => {
  const { lerOpcoesDaTv, chamadasEmOrdem, textoDoAnuncio, codigoFalado, dataNaTv, mensagemDoRodape } = await import('../../web/tv/regras-da-tv.js');
  assert.deepEqual(lerOpcoesDaTv(new URLSearchParams('fila=consultorio&som=auto')), { filaUnica: 'consultorio', modoDoSom: 'auto' });
  assert.deepEqual(lerOpcoesDaTv(new URLSearchParams('fila=x&som=y')), { filaUnica: null, modoDoSom: 'manual' });
  const chamada = (id, fila, chamadaEm) => ({ id, fila, chamada_em: chamadaEm });
  const filas = { recepcao: [chamada(1, 'recepcao', '2026-12-04 10:00:05')], consultorio: [chamada(2, 'consultorio', '2026-12-04 10:00:05'), chamada(3, 'consultorio', '2026-12-04 09:00:00')] };
  assert.deepEqual(chamadasEmOrdem(filas, null).map(({ id }) => id), [2, 1, 3]);
  assert.deepEqual(chamadasEmOrdem(filas, 'recepcao').map(({ id }) => id), [1]);
  assert.equal(codigoFalado('N012'), 'N, 12');
  assert.equal(textoDoAnuncio({ fila: 'consultorio', primeiro_nome: 'Maria', codigo: 'C003', local: 'Consultório 2' }), 'Maria, senha C, 3, Consultório 2.');
  assert.equal(textoDoAnuncio({ fila: 'recepcao', primeiro_nome: null, codigo: 'P001', local: null }), 'Senha P, 1.');
  assert.equal(dataNaTv(new Date(2026, 11, 4)), 'sex, 04 dez');
  assert.equal(mensagemDoRodape(true, 'off'), 'Fique atento à TV');
});

test('totem: textos da senha e tempo na tela', async () => {
  const { pessoasAFrente, tipoDoAtendimento, segundosNaTelaDaSenha, tituloDoRodape } = await import('../../web/totem/textos-do-totem.js');
  assert.equal(pessoasAFrente(0), 'Você é o próximo!');
  assert.equal(pessoasAFrente(1), '1 pessoa à sua frente');
  assert.equal(tipoDoAtendimento({ prioridade: 1 }), 'Atendimento Preferencial');
  assert.equal(tipoDoAtendimento({ prioridade: 0, tipo_nome: 'Exames' }), 'Exames');
  assert.equal(segundosNaTelaDaSenha(false), 20);
  assert.equal(tituloDoRodape(false), 'Guarde o número da sua senha');
});
