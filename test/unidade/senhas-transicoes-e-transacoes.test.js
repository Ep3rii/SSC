const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { abrirBanco } = require('../../server/banco/abrir-banco');
const { RepositorioDeSenhas } = require('../../server/senhas/repositorio-de-senhas');
const { ServicoDeSenhas } = require('../../server/senhas/servico-de-senhas');
const { exigirTransicao } = require('../../server/senhas/transicoes-de-status');

function instalacao() {
  const banco = abrirBanco(fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-transicoes-')));
  banco.executar("INSERT INTO locais (id, nome, tipo) VALUES (1, 'Guichê 1', 'guiche')");
  banco.executar("INSERT INTO tipos_de_senha (id, nome, letra) VALUES (1, 'Normal', 'N')");
  banco.executar("INSERT INTO usuarios (id, nome, usuario, senha_hash, perfil) VALUES (1, 'Recepção', 'recepcao', 'x', 'atendente')");
  const senhas = new RepositorioDeSenhas({ banco, relogio: () => new Date(2026, 11, 18, 10, 0) });
  const servico = new ServicoDeSenhas({
    agendamentos: /** @type {any} */ ({ mudarStatus: () => {} }), configuracoes: /** @type {any} */ ({ ler: () => ({}) }), locais: /** @type {any} */ ({}),
    notificador: /** @type {any} */ ({ filaAtualizada: () => {}, senhaChamada: () => {} }), senhas, emTransacao: (tarefa) => banco.emTransacao(tarefa),
  });
  const guiche = /** @type {any} */ ({ id: 1, nome: 'Guichê 1', tipo: 'guiche' });
  const emitir = () => servico.emitir(/** @type {any} */ ({ fila: 'recepcao', origem: 'totem', tipo: { id: 1, letra: 'N', preferencial: 0 } }));
  return { banco, senhas, servico, guiche, emitir };
}

test('situações: finalizada não volta; ausente e cancelada voltam à fila; "em atendimento" só depois de chamada', () => {
  const senha = (/** @type {any} */ status) => /** @type {any} */ ({ codigo: 'N001', status });
  assert.throws(() => exigirTransicao(senha('finalizada'), 'aguardando'), (erro) => erro.status === 409 && /não muda mais/.test(erro.message));
  assert.throws(() => exigirTransicao(senha('aguardando'), 'em_atendimento'), /pode passar a finalizada, ausente, cancelada/);
  assert.throws(() => exigirTransicao(senha('cancelada'), 'finalizada'), /cancelada e não pode passar a finalizada/);
  for (const [de, para] of [['ausente', 'aguardando'], ['cancelada', 'aguardando'], ['chamada', 'em_atendimento'], ['em_atendimento', 'finalizada'], ['aguardando', 'finalizada']]) {
    assert.doesNotThrow(() => exigirTransicao(senha(de), para), `${de} → ${para}`);
  }
});

test('chamar: se marcar a nova falhar, a senha anterior do guichê não fica encerrada (tudo ou nada)', () => {
  const { senhas, servico, guiche, emitir } = instalacao();
  const primeira = emitir();
  const segunda = emitir();
  servico.chamar(primeira, guiche, 1);
  senhas.marcarChamada = () => { throw new Error('disco cheio'); };
  assert.throws(() => servico.chamar(senhas.exigirPorId(segunda.id), guiche, 1), /disco cheio/);
  assert.equal(senhas.exigirPorId(primeira.id).status, 'chamada', 'a de antes continua com o paciente');
  assert.equal(senhas.exigirPorId(segunda.id).status, 'aguardando');
});

test('mudar a situação pelo painel respeita as regras: finalizada não volta para a fila', () => {
  const { senhas, servico, guiche, emitir } = instalacao();
  const senha = emitir();
  servico.chamar(senha, guiche, 1);
  servico.mudarStatus(senhas.exigirPorId(senha.id), 'finalizada');
  assert.throws(() => servico.mudarStatus(senhas.exigirPorId(senha.id), 'aguardando'), (erro) => erro.status === 409);
  assert.equal(senhas.exigirPorId(senha.id).status, 'finalizada');
});
