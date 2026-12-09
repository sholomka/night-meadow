# Скрипты запуска агентов

Запускают агентов **без участия человека** на задачах из `docs/tasks/`. Работают из любой папки:
пути считаются от корня репозитория. Логи и ответы агентов пишутся в `.agent-logs/` (не в git).

| Скрипт | Что делает |
|---|---|
| `codex-task.ps1 -Task docs/tasks/<файл>.md [-Dir <папка>]` | Codex выполняет задачу и правит код в `-Dir` (обычно отдельный worktree), без коммита |
| `codex-review.ps1` | Codex делает ревью архитектуры только на чтение, итог — `.agent-logs/codex-review.md` |
| `gemini-review.ps1 [-Model <модель>]` | То же через Gemini CLI, модель Flash по умолчанию |

Пример параллельной работы: отдельный worktree и Codex в нём.

```powershell
git worktree add ..\nm-ghost -b feat/ghost-enemy
.\scripts\codex-task.ps1 -Task docs/tasks/ghost-enemy.md -Dir ..\nm-ghost
```

Нужны: Node.js, `npm install -g @openai/codex @google/gemini-cli`, вход в Codex (`codex login`)
и переменная окружения `GEMINI_API_KEY` для Gemini. Ключи не хранятся в репозитории.
