/**
 * Запись ввода Daily и «призрак» лучшего забега.
 *
 * Забег детерминирован, поэтому храним только ввод каждого шага и выбранные улучшения.
 * Призрак — отдельное полноценное состояние игры: оно проигрывает журнал своим генератором
 * случайных чисел и не влияет на забег игрока.
 */
import { DAILY_STEP, REPLAY } from '../config';
import type { GameEvent, GameState, Input } from '../types';
import { chooseUpgrade } from './progression';

export interface ReplayLog {
  /** Упакованный ввод каждого шага: оси и биты кнопок. */
  steps: number[];
  /** Номера выбранных карточек по порядку: момент выбора однозначно задаёт сама симуляция. */
  choices: number[];
}

export interface ReplayGhost {
  /** Собственная симуляция призрака; его положение — `run.player`. */
  run: GameState;
  log: ReplayLog;
  nextStep: number;
  nextChoice: number;
  /** false — журнал кончился или забег призрака завершён. */
  active: boolean;
}

type Step = (state: GameState, input: Input, dt: number) => GameEvent[];

/** Порядок задаёт биты в журнале: при изменении поднимите REPLAY.version. */
const BUTTONS = ['ultimate', 'autoFire', 'interact', 'dash'] as const;
const FLAG_SPAN = 1 << BUTTONS.length;
const AXIS_SPAN = REPLAY.axisSteps * 2 + 1;
const CODE_LIMIT = AXIS_SPAN * AXIS_SPAN * FLAG_SPAN;

const packAxis = (value: number): number =>
  Math.round((Math.max(-1, Math.min(1, value)) || 0) * REPLAY.axisSteps) + REPLAY.axisSteps;

export function packInput(input: Input): number {
  const flags = BUTTONS.reduce((bits, button, i) => bits | (input[button] ? 1 << i : 0), 0);
  return (packAxis(input.moveX) * AXIS_SPAN + packAxis(input.moveY)) * FLAG_SPAN + flags;
}

export function unpackInput(code: number): Input {
  const axes = Math.floor(code / FLAG_SPAN);
  const input: Input = {
    moveX: (Math.floor(axes / AXIS_SPAN) - REPLAY.axisSteps) / REPLAY.axisSteps,
    moveY: (axes % AXIS_SPAN - REPLAY.axisSteps) / REPLAY.axisSteps,
  };
  BUTTONS.forEach((button, i) => { input[button] = (code & (1 << i)) !== 0; });
  return input;
}

export function createReplayLog(): ReplayLog {
  return { steps: [], choices: [] };
}

/**
 * Записывает ввод и возвращает его округлённую копию. Забег игрока обязан идти именно по ней,
 * иначе призрак разойдётся с оригиналом из-за округления осей.
 * Ручной прицел и заклинания не пишем: они есть только в сюжетном режиме.
 */
export function recordStep(log: ReplayLog, input: Input): Input {
  const code = packInput(input);
  // Лишний шаг сверх предела помечает журнал как непригодный для сохранения.
  if (log.steps.length <= REPLAY.maxSteps) log.steps.push(code);
  return unpackInput(code);
}

/** FNV-1a: ловит обрезанные и испорченные записи. */
function checksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}

/** Строка «версия|контрольная сумма|выборы|шаги», где шаг — `код` или `код*повторы` в base36. */
export function encodeReplay(log: ReplayLog): string | null {
  const { steps, choices } = log;
  if (steps.length === 0 || steps.length > REPLAY.maxSteps) return null;
  const tokens: string[] = [];
  for (let i = 0; i < steps.length;) {
    let end = i + 1;
    while (end < steps.length && steps[end] === steps[i]) end++;
    tokens.push(steps[i]!.toString(36) + (end - i > 1 ? `*${(end - i).toString(36)}` : ''));
    i = end;
  }
  const body = `${choices.join('')}|${tokens.join(',')}`;
  return `${REPLAY.version}|${checksum(body)}|${body}`;
}

/** Читает журнал. Испорченная или чужая по версии запись — null, без ошибок. */
export function decodeReplay(text: unknown): ReplayLog | null {
  if (typeof text !== 'string') return null;
  const [version, sum, choices, body, ...extra] = text.split('|');
  if (version !== String(REPLAY.version) || choices === undefined || body === undefined || extra.length) return null;
  if (sum !== checksum(`${choices}|${body}`) || !/^\d*$/.test(choices)) return null;
  const steps: number[] = [];
  for (const token of body.split(',')) {
    const match = /^([0-9a-z]{1,4})(?:\*([0-9a-z]{1,6}))?$/.exec(token);
    if (!match) return null;
    const code = parseInt(match[1]!, 36);
    const count = match[2] ? parseInt(match[2], 36) : 1;
    if (code >= CODE_LIMIT || count < 1 || steps.length + count > REPLAY.maxSteps) return null;
    for (let i = 0; i < count; i++) steps.push(code);
  }
  return { steps, choices: [...choices].map(Number) };
}

/** `run` — свежий забег с теми же параметрами, с которыми писали журнал. */
export function createGhost(run: GameState, log: ReplayLog): ReplayGhost {
  return { run, log, nextStep: 0, nextChoice: 0, active: true };
}

/** Один шаг призрака. `step` приходит параметром, чтобы система не зависела от game.ts. */
export function updateGhostReplay(ghost: ReplayGhost, step: Step): void {
  if (!ghost.active) return;
  const { run, log } = ghost;
  while (run.phase === 'levelUp') {
    const id = run.upgradeChoices[log.choices[ghost.nextChoice++] ?? -1];
    if (!id) { ghost.active = false; return; }
    chooseUpgrade(run, id);
  }
  step(run, unpackInput(log.steps[ghost.nextStep++]!), DAILY_STEP);
  ghost.active = ghost.nextStep < log.steps.length && run.phase !== 'dead' && run.phase !== 'won';
}
