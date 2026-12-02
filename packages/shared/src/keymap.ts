import { z } from 'zod';

/**
 * Every control in the game that can be bound to a keyboard key.
 * Keys are identified by `KeyboardEvent.code` (physical key), so bindings work the
 * same on Spanish, French or US keyboard layouts.
 *
 * kind:
 *  - press:  fires once per key press (auto-repeat ignored)
 *  - repeat: fires on press and keeps firing while the key auto-repeats
 *  - hold:   active while the key is held down (start on keydown, stop on keyup)
 */
export type ActionKind = 'press' | 'repeat' | 'hold';
/** 'active' actions apply to the selected ("active") deck, switched with focus.toggle. */
export type ActionGroup = 'active' | 'deck1' | 'deck2' | 'global';

const ACTIVE_ACTIONS = [
  ['pitchUp', 'repeat'],
  ['pitchDown', 'repeat'],
  ['pitchUpCoarse', 'repeat'],
  ['pitchDownCoarse', 'repeat'],
  ['pitchReset', 'press'],
  ['bendBack', 'hold'],
  ['bendForward', 'hold'],
  ['brake', 'hold'],
  ['startStop', 'press'],
] as const satisfies ReadonlyArray<readonly [string, ActionKind]>;

const DECK_ACTIONS = [
  ['power', 'press'],
  ['startStop', 'press'],
  ['pitchDown', 'repeat'],
  ['pitchUp', 'repeat'],
  ['pitchDownCoarse', 'repeat'],
  ['pitchUpCoarse', 'repeat'],
  ['pitchReset', 'press'],
  ['brake', 'hold'],
  ['bendBack', 'hold'],
  ['bendForward', 'hold'],
  ['loadTrack', 'press'],
  ['volumeDown', 'repeat'],
  ['volumeUp', 'repeat'],
] as const satisfies ReadonlyArray<readonly [string, ActionKind]>;

const GLOBAL_ACTIONS = [
  ['focus.toggle', 'press'],
  ['focus.deck1', 'press'],
  ['focus.deck2', 'press'],
  ['mode.levels', 'press'],
  ['mode.freestyle', 'press'],
  ['mode.training', 'press'],
  ['match.all', 'press'],
  ['match.pitch', 'press'],
  ['match.position', 'press'],
  ['view.toggleBpm', 'press'],
  ['training.analyse', 'press'],
  ['training.retry', 'press'],
  ['training.next', 'press'],
  ['app.menu', 'press'],
  ['app.help', 'press'],
] as const satisfies ReadonlyArray<readonly [string, ActionKind]>;

export type DeckActionName = (typeof DECK_ACTIONS)[number][0];
export type ActiveActionName = (typeof ACTIVE_ACTIONS)[number][0];
export type DeckId = 'deck1' | 'deck2';
export type GlobalActionId = (typeof GLOBAL_ACTIONS)[number][0];
export type ActionId =
  `active.${ActiveActionName}` | `${DeckId}.${DeckActionName}` | GlobalActionId;

export interface ActionDefinition {
  id: ActionId;
  group: ActionGroup;
  kind: ActionKind;
}

export const ACTIONS: readonly ActionDefinition[] = [
  ...ACTIVE_ACTIONS.map(([name, kind]) => ({
    id: `active.${name}` as ActionId,
    group: 'active' as const,
    kind,
  })),
  ...(['deck1', 'deck2'] as const).flatMap((deck) =>
    DECK_ACTIONS.map(([name, kind]) => ({
      id: `${deck}.${name}` as ActionId,
      group: deck,
      kind,
    })),
  ),
  ...GLOBAL_ACTIONS.map(([id, kind]) => ({ id, group: 'global' as const, kind })),
];

export const ACTION_IDS = ACTIONS.map((a) => a.id) as [ActionId, ...ActionId[]];
const ACTION_BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));

export function getAction(id: ActionId): ActionDefinition {
  const action = ACTION_BY_ID.get(id);
  if (!action) throw new Error(`Unknown action ${id}`);
  return action;
}

export function isActionId(value: string): value is ActionId {
  return ACTION_BY_ID.has(value as ActionId);
}

/** Valid `KeyboardEvent.code` values we accept for bindings. */
export const KeyCodeSchema = z
  .string()
  .regex(
    /^(Key[A-Z]|Digit[0-9]|Numpad[0-9A-Za-z]+|F([1-9]|1[0-2])|Arrow(Up|Down|Left|Right)|Space|Enter|Escape|Tab|Backspace|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|IntlBackslash|Semicolon|Quote|Comma|Period|Slash|Home|End|PageUp|PageDown|Insert|Delete)$/,
    'Unsupported key',
  );

export type Keymap = Record<ActionId, string[]>;

/** Partial keymap (only the actions that differ from the layer below). Rejects duplicated keys. */
export const KeymapOverridesSchema = z
  .partialRecord(z.enum(ACTION_IDS), z.array(KeyCodeSchema).max(3))
  .superRefine((map, ctx) => {
    const seen = new Map<string, string>();
    for (const [action, codes] of Object.entries(map)) {
      for (const code of codes ?? []) {
        const other = seen.get(code);
        if (other && other !== action) {
          ctx.addIssue({
            code: 'custom',
            message: `Key ${code} is bound to both ${other} and ${action}`,
            path: [action],
          });
        }
        seen.set(code, action);
      }
    }
  });

/** Partial keymap: only the actions that differ from the defaults. */
export type KeymapOverrides = Partial<Keymap>;

const deck = (
  prefix: DeckId,
  keys: Partial<Record<DeckActionName, string>>,
): Record<`${DeckId}.${DeckActionName}`, string[]> =>
  Object.fromEntries(
    DECK_ACTIONS.map(([name]) => [`${prefix}.${name}`, keys[name] ? [keys[name]] : []]),
  ) as Record<`${DeckId}.${DeckActionName}`, string[]>;

/**
 * Built-in layout, DJ-software style: the selected ("active") deck is played with
 * W / S (BPM + / −), E / D (coarse), R (0 %), ← / → (nudge the platter), ↓ (hold the record),
 * and Space switches the active deck. Per-deck keys cover power, start/stop, new track and
 * volume; the rest of the per-deck controls are free for players to bind.
 */
export const BUILTIN_KEYMAP: Keymap = {
  'active.pitchUp': ['KeyW'],
  'active.pitchDown': ['KeyS'],
  'active.pitchUpCoarse': ['KeyE'],
  'active.pitchDownCoarse': ['KeyD'],
  'active.pitchReset': ['KeyR'],
  'active.bendBack': ['ArrowLeft'],
  'active.bendForward': ['ArrowRight'],
  'active.brake': ['ArrowDown'],
  'active.startStop': ['ArrowUp'],
  ...deck('deck1', {
    power: 'Digit1',
    startStop: 'KeyQ',
    loadTrack: 'KeyC',
    volumeDown: 'Digit2',
    volumeUp: 'Digit3',
  }),
  ...deck('deck2', {
    power: 'Digit0',
    startStop: 'KeyP',
    loadTrack: 'Comma',
    volumeDown: 'Digit8',
    volumeUp: 'Digit9',
  }),
  'focus.toggle': ['Space'],
  'focus.deck1': [],
  'focus.deck2': [],
  'mode.levels': ['KeyL'],
  'mode.freestyle': ['KeyF'],
  'mode.training': ['KeyT'],
  'match.all': ['KeyG'],
  'match.pitch': ['KeyV'],
  'match.position': ['KeyB'],
  'view.toggleBpm': ['KeyY'],
  'training.analyse': ['KeyH'],
  'training.retry': ['KeyJ'],
  'training.next': ['KeyN'],
  'app.menu': ['Escape'],
  'app.help': ['Backquote'],
};

/**
 * Merge layers: built-in < admin defaults < player overrides. A key bound in a higher layer is
 * taken away from whatever action had it in a lower layer (so layers never create conflicts).
 */
export function resolveKeymap(...layers: Array<Partial<Keymap> | undefined>): Keymap {
  let result: Keymap = { ...BUILTIN_KEYMAP };
  for (const layer of layers) {
    if (!layer) continue;
    const entries = Object.entries(layer).filter(
      (entry): entry is [ActionId, string[]] => isActionId(entry[0]) && Array.isArray(entry[1]),
    );
    const claimed = new Set(entries.flatMap(([, codes]) => codes));
    const next = {} as Keymap;
    for (const id of ACTION_IDS) next[id] = (result[id] ?? []).filter((c) => !claimed.has(c));
    for (const [action, codes] of entries) next[action] = [...codes];
    result = next;
  }
  return result;
}

export interface AssignResult {
  keymap: Keymap;
  /** Actions that lost this key because it was reassigned. */
  displaced: ActionId[];
}

/** Bind `code` to `action` (replacing its keys) and unbind it from any other action. */
export function assignKey(keymap: Keymap, action: ActionId, code: string): AssignResult {
  const displaced: ActionId[] = [];
  const next = {} as Keymap;
  for (const id of ACTION_IDS) {
    const codes = keymap[id] ?? [];
    if (id === action) {
      next[id] = [code];
    } else if (codes.includes(code)) {
      next[id] = codes.filter((c) => c !== code);
      displaced.push(id);
    } else {
      next[id] = [...codes];
    }
  }
  return { keymap: next, displaced };
}

export function clearKey(keymap: Keymap, action: ActionId): Keymap {
  return { ...keymap, [action]: [] };
}

/** Index from key code to action, for fast lookup in keyboard handlers. */
export function buildKeyIndex(keymap: Keymap): Map<string, ActionId> {
  const index = new Map<string, ActionId>();
  for (const id of ACTION_IDS) {
    for (const code of keymap[id] ?? []) {
      if (!index.has(code)) index.set(code, id);
    }
  }
  return index;
}

/** Only the entries of `keymap` that differ from `base`. */
export function diffKeymap(keymap: Keymap, base: Keymap): KeymapOverrides {
  const diff: KeymapOverrides = {};
  for (const id of ACTION_IDS) {
    const a = keymap[id] ?? [];
    const b = base[id] ?? [];
    if (a.length !== b.length || a.some((c, i) => c !== b[i])) diff[id] = [...a];
  }
  return diff;
}

const CODE_LABELS: Record<string, string> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  IntlBackslash: '<',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Space: '␣',
  Enter: '↵',
  Escape: 'Esc',
  Tab: 'Tab',
  Backspace: '⌫',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  Delete: 'Del',
  Insert: 'Ins',
};

/** Fallback label for a key code (US layout); the web app prefers the real layout when available. */
export function keyCodeLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return CODE_LABELS[code] ?? code;
}
