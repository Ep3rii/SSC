const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4472);
let token = '';
/** @type {{ id: number }} */
let guiche;
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  await servidor.cadastrarLocaisDeExemplo(token);
  guiche = (await pedir('GET', '/api/locais')).corpo.find(({ tipo }) => tipo === 'guiche');
});
after(() => servidor.parar());

/** @returns {Promise<{ id: number, codigo: string }>} uma senha chamada no guichê e finalizada logo em seguida */
async function finalizadaAgora() {
  const senha = (await pedir('POST', '/api/senhas', { fila: 'recepcao' })).corpo;
  await pedir('POST', `/api/senhas/${senha.id}/chamar`, { local_id: guiche.id });
  assert.equal((await pedir('POST', `/api/senhas/${senha.id}/status`, { status: 'finalizada' })).status, 200);
  return senha;
}

test('desfazer o Finalizar: logo depois, a senha volta a ficar com o guichê, e fica na auditoria', async () => {
  const senha = await finalizadaAgora();
  const desfeita = await pedir('POST', `/api/senhas/${senha.id}/desfazer-finalizacao`, { anterior: 'chamada' });
  assert.equal(desfeita.status, 200, JSON.stringify(desfeita.corpo));
  assert.deepEqual([desfeita.corpo.status, desfeita.corpo.finalizada_em], ['chamada', null]);
  const auditoria = (await pedir('GET', '/api/admin/auditoria?categoria=atendimento')).corpo.itens;
  assert.ok(auditoria.some(({ acao }) => acao === 'senha_finalizacao_desfeita'));
  await pedir('POST', `/api/senhas/${senha.id}/status`, { status: 'finalizada' });
});

test('desfazer não vale depois do prazo, com o guichê já em outra senha, nem para voltar à fila', async () => {
  const antiga = await finalizadaAgora();
  servidor.alterarBanco("UPDATE senhas SET finalizada_em = datetime(finalizada_em, '-5 minutes') WHERE id = ?", antiga.id);
  const tarde = await pedir('POST', `/api/senhas/${antiga.id}/desfazer-finalizacao`, { anterior: 'chamada' });
  assert.equal(tarde.status, 409);
  assert.match(tarde.corpo.erro, /mais de 2 minutos/);

  const primeira = await finalizadaAgora();
  const outra = (await pedir('POST', '/api/senhas', { fila: 'recepcao' })).corpo;
  await pedir('POST', `/api/senhas/${outra.id}/chamar`, { local_id: guiche.id });
  const ocupado = await pedir('POST', `/api/senhas/${primeira.id}/desfazer-finalizacao`, { anterior: 'chamada' });
  assert.equal(ocupado.status, 409);
  assert.match(ocupado.corpo.erro, new RegExp(`já está com a senha ${outra.codigo}`));
  assert.equal((await pedir('POST', `/api/senhas/${primeira.id}/desfazer-finalizacao`, { anterior: 'aguardando' })).status, 400);
});

test('prévia do prazo de retenção: conta, sem apagar, o que a manutenção vai anonimizar', async () => {
  const consultorio = (await pedir('GET', '/api/locais')).corpo.find(({ tipo }) => tipo === 'consultorio');
  const comNome = (await pedir('POST', '/api/senhas', { fila: 'consultorio', paciente: 'Maria Antiga', consultorio_id: consultorio.id })).corpo;
  servidor.alterarBanco("UPDATE senhas SET data = date(data, '-200 days') WHERE id = ?", comNome.id);
  const previa = await pedir('GET', '/api/admin/retencao/previa?dias=180');
  assert.equal(previa.status, 200);
  assert.equal(previa.corpo.senhas, 1);
  assert.equal((await pedir('GET', '/api/admin/retencao/previa?dias=365')).corpo.senhas, 0);
  assert.equal((await pedir('GET', '/api/admin/retencao/previa?dias=7')).status, 400, 'só os prazos da lista');
  const { DatabaseSync } = require('node:sqlite');
  const banco = new DatabaseSync(require('node:path').join(servidor.pasta, 'ssc.db'), { readOnly: true });
  assert.equal(banco.prepare('SELECT paciente FROM senhas WHERE id = ?').get(comNome.id)?.paciente, 'Maria Antiga', 'a prévia não apaga nada');
  banco.close();
});
