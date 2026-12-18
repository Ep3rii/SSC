const assert = require('node:assert/strict');
const { test } = require('node:test');
const { problemaNaSenha } = require('../../server/autenticacao/politica-de-senha');

const DONO = { usuario: 'carla', nome: 'Carla Souza' };

test('senha: palavra óbvia com números no fim é fácil de adivinhar; senhas boas passam', () => {
  for (const fraca of ['Clinica2025', 'clínica2026!', 'Recepcao2026', 'Senha@2025', 'Admin2024', 'consultorio1', 'Ssc20252025']) {
    assert.match(problemaNaSenha(fraca, DONO) ?? '', /fácil de adivinhar/, fraca);
  }
  for (const boa of ['Girassol-Azul-47', 'ventania2026praia', 'Tr3s-Pontes-9']) assert.equal(problemaNaSenha(boa, DONO), null, boa);
  assert.match(problemaNaSenha('Carla2026x', DONO) ?? '', /nome de usuário/);
});
