const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { ServidorDeTeste, SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4131);
/** criar usuário, definir senha, promover a administrador e reativar pedem a senha de quem está no painel */
const CONFIRMADA = { senha_confirmada: SENHA_DO_ADMIN };
let token = '';
const pedir = (metodo, caminho, corpo, outroToken = token) => servidor.pedir(metodo, caminho, { token: outroToken, corpo });

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('gerente só cadastra atendentes e não vê a auditoria', async () => {
  const novo = { nome: 'Carla Gerente', usuario: 'cgerente', senha: 'Provisoria-77', perfil: 'gerente', ...CONFIRMADA };
  assert.equal((await pedir('POST', '/api/usuarios', novo)).status, 200);
  assert.equal((await pedir('POST', '/api/usuarios', novo)).status, 400);
  assert.equal((await pedir('POST', '/api/usuarios', { ...novo, usuario: 'a b' })).status, 400);
  const gerente = await servidor.entrar('cgerente', 'Provisoria-77');
  await pedir('POST', '/api/auth/trocar-senha', { atual: 'Provisoria-77', nova: 'Minhasenha-88' }, gerente);
  assert.equal((await pedir('POST', '/api/usuarios', { ...novo, usuario: 'outro' }, gerente)).status, 403);
  assert.equal((await pedir('POST', '/api/usuarios', { ...novo, usuario: 'balcao', nome: 'Beto', perfil: 'atendente', senha_confirmada: 'Minhasenha-88' }, gerente)).status, 200);
  assert.equal((await pedir('GET', '/api/admin/auditoria', undefined, gerente)).status, 403);
});

test('redefinir a senha ou desativar encerra as sessões do usuário', async () => {
  const alvo = (await pedir('GET', '/api/usuarios')).corpo.find((usuario) => usuario.usuario === 'cgerente');
  const sessao = await servidor.entrar('cgerente', 'Minhasenha-88');
  assert.equal((await pedir('PUT', `/api/usuarios/${alvo.id}`, { nome: alvo.nome, senha: 'Redefinida-99', ...CONFIRMADA })).status, 200);
  assert.equal((await pedir('GET', '/api/auth/me', undefined, sessao)).status, 401);
  await pedir('PUT', `/api/usuarios/${alvo.id}`, { nome: alvo.nome, ativo: false });
  assert.equal(await servidor.entrar('cgerente', 'Redefinida-99'), undefined);
  const eu = (await pedir('GET', '/api/auth/me')).corpo;
  assert.equal((await pedir('PUT', `/api/usuarios/${eu.id}`, { nome: eu.nome, ativo: false })).status, 400);
});

test('usuários: criar, definir senha, promover a administrador e reativar pedem a senha de quem está no painel', async () => {
  const novo = { nome: 'Dora Reserva', usuario: 'dreserva', senha: 'Provisoria-77', perfil: 'admin' };
  const semConfirmar = await pedir('POST', '/api/usuarios', novo);
  assert.equal(semConfirmar.status, 403);
  assert.match(semConfirmar.corpo.erro, /confirme a sua senha/i);
  assert.equal((await pedir('POST', '/api/usuarios', { ...novo, senha_confirmada: 'errada' })).status, 403);
  assert.equal((await pedir('POST', '/api/usuarios', { ...novo, perfil: 'atendente', ...CONFIRMADA })).status, 200);
  const dora = (await pedir('GET', '/api/usuarios')).corpo.find((usuario) => usuario.usuario === 'dreserva');
  assert.equal((await pedir('PUT', `/api/usuarios/${dora.id}`, { nome: 'Dora R.' })).status, 200, 'mudar o nome não pede');
  assert.equal((await pedir('PUT', `/api/usuarios/${dora.id}`, { nome: 'Dora R.', perfil: 'admin' })).status, 403);
  assert.equal((await pedir('PUT', `/api/usuarios/${dora.id}`, { nome: 'Dora R.', ativo: false })).status, 200, 'desativar não pede');
  assert.equal((await pedir('PUT', `/api/usuarios/${dora.id}`, { nome: 'Dora R.', ativo: true })).status, 403, 'reativar pede');
  assert.equal((await pedir('PUT', `/api/usuarios/${dora.id}`, { nome: 'Dora R.', ativo: true, ...CONFIRMADA })).status, 200);
  const negadas = (await pedir('GET', '/api/admin/auditoria?categoria=usuarios')).corpo.itens.filter((item) => item.acao === 'usuario_senha_incorreta').length;
  assert.ok(negadas >= 3, `${negadas} tentativas sem a senha certa na auditoria`);
});

test('locais: cria, desativa e lista todos só quando pedido', async () => {
  const { corpo } = await pedir('POST', '/api/locais', { nome: 'Guichê 9', tipo: 'guiche', profissional: 'ignorado' });
  assert.equal(corpo.profissional, null);
  assert.equal((await pedir('PUT', `/api/locais/${corpo.id}`, { nome: 'Guichê 9', ativo: false })).corpo.ativo, 0);
  const nomes = async (filtro) => (await pedir('GET', `/api/locais${filtro}`)).corpo.map((local) => local.nome);
  assert.equal((await nomes('')).includes('Guichê 9'), false);
  assert.equal((await nomes('?todos=1')).includes('Guichê 9'), true);
  assert.equal((await pedir('PUT', '/api/locais/999', { nome: 'X' })).status, 404);
});

test('configurações: valida e publica', async () => {
  const salvar = (valores) => pedir('PUT', '/api/admin/config', valores);
  const invalidos = [
    { agenda_inicio: '18:00', agenda_fim: '08:00' }, { agenda_intervalo: 7 }, { retencao_dias: 3 }, { inatividade_min: 7 }, { tv_nome_formato: 'x' },
  ];
  for (const valores of invalidos) assert.equal((await salvar(valores)).status, 400, JSON.stringify(valores));
  assert.equal((await salvar({ nome_clinica: ' Clínica Boa ', inatividade_min: '30' })).status, 200);
  const publica = (await servidor.pedir('GET', '/api/config')).corpo;
  assert.equal(publica.nome_clinica, 'Clínica Boa');
  assert.equal(publica.inatividade_min, 30);
  assert.equal((await pedir('GET', '/api/admin/config')).corpo._backup.dias, 14);
});

test('auditoria: filtra, exporta e denuncia adulteração', async () => {
  const { corpo } = await pedir('GET', '/api/admin/auditoria?categoria=usuarios&q=cgerente');
  assert.ok(corpo.total >= 2 && corpo.itens.every((item) => item.categoria === 'usuarios'));
  assert.equal((await pedir('GET', '/api/admin/auditoria?q=%25')).corpo.total, 0);
  assert.ok((await pedir('GET', '/api/admin/auditoria?usuario=(sistema)')).corpo.itens.every((item) => item.usuario === null));
  assert.equal((await pedir('GET', '/api/admin/auditoria?categoria=x')).status, 400);
  assert.equal((await pedir('GET', '/api/admin/auditoria?de=2026-02-02&ate=2026-01-01')).status, 400);
  assert.match((await pedir('GET', '/api/admin/auditoria.csv')).texto, /id;quando;usuario;acao;detalhe;ip;hash\r\n"1"/);
  assert.equal((await pedir('GET', '/api/admin/auditoria/integridade')).corpo.integra, true);
  servidor.alterarBanco("UPDATE auditoria SET detalhe = 'adulterado' WHERE id = 3");
  assert.equal((await pedir('GET', '/api/admin/auditoria/integridade')).corpo.problema_id, 3);
});

test('certificado, backup do dia e aviso de rede', async () => {
  const https = (await servidor.pedir('GET', '/api/https')).corpo;
  assert.equal(https.porta, servidor.portaHttps);
  assert.match(https.impressao_digital, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  assert.match((await servidor.pedir('GET', '/certificado/ssc-certificado-clinica.pem')).texto, /BEGIN CERTIFICATE/);
  assert.equal((await servidor.pedir('GET', '/certificado/ssc-certificado-clinica.crt')).status, 200);
  assert.equal(fs.readdirSync(path.join(servidor.pasta, 'backups')).length, 1);
  assert.equal((await pedir('GET', '/api/admin/rede')).corpo.alerta, null);
  assert.equal((await pedir('POST', '/api/admin/rede/ciente')).status, 200);
});

test('tempo da chamada em destaque: escolhido nas configurações e enviado à TV em milissegundos', async () => {
  const token = await servidor.entrarComoAdmin();
  const salvar = (corpo) => servidor.pedir('PUT', '/api/admin/config', { token, corpo });
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.tv_destaque_ms, 6000, 'padrão: 6 segundos');
  assert.equal((await salvar({ tv_destaque_segundos: '15' })).status, 200);
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.tv_destaque_ms, 15000);
  const recusado = await salvar({ tv_destaque_segundos: '2' });
  assert.equal(recusado.status, 400);
  assert.match(recusado.corpo.erro, /Tempo da chamada em destaque/);
  await salvar({ tv_destaque_segundos: '6' });
});

test('início do dia de atendimento (clínicas 24 h): horas cheias de 00:00 a 12:00; o painel recebe a escolhida', async () => {
  const token = await servidor.entrarComoAdmin();
  const salvar = (corpo) => servidor.pedir('PUT', '/api/admin/config', { token, corpo });
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.inicio_do_dia, '00:00', 'padrão: meia-noite, como antes');
  assert.equal((await salvar({ inicio_do_dia: '06:00' })).status, 200);
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.inicio_do_dia, '06:00');
  for (const recusado of ['06:30', '13:00', 'manhã']) {
    const resposta = await salvar({ inicio_do_dia: recusado });
    assert.equal(resposta.status, 400, recusado);
    assert.match(resposta.corpo.erro, /Início do dia de atendimento/);
  }
  await salvar({ inicio_do_dia: '00:00' });
});

test('voz da TV: velocidade e voz escolhidas vão para a TV; velocidade fora da lista é recusada', async () => {
  const token = await servidor.entrarComoAdmin();
  const salvar = (corpo) => servidor.pedir('PUT', '/api/admin/config', { token, corpo });
  assert.equal((await salvar({ tv_voz_velocidade: '1.15', tv_voz_nome: 'Microsoft Maria - Portuguese (Brazil)' })).status, 200);
  const publica = (await servidor.pedir('GET', '/api/config')).corpo;
  assert.equal(publica.tv_voz_velocidade, 1.15);
  assert.equal(publica.tv_voz_nome, 'Microsoft Maria - Portuguese (Brazil)');
  assert.equal((await salvar({ tv_voz_velocidade: '3' })).status, 400);
  await salvar({ tv_voz_velocidade: '0.9', tv_voz_nome: '' });
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.tv_voz_nome, '', 'vazio: a automática da TV');
});

test('login falho: a auditoria guarda o usuário só se ele existe (a senha digitada no campo errado não fica gravada)', async () => {
  assert.equal((await servidor.pedir('POST', '/api/auth/login', { corpo: { usuario: 'Segredo-Digitado-77', senha: 'x' } })).status, 401);
  assert.equal((await servidor.pedir('POST', '/api/auth/login', { corpo: { usuario: 'admin', senha: 'senha-errada' } })).status, 401);
  assert.equal((await pedir('GET', '/api/admin/auditoria?q=Segredo-Digitado')).corpo.total, 0);
  const falhas = (await pedir('GET', '/api/admin/auditoria?q=login_falhou')).corpo.itens.concat(
    (await pedir('GET', '/api/admin/auditoria?q=inexistente')).corpo.itens);
  assert.ok(falhas.some((item) => /usuário inexistente/.test(item.detalhe ?? '')), JSON.stringify(falhas.map((item) => item.detalhe)));
  const doAdmin = (await pedir('GET', '/api/admin/auditoria?q=usuário informado: admin')).corpo;
  assert.ok(doAdmin.total >= 1);
});
