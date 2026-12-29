# Estimativas técnicas em produção

A [especificação #1059](../specs/GH-1059.md) define previsão, prazo, consumo, avisos e liberação. A chave `technical-estimates` controla a API, a interface e o executor de avisos. O padrão no código permanece desligado.

## Antes de ativar

1. Confirme autorização do responsável, versão em produção e valores de `GET /api/feature-flags`. Registre apenas o estado da chave, sem expor o arquivo de ambiente.
2. Verifique a migração `20261229120000_technical_reminders` na versão publicada. O corte de avisos é a criação da política na instalação. Agendas criadas desde esse marco podem ser elegíveis ao ligar a chave, inclusive se criadas antes da ativação.
3. Execute em banco descartável o teste abaixo. Confira a previsão inicial pelo consultor, revisão pelo gestor autorizado, somas simultâneas, excedente, prazos, avisos e aprovação ou recusa de lançamentos atrasados.

```sh
FEATURE_TECHNICAL_ESTIMATES=true bash scripts/e2e_isolated.sh technical-estimate technical-consumption technical-release technical-journey technical-deadline technical-reminders --workers=1 --retries=0
```

## Ativação e validação

Defina uma única entrada `FEATURE_TECHNICAL_ESTIMATES=true` no arquivo de ambiente da API de produção, fora do Git. Preserve as outras chaves e permissões do arquivo. Aplique pelo [CD automático após a fila](../RELEASE.md). A edição do arquivo sozinha não atualiza os processos em execução.

Confira o sucesso do CD, HTTP 200 em `/api/health`, o mesmo commit em `/api/version` e `/version.json` e o booleano `true` para `technical-estimates` em `/api/feature-flags`. Compare as demais chaves com a leitura anterior. Recarregue o chamado com um perfil interno autorizado para consultar a aba Apontamentos. Não crie dados de teste em produção.

## Reversão

Em caso de falha, defina a variável como `false` e publique pelo mesmo fluxo. Confirme a saúde e o valor efetivo `false`. Preserve estimativas, apontamentos e trilhas de auditoria. Desligar a chave não desfaz avisos enviados nem restaura prazos já gravados. Confira pendências com o gestor antes de reativar.
