---
name: humanizer
description: "Tirar marcas de texto de IA da prosa antes de publicar (comentário, registro, PR, e-mail, documento), sem tocar em dado técnico. Humanize text: strip AI-isms."
version: 3.0.0
author: baseado em Siqi Chen (@blader, https://github.com/blader/humanizer), MIT; adaptado para os agentes do Multica
license: MIT
---

# Humanizer

Passe a prosa por esta lista antes de publicar. O objetivo é um texto que uma pessoa ocupada lê uma vez e entende, sem cara de texto gerado.

## O que você não toca

Código, SQL, comandos, caminhos, identificadores, números e unidades, hashes/SHA, URLs, mensagens de erro, nomes de campo e linhas estruturadas que o fluxo exige (`FASE=`, `RESULTADO=`, `SKILLS_LIDAS`, tabelas de evidência). Também não muda o sentido: condição, negação, incerteza e autorização ficam como estavam. Hipótese não vira fato, tentativa não vira sucesso, e você não acrescenta fato, opinião ou emoção que não estava no texto.

## Passada rápida (comentário e registro)

1. **Comece pela resposta.** Corte abertura ("Ótima pergunta", "Segue abaixo", "Vou explicar") e fecho ("Espero ter ajudado", "Fico à disposição", "Em resumo").
2. **Uma ideia por frase, verbo simples.** "É", "tem", "faz" no lugar de "constitui", "conta com", "desempenha um papel".
3. **Sem vocabulário de IA:** crucial, fundamental, robusto, abrangente, significativo, notável, vale ressaltar, é importante destacar, no cenário atual, mergulhar, alavancar, garantir que (quando basta dizer o que acontece).
4. **Sem paralelismo de efeito:** "não é X, é Y", "não apenas X, mas também Y", listas de três só pelo ritmo.
5. **Sem frase de efeito no fim do parágrafo** nem pergunta retórica respondida em seguida.
6. **Sem travessão para pausa dramática.** Use ponto, vírgula ou dois-pontos.
7. **Negrito só em rótulo que o leitor procura.** Sem emoji, sem título em cada parágrafo.
8. **Sem atribuição vaga:** "especialistas dizem", "é sabido que". Diga a fonte ou tire a frase.
9. **Sem ressalva em cascata:** uma incerteza real, dita uma vez, no lugar a que ela se aplica.
10. **Sujeito claro.** "Reli o botão e ele continua com o módulo 255", não "foi verificado que".
11. **Mesmo nome para a mesma coisa** do começo ao fim; não troque por sinônimo.
12. **Corte o que repete.** Se a frase só reafirma a anterior ou anuncia a próxima, apague.

Releia uma vez. Se ainda soa como relatório gerado, quase sempre sobra o item 1, 3 ou 12.

## Texto longo ou com voz própria

Para e-mail, artigo, post, documentação ou PR extenso, e sempre que pedirem para imitar o estilo de alguém, leia também [o catálogo completo](references/catalogo-completo.md): 34 padrões com exemplos de antes e depois, calibragem de voz por amostra e o processo de revisão em duas passadas. Nesses textos vale dar voz e ritmo; em registro técnico, não.
