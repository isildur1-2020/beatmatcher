import { type Bend, type DeckPhysicsConfig, DeckPhysics, clamp } from '@beatmatcher/engine';
import type { DeckId, PublicTrack } from '@beatmatcher/shared';
import type { DeckAudio } from '../audio/deckAudio.ts';

export const PITCH_FINE_STEP = 0.0005;
export const PITCH_COARSE_STEP = 0.005;
export const VOLUME_STEP = 0.05;

/** Audio operations a deck needs (DeckAudio implements it; tests use a fake). */
export type DeckAudioPort = Pick<
  DeckAudio,
  'load' | 'setRate' | 'setVolume' | 'getLevel' | 'position' | 'duration' | 'volume'
>;

/** Discrete state rendered by React (continuous values are read per animation frame). */
export interface DeckState {
  track: PublicTrack | null;
  loading: boolean;
  error: string | null;
  powerOn: boolean;
  motorOn: boolean;
  holding: boolean;
  sliderPitch: number;
  volume: number;
  bend: Bend;
  /** The pitch fader cannot be moved (reference deck in a level, or the phase-only level). */
  pitchLocked: boolean;
}

type Listener = () => void;

export class DeckController {
  readonly id: DeckId;
  readonly physics: DeckPhysics;
  readonly audio: DeckAudioPort;
  #state: DeckState;
  readonly #listeners = new Set<Listener>();
  #lastRate = 0;

  constructor(id: DeckId, audio: DeckAudioPort, config?: Partial<DeckPhysicsConfig>) {
    this.id = id;
    this.audio = audio;
    this.physics = new DeckPhysics(config);
    this.#state = {
      track: null,
      loading: false,
      error: null,
      powerOn: false,
      motorOn: false,
      holding: false,
      sliderPitch: 1,
      volume: audio.volume,
      bend: 0,
      pitchLocked: false,
    };
  }

  // ---- React integration (useSyncExternalStore) ----
  subscribe = (listener: Listener): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getSnapshot = (): DeckState => this.#state;

  #update(patch?: Partial<DeckState>): void {
    const p = this.physics;
    this.#state = {
      ...this.#state,
      powerOn: p.powerOn,
      motorOn: p.motorOn,
      holding: p.holding,
      sliderPitch: p.sliderPitch,
      bend: p.bend,
      volume: this.audio.volume,
      ...patch,
    };
    for (const listener of this.#listeners) listener();
  }

  // ---- Track ----
  get track(): PublicTrack | null {
    return this.#state.track;
  }

  async load(track: PublicTrack): Promise<void> {
    this.physics.reset();
    this.#update({ track, loading: true, error: null });
    try {
      await this.audio.load(track.url, {
        bpm: track.bpm,
        beatOffsetSeconds: track.beatOffsetMs / 1000,
      });
      if (this.#state.track?.id === track.id) this.#update({ loading: false });
    } catch (error) {
      if (this.#state.track?.id === track.id) {
        this.#update({ loading: false, error: (error as Error).message });
      }
      throw error;
    }
  }

  setConfig(config: Partial<DeckPhysicsConfig>): void {
    this.physics.setConfig(config);
    this.#update();
  }

  // ---- Transport ----
  setPower(on: boolean): void {
    this.physics.setPower(on);
    this.#update();
  }
  togglePower(): void {
    this.setPower(!this.physics.powerOn);
  }
  setMotor(on: boolean): void {
    this.physics.setMotor(on);
    this.#update();
  }
  toggleMotor(): void {
    this.physics.toggleMotor();
    this.#update();
  }
  /** Power on and start spinning (used when a round starts). */
  start(): void {
    if (!this.physics.powerOn) this.physics.setPower(true);
    this.physics.setMotor(true);
    this.#update();
  }
  /** Power off (platter spins down). */
  stop(): void {
    this.physics.setPower(false);
    this.#update();
  }

  // ---- Pitch ----
  /** Move the pitch fader. `force` bypasses the lock (used by the game itself). */
  setPitch(pitch: number, force = false): void {
    if (this.#state.pitchLocked && !force) return;
    this.physics.setSliderPitch(pitch);
    this.#update();
  }
  nudgePitch(delta: number): void {
    if (this.#state.pitchLocked) return;
    this.physics.nudgePitch(delta);
    this.#update();
  }
  setPitchLocked(locked: boolean): void {
    this.#update({ pitchLocked: locked });
  }
  get pitchLocked(): boolean {
    return this.#state.pitchLocked;
  }

  // ---- Hand on the record ----
  hold(): void {
    this.physics.hold();
    this.#update();
  }
  release(): void {
    this.physics.release();
    this.#update();
  }
  scratch(rpm: number): void {
    this.physics.scratch(rpm);
  }
  setBend(bend: Bend): void {
    this.physics.setBend(bend);
    this.#update();
  }

  // ---- Volume ----
  setVolume(volume: number): void {
    this.audio.setVolume(clamp(volume, 0, 1));
    this.#update();
  }
  nudgeVolume(delta: number): void {
    this.setVolume(this.audio.volume + delta);
  }

  // ---- Continuous values ----
  /** Position inside the loop (seconds of audio). */
  get offset(): number {
    return this.audio.position;
  }
  set offset(seconds: number) {
    this.audio.position = seconds;
  }

  /** Tempo the deck is playing at right now (platter speed), or null without a track. */
  get bpm(): number | null {
    const track = this.#state.track;
    return track ? track.bpm * this.physics.pitch : null;
  }

  level(): number {
    return this.audio.getLevel();
  }

  /** Advance physics and push the new playback rate to the audio. */
  tick(dtSeconds: number): void {
    this.physics.tick(dtSeconds);
    const rate = this.physics.playbackRate;
    if (rate !== this.#lastRate) {
      this.#lastRate = rate;
      this.audio.setRate(rate);
    }
  }
}
