const assert = require('node:assert/strict');
const { test } = require('node:test');
const { coresAutomaticas } = require('../../server/tipos-de-senha/cores-automaticas');
const { CORES_DOS_TIPOS } = require('../../server/tipos-de-senha/cores-dos-tipos');

const tipo = (id, preferencial, cor = null) => ({ id, preferencial, cor });

test('o primeiro comum e o primeiro preferencial sem cor ficam com as cores da paleta (azul e destaque)', () => {
  assert.deepEqual([...coresAutomaticas([tipo(1, 0), tipo(2, 1)])], []);
});

test('os outros sem cor recebem a próxima cor da lista, sem repetir as que já estão em uso', () => {
  const cores = coresAutomaticas([tipo(1, 0), tipo(2, 1), tipo(3, 0), tipo(4, 0, '#0E7C86'), tipo(5, 0)]);
  // Azul e Verde são do Normal e do Preferencial; Turquesa já é do tipo 4
  assert.deepEqual([...cores], [[3, '#6B3FA0'], [5, '#B0264F']]);
});

test('com todas as cores em uso, repete a lista em ordem, sem deixar dois tipos seguidos com a mesma cor', () => {
  const muitos = [tipo(1, 0), tipo(2, 1), ...Array.from({ length: 10 }, (_, posicao) => tipo(posicao + 3, 0))];
  const cores = [...coresAutomaticas(muitos).values()];
  assert.equal(cores.length, 10);
  assert.deepEqual(cores.slice(0, 6), CORES_DOS_TIPOS.slice(2).map(({ cor }) => cor));
  cores.forEach((cor, posicao) => { if (posicao) assert.notEqual(cor, cores[posicao - 1]); });
});
