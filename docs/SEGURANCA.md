# Segurança do SSC

Este documento descreve como o SSC protege o acesso e os dados, e o que a clínica precisa fazer para manter o sistema seguro. Para relatar uma vulnerabilidade, veja [SECURITY.md](../SECURITY.md).

## 1. Arquitetura e superfície de ataque

O SSC é **um único servidor na rede local** da clínica. As telas acessam o servidor pela rede interna:

| Tela | Login | O que consegue fazer | Dados expostos |
|---|---|---|---|
| **Painel** | Sim (usuário e senha) | Depende do perfil | Agenda, senhas, cadastros e relatórios |
| **TV** | Não | Só ler as últimas chamadas | Código da senha, local e, conforme a configuração, o nome abreviado do paciente |
| **Totem** | Não | Só emitir senha da recepção (máx. 1 a cada 1,5 s por aparelho) | Nenhum |

**O servidor não deve ser exposto à internet.** Não faça redirecionamento de porta no roteador. Para acesso remoto, use VPN.

## 2. Controles implementados

### 2.1 Autenticação

| Controle | Como funciona |
|---|---|
| Armazenamento de senhas | *scrypt* (N=16384, r=8, p=1, 64 bytes) com salt aleatório de 16 bytes por senha. Comparação em tempo constante |
| Política de senhas | Mínimo de 8 caracteres e máximo de 128, com letras e números. Bloqueia senhas óbvias (lista interna), sequências de um só caractere e senhas que contenham o usuário ou o primeiro nome |
| Senha inicial | **Aleatória por instalação** (12 caracteres, ex.: `aB3k-9xYp-Qr7m`). Nunca trafega pela rede: aparece no fim da instalação e no arquivo `PRIMEIRO-ACESSO.txt` da pasta de dados (permissão restrita), que é **apagado** quando o administrador troca a senha. O primeiro acesso **obriga** a criar uma senha nova. Instalações antigas que ainda usam a senha padrão `admin123` também são obrigadas na próxima entrada |
| Senha definida por outra pessoa | Quando um gerente ou administrador cria um usuário ou redefine uma senha, o usuário é obrigado a criar a própria senha no primeiro acesso |
| Força bruta | Por usuário e endereço: 5 erros bloqueiam por 1 minuto. O bloqueio dobra a cada repetição, até 30 minutos. Por endereço: 20 erros em 15 minutos bloqueiam por 15 minutos. Por conta, de qualquer endereço (quem troca de IP na rede para seguir tentando): depois de 10 erros em 15 minutos, uma tentativa a cada 30 segundos |
| Senhas óbvias | Além de uma lista de senhas comuns, palavras óbvias seguidas só de números e símbolos ("Clinica2025", "Recepcao2026!") são recusadas |
| Confirmação da senha | Criar usuário, definir a senha de alguém, promover a administrador, reativar uma conta, mudar a rede, restaurar ou excluir um backup, mudar a senha da cópia e atualizar o SSC pedem de novo a senha de quem está no painel. As tentativas erradas contam no limite de tentativas e ficam na auditoria |
| Enumeração de usuários | O login leva o mesmo tempo para usuário inexistente e senha errada, e a mensagem é a mesma nos dois casos |

### 2.2 Sessões

- Token aleatório de 256 bits (`crypto.randomBytes(32)`), enviado no cabeçalho `Authorization: Bearer`. Por isso não há risco de CSRF.
- O banco guarda só o **SHA-256 do token**: quem lê o banco ou um backup não consegue entrar com ele.
- **Bloqueio por inatividade:** sem teclado, mouse ou toque pelo tempo escolhido em *Configurações* (5, 10, **15** (padrão), 30 ou 60 min), o painel avisa um minuto antes e então encerra a sessão e cobre a tela, pedindo a senha do mesmo usuário (ou "Entrar com outro usuário"). Janelas abertas são fechadas e a tela fica inerte, sem dados de pacientes à vista. O limite também é aplicado **no servidor**: o painel informa há quanto tempo não há uso (cabeçalho `X-SSC-Ocioso`), as atualizações automáticas da tela não contam como uso, e uma sessão sem uso além do limite é recusada e apagada mesmo que a página pare de funcionar.
- **Sem login guardado:** o token fica só enquanto o navegador (ou o app) estiver aberto (`sessionStorage`). Fechar e abrir de novo pede a senha.
- **Duração máxima de 12 horas** por login, mesmo em uso (um turno). Sessões vencidas são apagadas automaticamente.
- Bloqueios e encerramentos por inatividade ficam na **Auditoria** (categoria Acesso).
- **Logout** apaga a sessão no servidor.
- **Trocar a própria senha** encerra as sessões dos outros computadores.
- **Desativar um usuário** ou **redefinir a senha dele** encerra todas as sessões dele.

### 2.3 Autorização

Três perfis, verificados **no servidor** em toda rota:

| Perfil | Pode |
|---|---|
| Atendente | Atendimento, agenda e emissão de senhas |
| Gerente | O mesmo, mais relatórios, cadastros e usuários atendentes |
| Administrador | Tudo, inclusive configurações, gerentes e administradores, e a auditoria |

Gerentes só criam e alteram atendentes. Ninguém pode desativar o próprio usuário nem mudar o próprio perfil.

### 2.4 Aplicação web

- **Content-Security-Policy:** `default-src 'self'`, sem scripts embutidos nem de outros sites, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri` e `form-action` restritos.
- **Outros cabeçalhos:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (sem câmera, microfone e localização) e `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy` restritos ao próprio servidor. Respostas da API com `Cache-Control: no-store`.
- O cabeçalho `X-Powered-By` foi removido.
- **Entradas:** corpo JSON limitado a 100 KB; textos cortados no tamanho máximo de cada campo; valores de configuração validados por lista.
- **Banco de dados:** só consultas parametrizadas, sem montar SQL com dados do usuário.
- **Telas:** todo texto vindo do banco é escapado antes de aparecer (proteção contra XSS).
- **Logo da clínica:** só o administrador envia, até 1 MB. O formato é conferido pelo conteúdo do arquivo, e não pelo nome ou pelo tipo declarado: PNG, JPEG, WebP ou SVG. O SVG é um documento que poderia carregar script, por isso passa por duas barreiras: no envio, é recusado se tiver script, eventos, animações, conteúdo embutido, DOCTYPE/entidades ou links para fora do arquivo; ao ser servido, vai com `Content-Security-Policy: sandbox` e sem permissão para scripts, mesmo se aberto direto no navegador. Todo logo é servido com o tipo correto e `nosniff`.
- **Cores da clínica:** só no formato `#RRGGBB`, conferido antes de virar folha de estilo: nenhum texto livre entra no CSS.
- **Erros internos:** mostram só "Erro interno do servidor". Os detalhes vão para o log do servidor.
- **Tempo real:** o Socket.IO só envia avisos de atualização e as chamadas públicas da TV.

### 2.5 Auditoria

Ficam registrados com data, hora, usuário e endereço, em 7 categorias:
- **Acesso:** entradas e saídas, tentativas de login que falharam, bloqueios e trocas de senha;
- **Usuários, cadastros e configurações:** criação e alteração de usuários, locais e profissionais, e alterações de configurações;
- **Atendimento:** emissão, chamada, encaminhamento e mudança de status de senhas, e encerramento de pendentes;
- **Agenda:** criação, alteração, mudança de status e check-in de agendamentos (só ids, datas e profissional);
- **Sistema:** início do servidor, backups, anonimização (LGPD), emissão de certificado, exportação e verificação da auditoria.

**Não são registrados dados de pacientes** (nome, telefone, documento, observações). Os registros são apagados após 2 anos.

O administrador consulta em *Auditoria*, com filtros por período (atalhos: hoje, 7 e 30 dias), categoria, usuário (ou "sistema") e busca livre, um resumo (total, logins, falhas, bloqueios e ações administrativas), paginação e **exportação CSV** (compatível com o Excel, com proteção contra fórmulas).

**À prova de adulteração:** cada registro guarda o SHA-256 do registro anterior (cadeia de hashes). Alterar ou apagar um registro direto no banco quebra a cadeia, e o botão **Verificar integridade** aponta o primeiro registro afetado. A limpeza automática de registros antigos não quebra a verificação.

### 2.6 Privacidade e LGPD

Veja [PRIVACIDADE-LGPD.md](PRIVACIDADE-LGPD.md): anonimização automática por prazo, nome abreviado na TV e opção "apenas campainha".

### 2.7 Disponibilidade e backup

- **Backup automático diário** do banco (`VACUUM INTO`, cópia íntegra mesmo com o sistema em uso) em `dados/backups`, mantendo os últimos **14** dias (variável `SSC_BACKUP_DIAS`; pasta alternativa em `SSC_BACKUP_DIR`).
- **Backups feitos pelo painel** (manual, antes da restauração, antes da atualização e enviados) saem automaticamente quando passam do **prazo de retenção** da LGPD, e podem ser apagados no painel (com a senha do administrador).
- **Diagnóstico para o suporte:** o arquivo de *Configurações › Diagnóstico para o suporte* (só administrador, registrado na auditoria) leva versões, portas, certificados, disco, backups, programas de impressão e as últimas linhas do log. Não leva senhas, tokens, chaves, o conteúdo das configurações nem dados de pacientes.
- **Cópia fora do servidor cifrada:** em *Configurações › Backups*, a cópia para o pen drive ou a pasta da rede pode ser **protegida com senha** (AES-256-GCM, chave derivada da senha com scrypt). O servidor guarda só a chave derivada, para cifrar as cópias de cada dia; em outro computador, a cópia volta por **Enviar um backup**, com a senha dela. Sem a senha, a cópia não abre: guarde-a fora do servidor.
- O serviço reinicia sozinho em caso de falha: serviço do Windows (5 s, 15 s e 60 s) e `Restart=always` no systemd.

### 2.8 Instalação e sistema operacional

| | Windows | Linux |
|---|---|---|
| Node.js | Embutido, versão LTS, SHA-256 conferido ao gerar o pacote | Embutido no `.run`, SHA-256 conferido |
| Instalador | `SSC-Instalador-Windows-<versão>-<edição>.exe` (NSIS), com desinstalador em *Aplicativos instalados* | `SSC-Linux-<arq>-<versão>-<edição>.run`, com `/opt/ssc/desinstalar.sh` |
| Execução | Serviço do Windows **SSC** (WinSW 2.12.0, SHA-256 fixado no empacotador) como LocalSystem, início automático e reinício em caso de falha | Usuário de sistema `ssc`, sem login |
| Pasta de dados | `C:\SSC\dados`: só SYSTEM e Administradores (herança removida) | `/var/lib/ssc`: dono `ssc`, permissão `700`, arquivos `600` |
| Isolamento | — | `NoNewPrivileges`, `ProtectSystem=strict` (só a pasta de dados é gravável), `ProtectHome`, `PrivateTmp`, `PrivateDevices`, `UMask=0077` e famílias de rede restritas |
| Pasta do programa | `C:\SSC`: só SYSTEM e Administradores gravam; os demais usuários apenas leem. Até a v2.5.0 a pasta herdava as permissões de `C:\` e qualquer usuário local podia trocar os arquivos executados pelo serviço: **atualize** | `/opt/ssc`: só o root grava |
| Firewall | Regra só para as portas do SSC (3000 e 3443) e só para a sub-rede local | Abre as portas no `ufw` ou `firewalld` |

### 2.9 HTTPS e app instalável (PWA)

**HTTPS automático** (padrão nos instaladores, `SSC_HTTPS=auto`): na primeira execução o servidor cria uma **autoridade certificadora própria da clínica** (RSA 2048, 10 anos) e um certificado do servidor (397 dias) válido para o nome do computador, `localhost` e todos os IPs da máquina. As chaves ficam em `dados/https` com permissão restrita. O certificado é renovado sozinho quando faltam 30 dias ou quando o IP do computador muda.

- **HTTP** continua na porta **3000** (TVs e totens antigos seguem funcionando);
- **HTTPS** na porta **3443** (`SSC_PORTA_HTTPS`). Sem HSTS nesse modo, para não quebrar os aparelhos que usam HTTP;
- cada aparelho **confia uma vez** no certificado da clínica pela página `http://IP:3000/certificado` (download `.crt`/`.pem`, impressão digital SHA-256 e passo a passo para Windows, Android, iPhone/Mac e Linux). No computador servidor Windows, o instalador já faz isso.

Com o HTTPS confiável, o painel, a TV e o totem podem ser **instalados como aplicativo** (PWA): ícone próprio, janela sem barra de endereço (TV e totem em tela cheia) e página de aviso quando o servidor está fora do ar. O *service worker* só guarda os arquivos das telas: **nunca** guarda respostas da API, dados de pacientes nem o certificado.

**Programa de impressão e app do tablet** (a partir da 2.42): no primeiro contato, o programa do computador do totem e o app SSC Totem baixam o certificado da autoridade da clínica, conferem a impressão digital e o **fixam**. Dali em diante falam com a API do servidor só por HTTPS e só com quem apresenta um certificado assinado por essa autoridade, sem nunca voltar ao HTTP. O segredo de cada aparelho não passa mais aberto pela rede, e um aparelho que diga ser o SSC não é aceito. Na busca pela rede, um endereço só conta se responder com o certificado fixado. Em *Configurações › Impressoras do totem*, cada computador e tablet aparece com **conexão segura** ou **sem criptografia** (programa ou app anterior à 2.42). Ao lado de cada tablet aparece também um **código de verificação**, que precisa ser igual ao das configurações do app: um código diferente indica que outro aparelho se pôs no meio no primeiro contato. Para ligar a outro servidor (outra autoridade): no computador, desinstale e instale o programa de novo; no tablet, digite o endereço do servidor novo nas configurações do app. A tela do totem no app continua em HTTP: é pública e não leva segredo.

**PIN das configurações do app** (a partir da 2.51): os 5 toques no canto que abrem as configurações do app são fáceis de descobrir olhando alguém usar, e nelas dá para trocar o servidor do tablet. Defina um PIN de 4 a 8 algarismos nas próprias configurações: o app guarda só o resumo dele (PBKDF2 com sal), e 5 erros seguidos travam por 1 minuto, com o dobro a cada nova série (até 15 minutos). Quem esquecer o PIN apaga os dados do app nas configurações do Android e aprova o tablet de novo no painel.

**Certificado próprio** (opcional): para usar um certificado de uma autoridade interna ou do `mkcert`, defina `SSC_TLS_CERT` e `SSC_TLS_KEY` (PEM). Nesse modo o servidor usa só HTTPS, com HSTS.

### 2.10 Ciclo de desenvolvimento

- `npm audit` em toda alteração e semanalmente (GitHub Actions); o Dependabot propõe atualizações de dependências.
- Pacotes de instalação gerados de forma reproduzível por `npm run empacotar`, que também gera o `THIRD-PARTY-NOTICES.txt`.
- **Assinatura própria das versões**: cada versão publicada traz o SHA-256 de cada pacote num manifesto assinado (Ed25519) com a chave das versões, guardada fora do GitHub. O "Atualizar agora" só instala o que confere com a chave pública embutida no SSC: quem tomasse a conta do GitHub não conseguiria mandar um instalador às clínicas.
- **Atualização com volta**: antes de instalar, o servidor guarda um backup do banco. A versão nova é montada ao lado da atual e só a substitui depois de responder; se não responder, a anterior volta sozinha (registro em `C:\SSC\instalacao.log`). As migrações do banco rodam numa transação só, sem ficar pela metade.
- Instalador do Windows pronto para **assinatura digital** Authenticode (SHA-256, carimbo de tempo) do instalador, do desinstalador e do serviço, com chave em arquivo `.pfx` ou em serviço de nuvem (HSM). Ferramentas de compilação conferidas por SHA-256: Node.js, WinSW e jsign.

## 3. Responsabilidades da clínica (lista de verificação)

- [ ] Trocar a senha inicial (o sistema obriga no primeiro acesso).
- [ ] Criar **um usuário por pessoa**, sem compartilhar logins, com o perfil mínimo necessário.
- [ ] **Desativar** o usuário de quem sair da equipe no mesmo dia.
- [ ] Manter o servidor com **IP fixo**, **sistema operacional atualizado** e antivírus.
- [ ] **Não expor** a porta do SSC à internet. Separar a rede de visitantes da rede da clínica.
- [ ] **Guardar backups fora do servidor** regularmente (*Configurações › Backups › Baixar*, para um HD externo ou a nuvem da clínica) e testar a restauração.
- [ ] Definir o **prazo de retenção** em *Configurações › Privacidade*.
- [ ] Bloquear a tela dos computadores do painel quando ficarem sem uso.
- [ ] Consultar a **Auditoria** periodicamente (tentativas de login que falharam e bloqueios).
- [ ] Instalar as **atualizações** do SSC quando forem disponibilizadas: o painel avisa o administrador quando sai uma versão nova (*Configurações › Atualizações*; a consulta ao GitHub pode ser desligada).

## 4. Restaurar um backup

**Pelo painel (recomendado):** em *Configurações › Backups*, o administrador clica em **Restaurar** no backup desejado e confirma a própria senha. Um backup guardado fora do servidor entra pela opção **Enviar um backup**: o SSC confere se é um banco do SSC íntegro, com administrador, e o coloca na lista. Antes de restaurar, o SSC guarda os dados de agora como um backup **Antes da restauração** (para desfazer, restaure esse). Depois, todos os computadores precisam entrar de novo: quem restaurou continua com a própria senha (mesmo que o backup seja de antes dela), e os outros usuários voltam às senhas da época do backup. Tudo fica registrado na auditoria.

**O que volta:** os backups a partir da versão 2.45 levam dentro, além do banco, os logos, as imagens e vídeos da TV e o certificado da autoridade da clínica (com a chave dela). Ao restaurar, eles voltam para a pasta de dados, e o servidor emite o próprio certificado de novo por essa autoridade. Backups anteriores trazem só o banco.

### 4.1 O servidor queimou: restaurar num computador novo

1. Instale o SSC no computador novo, com o mesmo instalador (ou um mais novo). Se o computador novo ficar com o **mesmo IP** do antigo, as TVs, os totens e os tablets o acham sem mudar nada; senão, ajuste o endereço neles.
2. Entre no painel com a senha inicial do computador novo e defina a senha do administrador.
3. Traga o backup:
   - **Do pen drive ou da pasta da rede da cópia:** em *Configurações › Backups*, escolha a mesma pasta da cópia. Os backups dela aparecem na lista; clique em **Trazer para o servidor** no mais recente.
   - **De um arquivo baixado:** use **Enviar um backup** (a cópia protegida pede a senha dela).
4. Clique em **Restaurar** nele e confirme a sua senha. Os dados, os logos, a mídia da TV e o certificado da clínica voltam.
5. Todos entram de novo, com as senhas de antes (quem restaurou continua com a de agora).

Como a autoridade certificadora é a mesma, as TVs, os tablets e o programa de impressão do totem continuam confiando no servidor, sem instalar o certificado de novo. Os computadores do totem e os tablets aparecem já aprovados.

**À mão** (se o painel não abrir):

1. Pare o SSC.
   - **Windows:** `C:\SSC\ssc-servico.exe stop` (prompt como administrador).
   - **Linux:** `sudo systemctl stop ssc`.
2. Na pasta de dados, renomeie `ssc.db` para `ssc.db.antigo` e apague `ssc.db-wal` e `ssc.db-shm`, se existirem.
3. Copie o backup desejado (`backups/ssc-AAAA-MM-DD.db`) para a pasta de dados com o nome `ssc.db`.
4. Inicie o SSC de novo. Na partida, os logos, a mídia da TV e o certificado guardados no backup voltam para a pasta de dados.
   - **Windows:** `C:\SSC\ssc-servico.exe start` (ou *Serviços* › **SSC - Sistema de Senhas** › Iniciar).
   - **Linux:** `sudo systemctl start ssc`.

## 5. Limitações conhecidas

- O token de sessão fica no armazenamento local do navegador. A CSP restritiva e o escape de todo conteúdo reduzem o risco de roubo por XSS. Em computadores compartilhados, use **Sair** ao terminar.
- A TV e o totem não têm login, por desenho. Qualquer aparelho da rede local consegue ver as chamadas e emitir senhas da recepção. Por isso o servidor não deve ficar acessível fora da rede da clínica.
- Aparelhos que usam o endereço HTTP (porta 3000) trafegam sem criptografia. Use o endereço HTTPS (porta 3443) depois de instalar o certificado da clínica.
- O pareamento do programa de impressão e do app confia no primeiro contato. Antes de aprovar um computador ou tablet no painel, confira o IP dele e, no tablet, o código de verificação. Defina também o PIN das configurações do app.
- A chave da autoridade certificadora da clínica fica no servidor (`dados/https/ac.key`) e, desde a 2.45, também dentro de cada backup, para que um computador novo continue sendo aceito pelos aparelhos. Quem obtiver esse arquivo ou um backup pode emitir certificados aceitos pelos aparelhos da clínica: proteja o servidor e os backups, e use senha na cópia que sai do servidor.
