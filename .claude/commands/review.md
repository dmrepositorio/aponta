---
description: Conduct a five-axis code review — correctness, readability, architecture, security, performance
disable-model-invocation: true
---

> **Contexto Aponta.** No Aponta a revisão é independente (`dm_qualidade`): diff exato de todos os commits, reprodução dos testes, auditoria do TDD, typecheck e build. Publique o parecer como comentário no PR, com resultado inequívoco (aprovado, rejeitado ou bloqueado) e o SHA de 40 caracteres revisado. O QA nunca corrige o próprio achado. A rejeição devolve a entrega a `desenvolvimento` no máximo 1 vez: se já existe um parecer REJEITADO seu neste PR, não devolva de novo; registre o diagnóstico, mova para `blocked` e peça a decisão do humano no card.

Invoke the code-review-and-quality skill.

Review the current changes (staged or recent commits) across all five axes:

1. **Correctness** — Does it match the spec? Edge cases handled? Tests adequate?
2. **Readability** — Clear names? Straightforward logic? Well-organized?
3. **Architecture** — Follows existing patterns? Clean boundaries? Right abstraction level?
4. **Security** — Input validated? Secrets safe? Auth checked? (Use security-and-hardening skill)
5. **Performance** — No N+1 queries? No unbounded ops? (Use performance-optimization skill)

Categorize findings as Critical, Required, Optional, or Nit.
Output a structured review with specific file:line references and fix recommendations.
