# Запускает Gemini CLI как ревьюера только на чтение (в режиме -p инструменты записи не одобряются сами).
# Результат: .agent-logs/gemini-review.md (папка не попадает в git).
#
# Уроки первого запуска:
#   - Модель задаём явно (-Model): автовыбор может уйти на Pro, а у неё на бесплатном тарифе лимит 0.
#   - На бесплатном тарифе Flash ~20 запросов в день, и неудачные повторы тоже тратят квоту.
#     Агент читает каждый файл отдельным запросом, поэтому ревью всего проекта в лимит не укладывается.
#   - Ошибка "fetch failed": Node.js сначала пробует сломанный IPv6-маршрут. ipv4first действует
#     только на процесс этого скрипта.
param([string]$Model = 'gemini-3.5-flash')
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$env:NODE_OPTIONS = '--dns-result-order=ipv4first'
$root = Split-Path $PSScriptRoot -Parent
$logs = Join-Path $root '.agent-logs'
New-Item -ItemType Directory -Force $logs | Out-Null
Set-Location $root
$prompt = 'Do the read-only task described in docs/tasks/review-architecture.md. First read AGENTS.md and that task file (UTF-8, Russian), then read every file under src/ and tests/. Do not modify any files. Output only the review itself, in Russian Markdown, following the sections listed in the task file.'
gemini -m $Model -p $prompt 2>&1 | Tee-Object -FilePath (Join-Path $logs 'gemini-review.md')
