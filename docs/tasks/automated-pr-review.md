# Автоматическое ревью PR

Workflow Agent review проверяет новые и обновлённые PR в `main`. Он читает diff через GitHub и отправляет первые 24 000 символов в Google Gemini API. Результат появляется в Summary запуска. Workflow выполняет скрипт из доверенной ветки. Код из проверяемого PR передаётся модели как текст.

Для подключения в GitHub Actions Secrets нужен секрет `GEMINI_API_KEY`. При его отсутствии Summary объясняет пропуск. Для ручной проверки на вкладке Actions выбрать Agent review, нажать Run workflow и указать номер PR. При наличии ключа результат Gemini появится в Summary.
