/** Сообщает раннеру результат, когда браузер действительно завершил сценарий. */
export async function reportBrowserResult(error?: unknown): Promise<void> {
  const params = new URLSearchParams();
  if (error !== undefined) params.set('failure', error instanceof Error ? error.message : String(error));
  await fetch('/__browser-test-result?' + params);
}
