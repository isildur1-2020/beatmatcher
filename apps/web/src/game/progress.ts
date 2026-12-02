import { LEVELS, type LevelId } from '@beatmatcher/engine';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Stars = 0 | 1 | 2 | 3;

interface ProgressState {
  /** Best number of stars per level (missing = never passed). */
  stars: Partial<Record<LevelId, Stars>>;
  /** Save a result; keeps the best one. Returns true when it is a new best. */
  record: (id: LevelId, stars: Stars) => boolean;
  reset: () => void;
}

/** Career progress, saved in this browser. */
export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
      stars: {},
      record: (id, stars) => {
        const previous = get().stars[id] ?? 0;
        if (stars <= previous) return false;
        set({ stars: { ...get().stars, [id]: stars } });
        return true;
      },
      reset: () => set({ stars: {} }),
    }),
    {
      name: 'bm.progress',
      partialize: (s) => ({ stars: s.stars }),
      merge: (persisted, current) => {
        const stars = (persisted as { stars?: Record<string, unknown> } | undefined)?.stars ?? {};
        const clean: Partial<Record<LevelId, Stars>> = {};
        for (const level of LEVELS) {
          const value = stars[level.id];
          if (value === 1 || value === 2 || value === 3) clean[level.id] = value;
        }
        return { ...current, stars: clean };
      },
    },
  ),
);

/** A level is playable when it is the first one or the previous one has at least one star. */
export function isUnlocked(id: LevelId, stars: Partial<Record<LevelId, Stars>>): boolean {
  const index = LEVELS.findIndex((l) => l.id === id);
  if (index <= 0) return index === 0;
  const previous = LEVELS[index - 1];
  return previous !== undefined && (stars[previous.id] ?? 0) >= 1;
}

export function totalStars(stars: Partial<Record<LevelId, Stars>>): number {
  return Object.values(stars).reduce<number>((sum, s) => sum + (s ?? 0), 0);
}
