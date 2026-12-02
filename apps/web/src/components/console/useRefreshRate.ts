import { roundRefreshRate } from '@beatmatcher/engine';
import { useEffect, useState } from 'react';

let measured: Promise<number> | null = null;

/** Measures the display refresh rate once (≈100 frames) — the strobe dots depend on it. */
export function measureRefreshRate(frames = 100): Promise<number> {
  measured ??= new Promise((resolve) => {
    let count = 0;
    const start = performance.now();
    const step = () => {
      count++;
      if (count < frames) requestAnimationFrame(step);
      else resolve(roundRefreshRate(frames, (performance.now() - start) / 1000));
    };
    requestAnimationFrame(step);
  });
  return measured;
}

export function useRefreshRate(): number {
  const [rate, setRate] = useState(60);
  useEffect(() => {
    let alive = true;
    void measureRefreshRate().then((r) => alive && setRate(r));
    return () => {
      alive = false;
    };
  }, []);
  return rate;
}
