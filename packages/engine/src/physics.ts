import { clamp, clampPitch, stepToward } from './controls.ts';

export interface DeckPhysicsConfig {
  /** Platter speed at pitch 0% (33⅓ RPM). */
  baseRpm: number;
  pitchRangePercent: number;
  /** 0-1: how quickly the record catches up with the platter after being released. */
  recordFriction: number;
  /** 0-1: motor inertia when pressing start/stop. */
  platterInertia: number;
  /** 0-1: friction slowing the platter when the power is switched off. */
  platterFriction: number;
}

export const DEFAULT_DECK_CONFIG: DeckPhysicsConfig = {
  baseRpm: 100 / 3,
  pitchRangePercent: 10,
  recordFriction: 0.999,
  platterInertia: 0.01,
  platterFriction: 0.9,
};

/**
 * Pitch bend ("pushing" or "holding back" the platter) while a nudge key is held.
 * Progressive: gentle at first for fine phase corrections, stronger the longer it is held.
 */
export const BEND = {
  /** Relative speed change as soon as the key is pressed. */
  base: 0.02,
  /** Extra relative speed per second of holding. */
  rampPerSecond: 0.12,
  /** Maximum relative speed change. */
  max: 0.25,
} as const;

export function bendAmount(heldSeconds: number): number {
  return Math.min(BEND.max, BEND.base + BEND.rampPerSecond * Math.max(0, heldSeconds));
}

/** Pitch values are snapped to 1e-9 so that repeated nudges never accumulate float error. */
export function quantizePitch(pitch: number): number {
  return Math.round(pitch * 1e9) / 1e9;
}
/** While the record is held, no pointer movement for this long means the hand stopped. */
export const SCRATCH_IDLE_SECONDS = 0.06;
/** Largest time step accepted by `tick` (avoids jumps after the tab was in background). */
export const MAX_TICK_SECONDS = 0.1;

export type Bend = -1 | 0 | 1;

/**
 * Turntable model: a motor-driven platter and a record on top of it that can be held,
 * scratched or nudged. Pure and time-stepped: call `tick(dt)` once per animation frame.
 */
export class DeckPhysics {
  config: DeckPhysicsConfig;
  powerOn = false;
  motorOn = false;
  holding = false;
  platterRpm = 0;
  recordRpm = 0;
  sliderPitch = 1;
  bend: Bend = 0;
  /** Accumulated rotation in degrees (for rendering). */
  recordAngle = 0;
  platterAngle = 0;

  #platterTarget = 0;
  #platterRate = 0;
  #scratchRpm = 0;
  #scratchIdle = 0;
  #bendHeld = 0;

  constructor(config: Partial<DeckPhysicsConfig> = {}) {
    this.config = { ...DEFAULT_DECK_CONFIG, ...config };
  }

  get sliderRpm(): number {
    return this.config.baseRpm * this.sliderPitch;
  }

  /** Actual platter speed relative to 33⅓ (what the BPM display shows). */
  get pitch(): number {
    return this.platterRpm / this.config.baseRpm;
  }

  /** Audio playback rate (negative = backwards). */
  get playbackRate(): number {
    return this.recordRpm / this.config.baseRpm;
  }

  get rampRates() {
    const { platterInertia, platterFriction, recordFriction } = this.config;
    return {
      motor: 1 / platterInertia,
      powerOff: 1 / (1 - platterFriction) - 1,
      recordCatchUp: 1 / (1 - recordFriction) - 1,
    };
  }

  setConfig(config: Partial<DeckPhysicsConfig>): void {
    this.config = { ...this.config, ...config };
    this.setSliderPitch(this.sliderPitch);
  }

  setPower(on: boolean): void {
    this.powerOn = on;
    this.motorOn = false;
    this.#retarget(0, this.rampRates.powerOff);
  }

  togglePower(): void {
    this.setPower(!this.powerOn);
  }

  /** Start/stop the motor. Ignored (returns false) while the power is off. */
  setMotor(on: boolean): boolean {
    if (!this.powerOn) return false;
    this.motorOn = on;
    this.#retarget(on ? this.sliderRpm : 0, this.rampRates.motor);
    return true;
  }

  toggleMotor(): boolean {
    return this.setMotor(!this.motorOn);
  }

  setSliderPitch(pitch: number): void {
    this.sliderPitch = quantizePitch(clampPitch(pitch, this.config.pitchRangePercent));
    if (!this.powerOn || !this.motorOn) return;
    const ramping = this.platterRpm !== this.#platterTarget;
    if (ramping) {
      this.#platterTarget = this.sliderRpm;
    } else {
      this.platterRpm = this.#platterTarget = this.sliderRpm;
    }
  }

  nudgePitch(delta: number): void {
    this.setSliderPitch(this.sliderPitch + delta);
  }

  /** Hand on the record: it stops (the platter keeps spinning underneath). */
  hold(): void {
    this.holding = true;
    this.#scratchRpm = 0;
    this.#scratchIdle = 0;
    this.recordRpm = 0;
  }

  release(): void {
    this.holding = false;
  }

  /** Record moved by hand at `rpm` (negative = backwards). Only while holding. */
  scratch(rpm: number): void {
    if (!this.holding) return;
    this.#scratchRpm = rpm;
    this.#scratchIdle = 0;
    this.recordRpm = rpm;
  }

  setBend(bend: Bend): void {
    if (bend !== this.bend) this.#bendHeld = 0;
    this.bend = bend;
  }

  /** Current relative speed change caused by the bend (0 when not bending). */
  get bendFactor(): number {
    return this.bend === 0 ? 0 : this.bend * bendAmount(this.#bendHeld);
  }

  tick(dtSeconds: number): void {
    const dt = clamp(dtSeconds, 0, MAX_TICK_SECONDS);
    if (dt === 0) return;

    this.platterRpm = stepToward(this.platterRpm, this.#platterTarget, this.#platterRate * dt);

    if (this.holding) {
      this.#scratchIdle += dt;
      if (this.#scratchIdle > SCRATCH_IDLE_SECONDS) this.#scratchRpm = 0;
      this.recordRpm = this.#scratchRpm;
    } else {
      if (this.bend !== 0) this.#bendHeld += dt;
      const target = this.platterRpm * (1 + this.bendFactor);
      this.recordRpm = stepToward(this.recordRpm, target, this.rampRates.recordCatchUp * dt);
    }

    this.recordAngle = (this.recordAngle + (360 * this.recordRpm * dt) / 60) % 360;
    this.platterAngle = (this.platterAngle + (360 * this.platterRpm * dt) / 60) % 360;
  }

  /** Instantly stop everything (used when loading a new track). */
  reset(): void {
    this.holding = false;
    this.bend = 0;
    this.#bendHeld = 0;
    this.sliderPitch = 1;
    this.#scratchRpm = 0;
    if (this.powerOn && this.motorOn) {
      this.#platterTarget = this.sliderRpm;
    }
  }

  #retarget(target: number, ratePerSecond: number): void {
    this.#platterTarget = target;
    this.#platterRate = ratePerSecond;
  }
}
