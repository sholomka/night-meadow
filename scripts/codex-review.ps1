# Запускает Codex как ревьюера только на чтение по задаче docs/tasks/review-architecture.md.
# Итоговый текст ревью сохраняется в .agent-logs/codex-review.md (папка не попадает в git).
# Ревью агента — это гипотезы: каждую находку проверяйте по коду, прежде чем чинить.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path $PSScriptRoot -Parent
$logs = Join-Path $root '.agent-logs'
New-Item -ItemType Directory -Force $logs | Out-Null
$prompt = 'Do the read-only task described in docs/tasks/review-architecture.md. First read AGENTS.md and that task file (UTF-8, Russian), then read every file under src/ and tests/. Do NOT modify, create or delete any files and do not run git commands that change anything. Your final message must be only the review itself, in Russian Markdown, following the sections listed in the task file, with file paths and line numbers for each finding.'
codex exec --approve-for-me -C $root -o (Join-Path $logs 'codex-review.md') $prompt 2>&1 |
  Tee-Object -FilePath (Join-Path $logs 'codex-review.log')
