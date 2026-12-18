const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste, SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4145);
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });
const nomesDosLocais = async () => (await pedir('GET', '/api/locais?todos=1')).corpo.map(({ nome }) => nome);

/** @param {string} nome @returns {Promise<Response>} */
const baixar = (nome) => fetch(`${servidor.base}/api/admin/backups/${encodeURIComponent(nome)}`, { headers: { Authorization: `Bearer ${token}` } });

/** @param {Buffer | string} conteudo @returns {Promise<Response>} */
const enviar = (conteudo) => fetch(`${servidor.base}/api/admin/backups/enviar`, {
  method: 'POST', headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${token}` }, body: conteudo,
});

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  await pedir('POST', '/api/locais', { nome: 'Guichê 1', tipo: 'guiche' });
});
after(() => servidor.parar());

test('fazer backup agora: entra na lista e pode ser baixado (só pelo administrador)', async () => {
  const feito = await pedir('POST', '/api/admin/backups');
  assert.equal(feito.status, 200);
  assert.match(feito.corpo.nome, /^ssc-\d{4}-\d{2}-\d{2}-\d{6}-manual\.db$/);
  const { corpo: lista } = await pedir('GET', '/api/admin/backups');
  assert.equal(lista.itens[0].nome, feito.corpo.nome);
  assert.equal(lista.itens[0].tipo, 'manual');
  const arquivo = await baixar(feito.corpo.nome);
  assert.equal(arquivo.status, 200);
  assert.match(arquivo.headers.get('content-disposition') ?? '', /attachment; filename="?ssc-/);
  assert.equal(Buffer.from(await arquivo.arrayBuffer()).subarray(0, 15).toString(), 'SQLite format 3');
  assert.equal((await baixar('..%2Fssc.db')).status, 404);
  const gerente = await servidor.criarUsuarioPronto(token, { nome: 'Gerente', usuario: 'gerente', perfil: 'gerente' });
  assert.equal((await pedir('GET', '/api/admin/backups', undefined, gerente)).status, 403);
  const registros = JSON.stringify((await pedir('GET', '/api/admin/auditoria')).corpo);
  assert.match(registros, /backup_manual/);
  assert.match(registros, /backup_baixado/);
});

test('restaurar: pede a senha, volta os dados, guarda o estado de antes e todos entram de novo', async () => {
  const { corpo: { nome } } = await pedir('POST', '/api/admin/backups');
  await pedir('POST', '/api/locais', { nome: 'Consultório criado depois', tipo: 'consultorio' });
  assert.equal((await pedir('POST', `/api/admin/backups/${nome}/restaurar`, { senha: 'errada' })).status, 403);
  const restaurado = await pedir('POST', `/api/admin/backups/${nome}/restaurar`, { senha: SENHA_DO_ADMIN });
  assert.equal(restaurado.status, 200);
  assert.match(restaurado.corpo.seguranca, /antes-da-restauracao\.db$/);
  // a sessão de quem restaurou também acabou: entra de novo
  assert.equal((await pedir('GET', '/api/admin/backups')).status, 401);
  token = await servidor.entrar('admin', SENHA_DO_ADMIN);
  assert.deepEqual(await nomesDosLocais(), ['Guichê 1']);
  const registros = JSON.stringify((await pedir('GET', '/api/admin/auditoria')).corpo);
  assert.match(registros, /backup_restaurado/);
  // desfazer: restaurar a cópia de segurança traz de volta o que foi criado depois
  await pedir('POST', `/api/admin/backups/${restaurado.corpo.seguranca}/restaurar`, { senha: SENHA_DO_ADMIN });
  token = await servidor.entrar('admin', SENHA_DO_ADMIN);
  assert.deepEqual(await nomesDosLocais(), ['Guichê 1', 'Consultório criado depois']);
});

test('quem foi desativado depois do backup continua sem acesso quando o backup é restaurado', async () => {
  const tokenDaRecepcao = await servidor.criarUsuarioPronto(token, { nome: 'Recepção que saiu', usuario: 'saiu.da.clinica', perfil: 'atendente' });
  assert.ok(tokenDaRecepcao);
  const { corpo: { nome } } = await pedir('POST', '/api/admin/backups');
  const { id } = (await pedir('GET', '/api/usuarios')).corpo.find(({ usuario }) => usuario === 'saiu.da.clinica');
  const usuario = (await pedir('GET', '/api/usuarios')).corpo.find((item) => item.id === id);
  assert.equal((await pedir('PUT', `/api/usuarios/${id}`, { ...usuario, ativo: false })).status, 200);
  assert.equal((await pedir('POST', `/api/admin/backups/${nome}/restaurar`, { senha: SENHA_DO_ADMIN })).status, 200);
  token = await servidor.entrar('admin', SENHA_DO_ADMIN);
  assert.equal(Boolean((await pedir('GET', '/api/usuarios')).corpo.find((item) => item.id === id).ativo), false, 'no backup estava ativo; continua desativado');
  assert.equal(await servidor.entrar('saiu.da.clinica', 'Definitiva-Teste-27'), undefined);
});

test('backup com a senha antiga do administrador: quem restaura continua entrando com a senha de agora', async () => {
  const { corpo: { nome } } = await pedir('POST', '/api/admin/backups');
  const novaSenha = 'Outra-Senha-2027';
  await pedir('POST', '/api/auth/trocar-senha', { atual: SENHA_DO_ADMIN, nova: novaSenha });
  token = await servidor.entrar('admin', novaSenha);
  assert.equal((await pedir('POST', `/api/admin/backups/${nome}/restaurar`, { senha: novaSenha })).status, 200);
  token = await servidor.entrar('admin', novaSenha);
  assert.ok(token, 'a senha de agora continua valendo depois da restauração');
  // volta à senha dos outros testes
  await pedir('POST', '/api/auth/trocar-senha', { atual: novaSenha, nova: SENHA_DO_ADMIN });
  token = await servidor.entrar('admin', SENHA_DO_ADMIN);
});

test('enviar arquivo: um backup do SSC entra na lista como "enviado"; outro arquivo é recusado', async () => {
  const { corpo: { nome } } = await pedir('POST', '/api/admin/backups');
  const conteudo = Buffer.from(await (await baixar(nome)).arrayBuffer());
  const aceito = await enviar(conteudo);
  assert.equal(aceito.status, 200);
  assert.match((await aceito.json()).nome, /-enviado\.db$/);
  const recusado = await enviar('isto não é um banco');
  assert.equal(recusado.status, 400);
  assert.match((await recusado.json()).erro, /não é um banco do SSC/);
});

test('cópia num pen drive ou pasta da rede: escolher a pasta já copia o backup do dia; pasta que não existe é recusada', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const pendrive = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-pendrive-'));
  const escolhida = await pedir('PUT', '/api/admin/backups/destino', { destino: pendrive });
  assert.equal(escolhida.status, 200, JSON.stringify(escolhida.corpo));
  assert.equal(escolhida.corpo.destino, pendrive);
  assert.equal(escolhida.corpo.erro, null);
  assert.ok(escolhida.corpo.ultima_copia, 'copiou na hora');
  assert.equal(fs.readdirSync(path.join(pendrive, 'SSC-backups')).filter((nome) => /^ssc-\d{4}-\d{2}-\d{2}\.db$/.test(nome)).length, 1);
  assert.ok(escolhida.corpo.espaco.servidor.total > 0);
  assert.equal((await pedir('PUT', '/api/admin/backups/destino', { destino: path.join(pendrive, 'nao-existe') })).status, 400);
  assert.deepEqual((await pedir('GET', '/api/admin/backups')).corpo.copia.destino, pendrive, 'a pasta recusada não troca a escolhida');
  // pen drive tirado: "Copiar agora" mostra o motivo, e o alerta aparece para a faixa do painel
  fs.rmSync(pendrive, { recursive: true, force: true });
  const falhou = await pedir('POST', '/api/admin/backups/copiar');
  assert.match(falhou.corpo.erro, /não foi encontrada/);
  assert.deepEqual((await pedir('GET', '/api/admin/backups/alertas')).corpo.map(({ tipo }) => tipo).filter((tipo) => tipo.startsWith('copia')), ['copia_falhou']);
  const atendente = await servidor.criarUsuarioPronto(token, { nome: 'Lia', usuario: 'lia', perfil: 'atendente' });
  assert.equal((await pedir('PUT', '/api/admin/backups/destino', { destino: os.tmpdir() }, atendente)).status, 403);
  const desligada = await pedir('PUT', '/api/admin/backups/destino', { destino: '' });
  assert.equal(desligada.corpo.destino, '');
  assert.deepEqual(desligada.corpo.alertas.filter(({ tipo }) => tipo.startsWith('copia')), []);
});

test('origem na lista: quem fez e onde está; o que só existe na cópia pode ser baixado e trazido para o servidor', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const manual = (await pedir('POST', '/api/admin/backups')).corpo.nome;
  const pendrive = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-pendrive-origem-'));
  await pedir('PUT', '/api/admin/backups/destino', { destino: pendrive });
  const { pasta } = (await pedir('GET', '/api/admin/backups')).corpo;
  // um backup antigo que só ficou no pen drive (o servidor já apagou, ou foi reinstalado)
  fs.copyFileSync(path.join(pasta, manual), path.join(pendrive, 'SSC-backups', 'ssc-2020-01-01.db'));
  const { itens } = (await pedir('GET', '/api/admin/backups')).corpo;
  const doManual = itens.find(({ nome }) => nome === manual);
  assert.equal(doManual.autor, 'Administrador (admin)');
  assert.deepEqual(doManual.locais, ['servidor']);
  assert.ok(itens.some(({ tipo, locais }) => tipo === 'automatico' && locais.join() === 'servidor,copia'), 'o do dia está nos dois');
  const soNaCopia = itens.find(({ nome }) => nome === 'ssc-2020-01-01.db');
  assert.deepEqual(soNaCopia.locais, ['copia']);
  assert.equal((await fetch(`${servidor.base}/api/admin/backups/ssc-2020-01-01.db?local=copia`, { headers: { Authorization: `Bearer ${token}` } })).status, 200);
  const trazido = await pedir('POST', '/api/admin/backups/ssc-2020-01-01.db/trazer');
  assert.equal(trazido.status, 200, JSON.stringify(trazido.corpo));
  const naLista = (await pedir('GET', '/api/admin/backups')).corpo.itens.find(({ nome }) => nome === trazido.corpo.nome);
  assert.equal(naLista.tipo, 'enviado');
  assert.deepEqual(naLista.locais, ['servidor']);
  assert.equal((await pedir('POST', '/api/admin/backups/..%2Fssc.db/trazer')).status, 404);
  await pedir('PUT', '/api/admin/backups/destino', { destino: '' });
});

test('apagar um backup: pede a senha, sai da lista e fica na auditoria', async () => {
  const { nome } = (await pedir('POST', '/api/admin/backups')).corpo;
  assert.equal((await pedir('DELETE', `/api/admin/backups/${nome}`, {})).status, 403);
  const apagado = await pedir('DELETE', `/api/admin/backups/${nome}`, { senha: SENHA_DO_ADMIN });
  assert.equal(apagado.status, 200);
  assert.ok(!(await pedir('GET', '/api/admin/backups')).corpo.itens.some((item) => item.nome === nome));
  assert.equal((await pedir('DELETE', '/api/admin/backups/..%2Fssc.db', { senha: SENHA_DO_ADMIN })).status, 404);
  const auditoria = (await pedir('GET', '/api/admin/auditoria?categoria=configuracoes')).corpo.itens;
  assert.ok(auditoria.some((item) => item.acao === 'backup_apagado' && item.detalhe === nome));
});

test('cópia protegida com senha: pede a senha do administrador, vai cifrada e volta ao servidor; enviada de fora, pede a senha da cópia', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const pendrive = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-pendrive-cifrado-'));
  await pedir('PUT', '/api/admin/backups/destino', { destino: pendrive });
  assert.equal((await pedir('PUT', '/api/admin/backups/copia/senha', { senha_da_copia: 'Cofre-da-Clinica-2026' })).status, 403);
  const protegida = await pedir('PUT', '/api/admin/backups/copia/senha', { senha_da_copia: 'Cofre-da-Clinica-2026', senha: SENHA_DO_ADMIN });
  assert.equal(protegida.status, 200);
  assert.equal(protegida.corpo.cifrada, true);
  assert.ok(!('backup_cifragem' in (await pedir('GET', '/api/admin/config')).corpo), 'a chave da cópia não sai pela API');
  // a cópia de hoje pode já existir (teste anterior, sem senha): apaga para a próxima sair cifrada
  fs.rmSync(path.join(pendrive, 'SSC-backups'), { recursive: true, force: true });
  await pedir('POST', '/api/admin/backups/copiar');
  const cifrada = fs.readdirSync(path.join(pendrive, 'SSC-backups')).find((nome) => nome.endsWith('.db.cifrado'));
  assert.ok(cifrada, 'a cópia saiu cifrada');
  assert.equal((await pedir('POST', `/api/admin/backups/${cifrada}/trazer`)).status, 200, 'o servidor decifra com a chave guardada');
  const conteudo = fs.readFileSync(path.join(pendrive, 'SSC-backups', cifrada));
  const enviar = (cabecalhos) => fetch(`${servidor.base}/api/admin/backups/enviar`, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${token}`, ...cabecalhos }, body: conteudo,
  });
  assert.equal((await enviar({})).status, 400, 'sem a senha da cópia');
  assert.equal((await enviar({ 'X-Senha-Da-Copia': 'outra-senha' })).status, 400);
  assert.equal((await enviar({ 'X-Senha-Da-Copia': 'Cofre-da-Clinica-2026' })).status, 200);
  await pedir('PUT', '/api/admin/backups/copia/senha', { senha_da_copia: '', senha: SENHA_DO_ADMIN });
  await pedir('PUT', '/api/admin/backups/destino', { destino: '' });
  fs.rmSync(pendrive, { recursive: true, force: true });
});
