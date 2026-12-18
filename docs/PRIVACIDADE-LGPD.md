# Privacidade e LGPD no SSC

Este documento ajuda a clínica (controladora dos dados) a cumprir a Lei nº 13.709/2018 (LGPD) ao usar o SSC. Ele não substitui orientação jurídica.

## 1. Papéis

| Papel | Quem | Por quê |
|---|---|---|
| **Controlador** | A clínica que usa o SSC | Decide para que e por quanto tempo os dados são usados |
| **Operador** | O fornecedor do SSC, **só quando** a clínica pede suporte com acesso aos dados | No funcionamento normal, o fornecedor não tem acesso aos dados, que ficam no servidor da clínica |
| **Encarregado (DPO)** | Indicado pela clínica | Canal com os titulares e com a ANPD |

## 2. Dados tratados

| Dado | Onde aparece | Obrigatório? | Finalidade |
|---|---|---|---|
| Nome do paciente | Senhas de consultório, agendamentos | Sim, em agendamentos e senhas de consultório | Identificar e chamar o paciente |
| Telefone e documento | Agendamentos | Não | Contato e conferência no check-in |
| Observações | Agendamentos | Não | Informação operacional |
| Datas e horários | Senhas, agendamentos | Sim | Organização do atendimento e relatórios |
| Nome e usuário da equipe | Usuários, auditoria | Sim | Controle de acesso e responsabilização |
| Endereço IP dos aparelhos | Auditoria | Sim | Segurança |

**O SSC não guarda** dados de saúde (diagnóstico, prontuário, prescrição), dados de pagamento, fotos nem biometria. **Oriente a equipe a não registrar informações de saúde no campo de observações.**

As senhas do totem (recepção) **não têm nome** de paciente.

## 3. Onde os dados ficam

- **Somente no computador servidor da clínica:**
  - Windows: `C:\SSC\dados`;
  - Linux: `/var/lib/ssc`.
- Nenhum dado é enviado ao fornecedor ou à internet. A única conexão de saída é opcional: duas vezes por dia o servidor consulta no GitHub qual é a última versão publicada do SSC (um pedido anônimo, sem dados da clínica nem de pacientes; o GitHub só vê o endereço de internet da clínica). Ela pode ser desligada em *Configurações › Atualizações*.
- Os backups automáticos ficam em `dados/backups`. A clínica deve copiá-los para um lugar seguro, com acesso restrito. A cópia automática para um pen drive ou pasta da rede pode ser **protegida com senha** (cifrada): um pen drive perdido não expõe os pacientes.
- Os backups feitos pelo painel também seguem o **prazo de retenção**: depois dele, são apagados automaticamente, junto com a anonimização do banco.

## 4. Recursos de privacidade

| Recurso | Onde configurar |
|---|---|
| **Prazo de retenção:** depois do prazo, nomes, telefones, documentos e observações de senhas e agendamentos antigos são **apagados automaticamente** (anonimização). Os números dos relatórios continuam. Opções: 90 dias, 6 meses, **1 ano (padrão)**, 2 anos, 5 anos ou nunca | *Configurações › Privacidade (LGPD) e backup* |
| **Nome na TV:** abreviado ("Maria S.", padrão), completo, oculto ou "apenas campainha" (só a senha, sem voz) | *Configurações › TV de chamadas* |
| **Voz na TV:** fala só o primeiro nome, ou nada no modo "apenas campainha" | *Configurações › TV de chamadas* |
| **Controle de acesso** por perfil e **auditoria** de acessos | *Usuários* e *Auditoria* |

A anonimização roda ao iniciar o sistema e a cada 6 horas. Ao reduzir o prazo nas Configurações, ela é aplicada na hora.

## 5. Direitos dos titulares (art. 18 da LGPD)

| Pedido do paciente | Como atender no SSC |
|---|---|
| Confirmar e acessar os dados | *Agenda* (por data) e *Senhas do dia* (busca por nome) |
| Corrigir | Editar o agendamento na *Agenda* |
| Eliminar | Desmarcar ou editar o agendamento removendo telefone, documento e observações. Os registros antigos são anonimizados pelo prazo de retenção. Para eliminar algo antes do prazo, fale com o suporte |
| Informação sobre compartilhamento | O SSC não compartilha dados com terceiros |

## 6. Incidentes de segurança

Em caso de suspeita de acesso indevido (ex.: servidor roubado, login suspeito na *Auditoria*):

1. Troque as senhas dos administradores e desative usuários desconhecidos.
2. Preserve o servidor e os registros da *Auditoria*.
3. Avalie, com o encarregado, a necessidade de comunicar a ANPD e os titulares (art. 48 da LGPD).
4. Se o problema for do SSC, comunique o fornecedor pelo canal do [SECURITY.md](../SECURITY.md).

## 7. Boas práticas para a clínica

- Informe aos pacientes, no aviso de privacidade da clínica, que nome e telefone são usados para agendamento e chamada.
- Posicione a TV de forma que o nome seja visto só pela sala de espera. Se preferir, use "Não exibir" ou "Apenas campainha".
- Revise a *Auditoria* e a lista de *Usuários* periodicamente.
