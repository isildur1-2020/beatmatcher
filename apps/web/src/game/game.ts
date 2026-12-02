import {
  type DeckTiming,
  type Hint,
  type LevelDefinition,
  type LevelId,
  type LevelResult,
  type MixStats,
  type PairSelector,
  type Rng,
  computeMixStats,
  createPairSelector,
  defaultRng,
  diagnose,
  evaluateLevel,
  getAutoMatchPitches,
  getLevel,
  nextLevel,
  pickLevelPair,
  startPhaseFraction,
} from '@beatmatcher/engine';
import {
  DEFAULT_SETTINGS,
  type DeckId,
  type GamePayload,
  type GameSettings,
  type PublicTrack,
} from '@beatmatcher/shared';
import { createStore } from 'zustand/vanilla';
import { type DeckController, PITCH_FINE_STEP } from './deck.ts';
import type { Stars } from './progress.ts';

/**
 * Screens of the game:
 *   intro → freestyle (BPMs hidden/shown)
 *   intro → training → results → training …
 *   intro → levels (select + briefing) → level → levelResult → level / next level …
 */
export type Screen =
  'intro' | 'freestyle' | 'training' | 'results' | 'levels' | 'level' | 'levelResult';
export type GameMode = 'freestyle' | 'training';

export interface LevelOutcome extends LevelResult {
  levelId: LevelId;
  hints: Hint[];
  stats: MixStats;
  newBest: boolean;
  timedOut: boolean;
}

export interface GameUiState {
  screen: Screen;
  showBpms: boolean;
  /** Library loading status. */
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  settings: GameSettings;
  trackCount: number;
  matchupCount: number;
  /** A round is loading its tracks. */
  loadingRound: boolean;
  roundError: 'noTracks' | 'loadFailed' | 'noLevelTracks' | null;
  keymapOpen: boolean;
  /** Deck controlled by the "active deck" keys (W/S, arrows…). */
  activeDeck: DeckId;
  /** Current level (levels / level / levelResult screens). */
  level: LevelId | null;
  /** Level whose explanation is shown. */
  briefing: LevelId | null;
  guideOpen: boolean;
  levelOutcome: LevelOutcome | null;
}

export interface ProgressPort {
  record: (id: LevelId, stars: Stars) => boolean;
}

export interface GameDeps {
  deck1: DeckController;
  deck2: DeckController;
  loadPayload: () => Promise<GamePayload>;
  /** Unlock audio (must run inside a user gesture). */
  resumeAudio: () => Promise<void>;
  progress?: ProgressPort;
  rng?: Rng;
}

export class GameController {
  readonly decks: Record<DeckId, DeckController>;
  readonly store = createStore<GameUiState>(() => ({
    screen: 'intro',
    showBpms: false,
    status: 'idle',
    error: null,
    settings: DEFAULT_SETTINGS,
    trackCount: 0,
    matchupCount: 0,
    loadingRound: false,
    roundError: null,
    keymapOpen: false,
    activeDeck: 'deck2',
    level: null,
    briefing: null,
    guideOpen: false,
    levelOutcome: null,
  }));

  readonly #deps: GameDeps;
  readonly #rng: Rng;
  #payload: GamePayload | null = null;
  #selector: PairSelector<PublicTrack> | null = null;
  /** Seconds played in the current level attempt. */
  levelElapsed = 0;

  constructor(deps: GameDeps) {
    this.#deps = deps;
    this.#rng = deps.rng ?? defaultRng;
    this.decks = { deck1: deps.deck1, deck2: deps.deck2 };
  }

  get state(): GameUiState {
    return this.store.getState();
  }

  #set(patch: Partial<GameUiState>): void {
    this.store.setState(patch);
  }

  /** Fetch the library and settings from the API. */
  async init(): Promise<void> {
    this.#set({ status: 'loading', error: null });
    try {
      const payload = await this.#deps.loadPayload();
      this.applyPayload(payload);
    } catch (error) {
      this.#set({ status: 'error', error: (error as Error).message });
    }
  }

  applyPayload(payload: GamePayload): void {
    this.#payload = payload;
    const { settings } = payload;
    this.#selector = createPairSelector({
      mode: settings.selectionMode,
      tracks: payload.tracks,
      matchups: payload.matchups,
      pitchRangePercent: settings.pitchRangePercent,
      rng: this.#rng,
    });
    for (const deck of Object.values(this.decks)) {
      deck.setConfig({ ...settings.physics, pitchRangePercent: settings.pitchRangePercent });
    }
    this.#set({
      status: 'ready',
      settings,
      trackCount: payload.tracks.length,
      matchupCount: this.#selector.matchupCount,
    });
  }

  get payload(): GamePayload | null {
    return this.#payload;
  }

  // ---------------- Screens ----------------

  async start(mode: GameMode): Promise<void> {
    if (this.state.screen !== 'intro' || this.state.status !== 'ready') return;
    await this.#deps.resumeAudio();
    this.#unlockDecks();
    this.#set({ screen: mode, showBpms: false });
    await this.loadNextPair();
    for (const deck of Object.values(this.decks)) deck.start();
  }

  #stopDecks(): void {
    for (const deck of Object.values(this.decks)) {
      deck.release();
      deck.setBend(0);
      deck.stop();
    }
  }

  #unlockDecks(): void {
    for (const deck of Object.values(this.decks)) deck.setPitchLocked(false);
  }

  backToMenu(): void {
    this.#stopDecks();
    this.#unlockDecks();
    this.#set({
      screen: 'intro',
      showBpms: false,
      roundError: null,
      level: null,
      briefing: null,
      levelOutcome: null,
    });
  }

  toggleBpms(): void {
    if (this.state.screen !== 'freestyle') return;
    this.#set({ showBpms: !this.state.showBpms });
  }

  analyse(): void {
    if (this.state.screen === 'training') this.#set({ screen: 'results' });
    else if (this.state.screen === 'level') this.checkLevel();
  }

  retry(): void {
    if (this.state.screen === 'results') this.#set({ screen: 'training' });
    else if (this.state.screen === 'levelResult') this.retryLevel();
  }

  async next(): Promise<void> {
    if (this.state.screen === 'levelResult') {
      this.goToNextLevel();
      return;
    }
    if (this.state.screen !== 'results') return;
    this.#set({ screen: 'training' });
    await this.loadNextPair();
  }

  setKeymapOpen(open: boolean): void {
    this.#set({ keymapOpen: open });
  }

  setGuideOpen(open: boolean): void {
    this.#set({ guideOpen: open });
  }

  /** Whether BPM/pitch readouts are visible on this screen. */
  get bpmsVisible(): boolean {
    const { screen, showBpms, level } = this.state;
    if (screen === 'freestyle') return showBpms;
    if (screen === 'results' || screen === 'levelResult') return true;
    if (screen === 'level' && level) return getLevel(level).showBpm;
    return false;
  }

  /** Auto Match is available in freestyle and when looking at training results. */
  get autoMatchAvailable(): boolean {
    const { screen } = this.state;
    return screen === 'freestyle' || screen === 'results';
  }

  get playing(): boolean {
    return !['intro', 'levels'].includes(this.state.screen);
  }

  // ---------------- Active deck ----------------

  /** Decks the player may adjust right now. */
  get controllableDecks(): DeckId[] {
    const { screen, level } = this.state;
    if ((screen === 'level' || screen === 'levelResult') && level) {
      return getLevel(level).controls === 'deck2' ? ['deck2'] : ['deck1', 'deck2'];
    }
    return ['deck1', 'deck2'];
  }

  setActiveDeck(id: DeckId): void {
    if (!this.controllableDecks.includes(id)) return;
    this.#set({ activeDeck: id });
  }

  toggleActiveDeck(): void {
    this.setActiveDeck(this.state.activeDeck === 'deck1' ? 'deck2' : 'deck1');
  }

  get activeDeck(): DeckController {
    return this.decks[this.state.activeDeck];
  }

  // ---------------- Tracks ----------------

  async loadNextPair(): Promise<void> {
    const pair = this.#selector?.next() ?? null;
    if (!pair) {
      this.#set({ roundError: 'noTracks' });
      return;
    }
    await this.#loadPair(pair.left, pair.right);
  }

  async #loadPair(left: PublicTrack, right: PublicTrack): Promise<boolean> {
    this.#set({ loadingRound: true, roundError: null });
    try {
      await Promise.all([this.decks.deck1.load(left), this.decks.deck2.load(right)]);
      return true;
    } catch {
      this.#set({ roundError: 'loadFailed' });
      return false;
    } finally {
      this.#set({ loadingRound: false });
    }
  }

  /** Freestyle "new track" button: replace one deck with a track that mixes with the other. */
  async newTrack(deckId: DeckId): Promise<void> {
    if (this.state.screen !== 'freestyle' || !this.#selector) return;
    const other = this.decks[deckId === 'deck1' ? 'deck2' : 'deck1'].track;
    if (!other) return;
    const track = this.#selector.replacementFor(other);
    if (!track) return;
    try {
      await this.decks[deckId].load(track);
    } catch {
      // the deck shows its own error state
    }
  }

  // ---------------- Auto match ----------------

  autoMatchPitch(): void {
    if (!this.autoMatchAvailable) return;
    const { deck1, deck2 } = this.decks;
    if (!deck1.track || !deck2.track) return;
    const pitches = getAutoMatchPitches(
      deck1.track,
      deck2.track,
      this.state.settings.pitchRangePercent,
    );
    deck1.setPitch(pitches.left, true);
    deck2.setPitch(pitches.right, true);
  }

  /** Jump both records to their first downbeat so the beats line up. */
  autoMatchPosition(): void {
    if (!this.autoMatchAvailable) return;
    for (const deck of Object.values(this.decks)) {
      deck.offset = (deck.track?.beatOffsetMs ?? 0) / 1000;
    }
  }

  autoMatchAll(): void {
    this.autoMatchPitch();
    this.autoMatchPosition();
  }

  // ---------------- Levels ----------------

  openLevels(): void {
    if (this.state.status !== 'ready') return;
    if (this.state.screen !== 'intro' && this.state.screen !== 'levelResult') return;
    this.#stopDecks();
    this.#unlockDecks();
    this.#set({ screen: 'levels', briefing: null, levelOutcome: null });
  }

  /** Leave the current level and go back to the level list. */
  backToLevels(): void {
    if (this.state.screen !== 'level' && this.state.screen !== 'levelResult') return;
    this.#stopDecks();
    this.#unlockDecks();
    this.#set({ screen: 'levels', levelOutcome: null, briefing: null });
  }

  openBriefing(id: LevelId | null): void {
    this.#set({ briefing: id });
  }

  /** Tracks usable in levels: the analysis could not confirm the grid of doubtful ones. */
  get levelTracks(): PublicTrack[] {
    return (this.#payload?.tracks ?? []).filter((t) => t.gridStatus !== 'doubtful');
  }

  async startLevel(id: LevelId): Promise<void> {
    if (this.state.status !== 'ready') return;
    const level = getLevel(id);
    const pair = pickLevelPair(
      level,
      this.levelTracks,
      this.state.settings.pitchRangePercent,
      this.#rng,
    );
    if (!pair) {
      this.#set({ roundError: 'noLevelTracks', briefing: id });
      return;
    }
    await this.#deps.resumeAudio();
    this.#set({
      screen: 'level',
      level: id,
      briefing: null,
      levelOutcome: null,
      roundError: null,
      activeDeck: 'deck2',
      showBpms: false,
    });
    if (!(await this.#loadPair(pair.left, pair.right))) return;
    for (const deck of Object.values(this.decks)) deck.start();
    this.#prepareLevelRound(level);
  }

  #prepareLevelRound(level: LevelDefinition): void {
    const { deck1, deck2 } = this.decks;
    deck1.setPitch(1, true);
    deck2.setPitch(1, true);
    deck1.setPitchLocked(level.controls === 'deck2' || !level.allowPitch);
    deck2.setPitchLocked(!level.allowPitch);
    // both start on their first downbeat, then deck 2 is moved off the beat
    deck1.offset = (deck1.track?.beatOffsetMs ?? 0) / 1000;
    const right = deck2.track;
    if (right) {
      const fraction = startPhaseFraction(level, this.#rng);
      deck2.offset = right.beatOffsetMs / 1000 + (fraction * 60) / right.bpm;
    }
    this.levelElapsed = 0;
  }

  /** Same tracks, fresh start (pitch back to 0 %, new phase offset). */
  retryLevel(): void {
    const { level } = this.state;
    if (!level || (this.state.screen !== 'levelResult' && this.state.screen !== 'level')) return;
    for (const deck of Object.values(this.decks)) {
      deck.release();
      deck.setBend(0);
      if (!deck.physics.motorOn) deck.start();
    }
    this.#prepareLevelRound(getLevel(level));
    this.#set({ screen: 'level', levelOutcome: null, activeDeck: 'deck2' });
  }

  goToNextLevel(): void {
    const { level, levelOutcome } = this.state;
    if (!level || !levelOutcome?.passed) return;
    const next = nextLevel(level);
    this.#stopDecks();
    this.#unlockDecks();
    this.#set({ screen: 'levels', levelOutcome: null, briefing: next?.id ?? null });
  }

  /** Grade the current attempt. */
  checkLevel(timedOut = false): LevelOutcome | null {
    const { level } = this.state;
    if (this.state.screen !== 'level' || !level) return null;
    const definition = getLevel(level);
    const timings = this.#timings();
    if (!timings) return null;
    const stats = computeMixStats(timings.left, timings.right);
    const result = evaluateLevel(definition, stats);
    const hints = diagnose(definition, timings.left, timings.right, stats, PITCH_FINE_STEP);
    const newBest = this.#deps.progress?.record(level, result.stars) ?? false;
    const outcome: LevelOutcome = { ...result, levelId: level, hints, stats, newBest, timedOut };
    for (const deck of Object.values(this.decks)) {
      deck.release();
      deck.setBend(0);
    }
    this.#set({ screen: 'levelResult', levelOutcome: outcome });
    return outcome;
  }

  /** Seconds left in a timed level, or null. */
  get levelTimeLeft(): number | null {
    const { level } = this.state;
    if (!level) return null;
    const limit = getLevel(level).timeLimitSeconds;
    return limit === null ? null : Math.max(0, limit - this.levelElapsed);
  }

  // ---------------- Analysis ----------------

  #timings(): { left: DeckTiming; right: DeckTiming } | null {
    const { deck1, deck2 } = this.decks;
    if (!deck1.track || !deck2.track) return null;
    const timing = (deck: DeckController, track: PublicTrack): DeckTiming => ({
      baseBpm: track.bpm,
      pitch: deck.physics.pitch,
      offsetSeconds: deck.offset,
      beatOffsetSeconds: track.beatOffsetMs / 1000,
    });
    return { left: timing(deck1, deck1.track), right: timing(deck2, deck2.track) };
  }

  stats(): MixStats | null {
    const timings = this.#timings();
    return timings ? computeMixStats(timings.left, timings.right) : null;
  }

  tick(dtSeconds: number): void {
    this.decks.deck1.tick(dtSeconds);
    this.decks.deck2.tick(dtSeconds);
    if (this.state.screen === 'level' && !this.state.loadingRound) {
      this.levelElapsed += dtSeconds;
      const left = this.levelTimeLeft;
      if (left !== null && left <= 0) this.checkLevel(true);
    }
  }
}
