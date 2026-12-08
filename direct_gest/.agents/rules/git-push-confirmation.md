---
trigger: always_on
description: Regra absoluta exigindo confirmação explícita e mensagem/comentário do usuário antes de qualquer commit ou push para o Git/GitHub.
---

# REGRA ABSOLUTA DE GIT / GITHUB

- **NUNCA** execute `git push`, `git commit`, `git rebase`, `git merge` ou qualquer comando que envie ou altere o repositório no Git/GitHub sem **confirmação explícita** do usuário na solicitação atual.
- Mesmo que o usuário peça uma publicação indireta (como "publicar na Vercel", "testar", "deixar no ar"), **NÃO** execute `git commit` nem `git push` automaticamente: primeiro liste exatamente os arquivos alterados e peça que o usuário **confirme explicitamente** o envio e **informe o comentário/mensagem do commit** que deseja usar.
- Só execute `git commit` e `git push` após o usuário responder confirmando e fornecendo (ou aprovando) o comentário da atualização.
