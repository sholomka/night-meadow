/** UI-помощники кампании: чистые функции без DOM, их легко проверить тестом. */

export interface Choice<T extends string> { id: T; name: string; description: string }
export interface ChoiceView<T extends string> extends Choice<T> { locked: boolean; selected: boolean }

/** Список выбора с пометками «закрыто» и «выбрано». */
export function choiceViews<T extends string>(
  items: readonly Choice<T>[], selected: T, isUnlocked: (id: T) => boolean,
): ChoiceView<T>[] {
  return items.map((c) => ({ ...c, locked: !isUnlocked(c.id), selected: c.id === selected }));
}

/** Если выбранное закрыто (или пропало), возвращает первое открытое, иначе первое. */
export function validSelection<T extends string>(
  items: readonly Choice<T>[], selected: T | null | undefined, isUnlocked: (id: T) => boolean,
): T {
  if (selected && items.some((c) => c.id === selected) && isUnlocked(selected)) return selected;
  return (items.find((c) => isUnlocked(c.id)) ?? items[0]!).id;
}

/** Что открылось между двумя состояниями прогресса: id, которых раньше не было открыто. */
export function newlyUnlocked<T extends string>(
  items: readonly Choice<T>[], before: (id: T) => boolean, after: (id: T) => boolean,
): Choice<T>[] {
  return items.filter((c) => !before(c.id) && after(c.id));
}
