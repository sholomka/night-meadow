# Запускает Codex без участия человека на задаче из docs/tasks.
# Пример: .\scripts\codex-task.ps1 -Task docs/tasks/ghost-enemy.md -Dir ..\nm-ghost
#   -Dir: папка, где Codex будет править код (обычно отдельный git worktree). По умолчанию — корень репозитория.
# --approve-for-me: запросы на разрешение решает автоматический ревьюер Codex, а не человек.
# Codex не коммитит: изменения остаются в рабочей папке, коммит и PR делает человек или ведущая сессия.
param(
  [Parameter(Mandatory = $true)][string]$Task,
  [string]$Dir = (Split-Path $PSScriptRoot -Parent)
)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path $PSScriptRoot -Parent
$logs = Join-Path $root '.agent-logs'
New-Item -ItemType Directory -Force $logs | Out-Null
$name = [IO.Path]::GetFileNameWithoutExtension($Task)
# Промпт на английском: в Windows PowerShell 5.1 русский текст в аргументах может испортиться.
$prompt = "Do the task described in $Task. First read AGENTS.md and the task file (both are UTF-8, in Russian). Verify with ``npm run check`` and ``npm run build``. Do not git commit or push: leave the changes in the working folder. Finish with a short summary in Russian of what you changed and which tests you added."
codex exec --approve-for-me -C (Resolve-Path $Dir) $prompt 2>&1 | Tee-Object -FilePath (Join-Path $logs "codex-$name.log")
