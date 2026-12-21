# UT-REL-05: dados para validar o isolamento dos relatórios do Cliente Master

Origem: issue 905 (retorno da 865). O Cliente Master só via Carga de Trabalho, sem apontamentos, e não havia horas próprias para comparar.

## Dados a criar (Admin ou Atendente, no ambiente da issue 733)

Use minutos diferentes em cada empresa, para um total errado nunca coincidir com o certo. Todos no mesmo mês corrente e lançados pelo mesmo atendente, para a diferença vir só da empresa.

| Chamado (solicitante) | Empresa | Apontamento | Minutos |
|---|---|---|---|
| UAT-REL-A1 (Cliente UAT) | Cliente UAT | 09:00 às 10:00 | 60 |
| UAT-REL-A2 (Cliente UAT) | Cliente UAT | 10:00 às 10:30 | 30 |
| UAT-REL-B1 (Cliente Outro UAT) | Cliente Outro UAT | 09:00 às 11:15 | 135 |
| UAT-REL-B2 (Cliente Outro UAT) | Cliente Outro UAT | 13:00 às 14:45 | 105 |

Se o contrato do cliente gerar valor, repita o mesmo padrão: a Carga e o Faturamento da empresa A somam 90 min e os da empresa B somam 240 min.

## Conferência (Master UAT, ligado à Cliente UAT)

- **Carga de Trabalho:** uma linha por atendente, total de **90 min** (1h30). Se aparecer 330 min, 135 ou 105, o filtro por empresa falhou.
- **Faturamento** (se o grupo permitir): só a linha de Cliente UAT, 90 min. Nenhuma linha de Cliente Outro UAT.
- **Demais abas visíveis ao Master:** nenhum chamado, atendente ou valor que só exista nos chamados UAT-REL-B1 e B2.
- **Repita como Cliente Outro UAT** (outro Master, se existir): total de 240 min.

## Cobertura automatizada

`reports.service.spec.ts` (`getWorkload`) e `reports.billing.spec.ts` fixam o filtro por empresa do Cliente Master. O relatório comercial recusa o Master antes de ler contratos.
