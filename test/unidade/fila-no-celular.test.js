const assert = require('node:assert/strict');
const { test } = require('node:test');

const base = { codigo: 'N004', a_frente: 0, local: null, espera_media_min: 0, chamadas: 0 };

test('celular: o que a página diz em cada situação da senha', async () => {
  const { textosDaSituacao } = await import('../../web/fila/regras-da-fila.js');
  assert.deepEqual(textosDaSituacao({ ...base, situacao: 'aguardando', a_frente: 3, espera_media_min: 12 }),
    { titulo: 'Aguarde ser chamado', detalhe: '3 pessoas à sua frente · espera média hoje: 12 min', destaque: false });
  assert.equal(textosDaSituacao({ ...base, situacao: 'aguardando' }).detalhe, 'Você é o próximo!');
  assert.deepEqual(textosDaSituacao({ ...base, situacao: 'chamada', local: 'Guichê 2' }), { titulo: 'Sua vez!', detalhe: 'Dirija-se a: Guichê 2', destaque: true });
  assert.deepEqual(textosDaSituacao({ ...base, codigo: 'C001', situacao: 'encaminhada', local: 'Consultório 1', a_frente: 1 }),
    { titulo: 'Próximo local: Consultório 1', detalhe: 'Sua senha agora é C001 · 1 pessoa à sua frente', destaque: false });
  assert.equal(textosDaSituacao({ ...base, situacao: 'concluida' }).titulo, 'Atendimento concluído');
  const ausente = textosDaSituacao({ ...base, situacao: 'ausente' }).detalhe;
  assert.match(ausente, /procure a recepção/i);
  assert.doesNotMatch(ausente, /não compareceu/, 'sem culpar o paciente: a chamada pode ter passado sem ele ouvir');
});

test('totem: com o QR na tela, o paciente tem pelo menos 15 s para apontar a câmera', async () => {
  const { segundosNaTelaDaSenha } = await import('../../web/totem/textos-do-totem.js');
  assert.equal(segundosNaTelaDaSenha(true), 12);
  assert.equal(segundosNaTelaDaSenha(true, true), 15);
  assert.equal(segundosNaTelaDaSenha(false, true), 20);
});

test('celular: avisa com som e vibração a cada chamada nova da senha, inclusive a rechamada', async () => {
  const { chaveDoAviso } = await import('../../web/fila/regras-da-fila.js');
  assert.equal(chaveDoAviso({ ...base, situacao: 'aguardando' }), null, 'aguardando: nada a avisar');
  const primeira = chaveDoAviso({ ...base, situacao: 'chamada', chamadas: 1 });
  const rechamada = chaveDoAviso({ ...base, situacao: 'chamada', chamadas: 2 });
  assert.ok(primeira && rechamada && primeira !== rechamada);
  assert.equal(chaveDoAviso({ ...base, situacao: 'chamada', chamadas: 1 }), primeira, 'a mesma chamada consultada de novo não avisa outra vez');
  const noConsultorio = chaveDoAviso({ ...base, codigo: 'C001', situacao: 'chamada', chamadas: 1 });
  assert.notEqual(noConsultorio, primeira, 'a senha do consultório é outra chamada');
});

test('celular: senha de outro dia tem título próprio; QR lido pela metade, "não encontrada"', async () => {
  const { tituloDaSenhaInvalida } = await import('../../web/fila/regras-da-fila.js');
  assert.equal(tituloDaSenhaInvalida(410), 'Senha de outro dia');
  assert.equal(tituloDaSenhaInvalida(404), 'Senha não encontrada');
  assert.equal(tituloDaSenhaInvalida(undefined), 'Senha não encontrada');
});

test('celular: o aviso de sem conexão aparece na 1ª falha antes de carregar e na 2ª seguida depois', async () => {
  const { avisarSemConexao } = await import('../../web/fila/regras-da-fila.js');
  assert.equal(avisarSemConexao(1, false), true, 'sem nada na tela, não deixa o "Carregando…" sozinho');
  assert.equal(avisarSemConexao(1, true), false, 'uma falha isolada não assusta quem já vê a senha');
  assert.equal(avisarSemConexao(2, true), true);
  assert.equal(avisarSemConexao(0, true), false);
});
