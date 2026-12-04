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
| Senha inicial | O primeiro acesso com `admin` / `admin123` **obriga** a criar uma senha nova. Instalações antigas que ainda usam essa senha também são obrigadas na próxima entrada |
| Senha definida por outra pessoa | Quando um gerente ou administrador cria um usuário ou redefine uma senha, o usuário é obrigado a criar a própria senha no primeiro acesso |
| Força bruta | Por usuário e endereço: 5 erros bloqueiam por 1 minuto. O bloqueio dobra a cada repetição, até 30 minutos. Por endereço: 20 erros em 15 minutos bloqueiam por 15 minutos |
| Enumeração de usuários | O login leva o mesmo tempo para usuário inexistente e senha errada, e a mensagem é a mesma nos dois casos |

### 2.2 Sessões

- Token aleatório de 256 bits (`crypto.randomBytes(32)`), enviado no cabeçalho `Authorization: Bearer`. Por isso não há risco de CSRF.
- Validade de **7 dias**. Sessões vencidas são apagadas automaticamente.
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
- **Erros internos:** mostram só "Erro interno do servidor". Os detalhes vão para o log do servidor.
- **Tempo real:** o Socket.IO só envia avisos de atualização e as chamadas públicas da TV.

### 2.5 Auditoria

Ficam registrados com data, hora, usuário e endereço:
- entradas e saídas do sistema;
- tentativas de login que falharam e bloqueios;
- trocas de senha;
- criação e alteração de usuários, locais e profissionais;
- alterações de configurações;
- encerramento de senhas pendentes.

**Não são registrados dados de pacientes.** O administrador consulta em *Auditoria*. Os registros são apagados após 2 anos.

### 2.6 Privacidade e LGPD

Veja [PRIVACIDADE-LGPD.md](PRIVACIDADE-LGPD.md): anonimização automática por prazo, nome abreviado na TV e opção "apenas campainha".

### 2.7 Disponibilidade e backup

- **Backup automático diário** do banco (`VACUUM INTO`, cópia íntegra mesmo com o sistema em uso) em `dados/backups`, mantendo os últimos **14** dias (variável `SSC_BACKUP_DIAS`; pasta alternativa em `SSC_BACKUP_DIR`).
- O serviço reinicia sozinho em caso de falha: tarefa do Windows e `Restart=always` no systemd.

### 2.8 Instalação e sistema operacional

| | Windows | Linux |
|---|---|---|
| Node.js | Embutido, versão LTS, SHA-256 conferido ao gerar o pacote | Embutido no `.run`, SHA-256 conferido |
| Execução | Tarefa do Agendador como SYSTEM | Usuário de sistema `ssc`, sem login |
| Pasta de dados | `C:\SSC\dados`: só SYSTEM e Administradores (herança removida) | `/var/lib/ssc`: dono `ssc`, permissão `700`, arquivos `600` |
| Isolamento | — | `NoNewPrivileges`, `ProtectSystem=strict` (só a pasta de dados é gravável), `ProtectHome`, `PrivateTmp`, `PrivateDevices`, `UMask=0077` e famílias de rede restritas |
| Firewall | Regra só para a porta do SSC | Abre a porta no `ufw` ou `firewalld` |

### 2.9 HTTPS (opcional)

Por padrão o SSC usa HTTP na rede local. Para criptografar o tráfego (recomendado se a rede tiver Wi-Fi compartilhado ou de visitantes), defina:

| Variável | Valor |
|---|---|
| `SSC_TLS_CERT` | caminho do certificado (PEM) |
| `SSC_TLS_KEY` | caminho da chave privada (PEM) |

O servidor passa a usar HTTPS, com HSTS. Use um certificado confiável pelos computadores da clínica, por exemplo de uma autoridade interna ou do `mkcert`.

### 2.10 Ciclo de desenvolvimento

- `npm audit` em toda alteração e semanalmente (GitHub Actions); o Dependabot propõe atualizações de dependências.
- Pacotes de instalação gerados de forma reproduzível por `npm run empacotar`, que também gera o `THIRD-PARTY-NOTICES.txt`.

## 3. Responsabilidades da clínica (lista de verificação)

- [ ] Trocar a senha inicial (o sistema obriga no primeiro acesso).
- [ ] Criar **um usuário por pessoa**, sem compartilhar logins, com o perfil mínimo necessário.
- [ ] **Desativar** o usuário de quem sair da equipe no mesmo dia.
- [ ] Manter o servidor com **IP fixo**, **sistema operacional atualizado** e antivírus.
- [ ] **Não expor** a porta do SSC à internet. Separar a rede de visitantes da rede da clínica.
- [ ] **Copiar os backups** (`dados/backups`) para fora do servidor regularmente (HD externo ou nuvem da clínica) e testar a restauração.
- [ ] Definir o **prazo de retenção** em *Configurações › Privacidade*.
- [ ] Bloquear a tela dos computadores do painel quando ficarem sem uso.
- [ ] Consultar a **Auditoria** periodicamente (tentativas de login que falharam e bloqueios).
- [ ] Instalar as **atualizações** do SSC quando forem disponibilizadas.

## 4. Restaurar um backup

1. Pare o SSC.
   - **Windows:** `schtasks /End /TN SSC`.
   - **Linux:** `sudo systemctl stop ssc`.
2. Na pasta de dados, renomeie `ssc.db` para `ssc.db.antigo` e apague `ssc.db-wal` e `ssc.db-shm`, se existirem.
3. Copie o backup desejado (`backups/ssc-AAAA-MM-DD.db`) para a pasta de dados com o nome `ssc.db`.
4. Inicie o SSC de novo.
   - **Windows:** `schtasks /Run /TN SSC`.
   - **Linux:** `sudo systemctl start ssc`.

## 5. Limitações conhecidas

- O token de sessão fica no armazenamento local do navegador. A CSP restritiva e o escape de todo conteúdo reduzem o risco de roubo por XSS. Em computadores compartilhados, use **Sair** ao terminar.
- A TV e o totem não têm login, por desenho. Qualquer aparelho da rede local consegue ver as chamadas e emitir senhas da recepção. Por isso o servidor não deve ficar acessível fora da rede da clínica.
- Sem HTTPS configurado, o tráfego na rede local não é criptografado.
