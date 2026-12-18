# Política de segurança

## Versões com correções de segurança

| Versão | Recebe correções |
|---|---|
| A versão atual (a mais recente em [Releases](https://github.com/Ep3rii/SSC/releases/latest)) | Sim |
| A versão anterior (o mesmo número do meio menos um, ex.: 2.46 quando a atual é 2.47) | Só falhas críticas, por 90 dias depois da versão atual |
| Anteriores | Não. Atualize para a versão atual |

A edição AT atualiza com um clique em *Configurações › Atualizações*; na MN, rode o instalador da versão atual por cima.

## Como relatar uma vulnerabilidade

**Não abra uma issue pública.** Fale diretamente com o mantenedor pelo GitHub ([@Ep3rii](https://github.com/Ep3rii)), começando a mensagem com `SSC - segurança`, e inclua:

- a versão do SSC (aparece em *Configurações* e no nome do instalador);
- o passo a passo para reproduzir e o impacto esperado (ex.: acesso sem login, vazamento de dados de pacientes);
- se possível, uma prova de conceito. **Não use dados reais de pacientes.**

Prazos:

| Etapa | Prazo |
|---|---|
| Confirmação de recebimento | Até 3 dias úteis |
| Avaliação inicial e classificação | Até 10 dias úteis |
| Correção de falha **crítica** ou **alta** | Até 30 dias, com versão de correção e aviso aos clientes |
| Correção das demais | Na próxima versão |

Pedimos que a vulnerabilidade não seja divulgada antes da correção estar disponível aos clientes. Quem relatar de boa-fé, sem acessar dados de terceiros nem prejudicar o funcionamento de clínicas, não será alvo de medidas legais.

### Fora do escopo

- Problemas que exigem acesso de administrador ao Servidor ou à máquina do cliente.
- Ataques a redes ou computadores do cliente que não envolvam o SSC.
- Tráfego sem criptografia em aparelhos que usam o endereço HTTP (porta 3000) em vez do HTTPS (porta 3443), como a tela pública do totem e da TV.
- Engenharia social e ataques físicos.

## Resumo das proteções

O SSC funciona **só na rede local da clínica**, e os dados ficam no computador servidor da própria clínica. O resumo abaixo detalha as proteções. A descrição completa, com a lista do que cabe à clínica fazer, está em [docs/SEGURANCA.md](docs/SEGURANCA.md).

- **Senhas:**
  - guardadas com *scrypt* e salt aleatório, nunca em texto;
  - política mínima: 8 caracteres, com letras e números, sem senhas óbvias, sem o nome nem o usuário da pessoa.
- **Troca obrigatória de senha:** no primeiro acesso com a senha inicial e sempre que outra pessoa definir a senha.
- **Sessões:**
  - token aleatório de 256 bits, guardado só enquanto o navegador estiver aberto e válido por no máximo 12 horas; o banco guarda só o hash dele;
  - bloqueio da tela e fim da sessão após inatividade (padrão 15 min, configurável), aplicado também pelo servidor;
  - logout encerra a sessão, e trocar a senha encerra as sessões dos outros computadores.
- **Contra tentativas de adivinhar senhas:**
  - bloqueio progressivo por usuário e por endereço, e por conta (de qualquer computador);
  - o tempo de resposta não revela se o usuário existe.
- **Perfis:** atendente, gerente e administrador, verificados pelo servidor em cada operação.
- **Cabeçalhos de segurança:** CSP sem scripts embutidos, proteção contra *clickjacking*, `nosniff`, sem `Referer` e API fora do cache.
- **Auditoria:** acessos, tentativas falhas, ações administrativas, atendimento, agenda e eventos do sistema, sem dados de pacientes, guardada por 2 anos, com filtros, exportação CSV e **cadeia de hashes SHA-256** que denuncia adulteração.
- **LGPD:** anonimização automática de nomes e contatos de pacientes após o prazo escolhido pela clínica (padrão: 1 ano). A TV mostra o nome abreviado por padrão.
- **Backups:** diários, mantendo os últimos 14 dias, completos (com os logos, a mídia da TV e o certificado da clínica), com prazo de retenção da LGPD e cópia para fora do servidor que pode ser cifrada com senha (AES-256). Restaurar ou excluir pede a senha do administrador.
- **HTTPS automático** com autoridade certificadora própria da clínica (porta 3443), página de instalação do certificado e app instalável (PWA). Também aceita um certificado próprio.
- **Senha inicial aleatória** por instalação, mostrada só no servidor (fim da instalação e `PRIMEIRO-ACESSO.txt`), com troca obrigatória.
- **Atualizações:** cada versão traz um manifesto com o SHA-256 de cada pacote, assinado com a chave das versões do SSC; o **Atualizar agora** só instala o que confere, guarda um backup antes e volta sozinho à versão anterior se a nova não subir.
- **Programa de impressão e app do tablet:** falam com o servidor só por HTTPS, com o certificado da clínica fixado no primeiro contato. As configurações do app podem ser protegidas por um PIN (guardado só como resumo PBKDF2 com sal; 5 erros seguidos travam por 1 minuto, e cada nova série pelo dobro).
- **Instaladores:**
  - o Node.js embutido tem versão fixa e o SHA-256 conferido;
  - no Windows, a pasta de dados fica restrita ao sistema e aos administradores;
  - no Linux, o serviço roda com usuário próprio, sem privilégios e com o sistema de arquivos protegido.
- **Dependências:** verificadas com `npm audit` e atualizadas pelo Dependabot.
