/** Кодируем локальную календарную дату числом YYYYMMDD для генератора. */
export function dailyChallenge(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return { date: `${year}-${month}-${day}`, seed: Number(year + month + day) };
}
