import { keyCodeLabel } from '@beatmatcher/shared';
import { useEffect } from 'react';
import { create } from 'zustand';

interface KeyboardLayoutNavigator {
  keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> };
}

interface LayoutState {
  layout: Map<string, string> | null;
}

/** The real characters of the user's keyboard layout (Chromium only), e.g. "ñ" for Semicolon. */
export const useLayoutStore = create<LayoutState>(() => ({ layout: null }));

export async function loadKeyboardLayout(
  nav: KeyboardLayoutNavigator = navigator as KeyboardLayoutNavigator,
): Promise<void> {
  try {
    const layout = await nav.keyboard?.getLayoutMap?.();
    if (layout) useLayoutStore.setState({ layout: new Map(layout) });
  } catch {
    // permission denied or unsupported: keep US labels
  }
}

export function labelForCode(code: string, layout: Map<string, string> | null): string {
  const char = layout?.get(code);
  if (char && char.trim() && !code.startsWith('Numpad') && code !== 'Space') {
    return char.length === 1 ? char.toUpperCase() : char;
  }
  return keyCodeLabel(code);
}

export function useKeyLabel(): (code: string) => string {
  const layout = useLayoutStore((s) => s.layout);
  useEffect(() => {
    if (!layout) void loadKeyboardLayout();
  }, [layout]);
  return (code) => labelForCode(code, layout);
}
