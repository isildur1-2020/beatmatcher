import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { adminTrack } from '../../../test/fixtures.ts';
import { useLocaleStore } from '../../i18n/i18n.ts';
import { checkPair } from '../lib/compatibility.ts';
import { CompatibilityBadge, CompatibilityPreview } from './Compatibility.tsx';

const drums120 = adminTrack({ title: 'A', bpm: 120 });
const drums126 = adminTrack({ title: 'B', bpm: 126 });
const drums170 = adminTrack({ title: 'C', bpm: 170 });
const arp = adminTrack({ title: 'D', bpm: 124, category: 'arpeggio' });

beforeEach(() => useLocaleStore.setState({ locale: 'en' }));

describe('CompatibilityBadge', () => {
  it('shows the target tempo of a mixable pair', () => {
    render(<CompatibilityBadge check={checkPair(drums120, drums126, 10)} pitchRangePercent={10} />);
    const badge = screen.getByText('Mixable · 122.7 BPM');
    expect(badge.parentElement).toHaveClass('text-led-green');
  });

  it('explains a pair that cannot be mixed in its tooltip', () => {
    render(
      <CompatibilityBadge check={checkPair(drums120, drums170, 7.5)} pitchRangePercent={7.5} />,
    );
    const badge = screen.getByText('Not mixable').parentElement;
    expect(badge).toHaveClass('text-led-amber');
    expect(badge).toHaveAttribute('title', 'The tempos are too far apart for a ±7.5% pitch range.');
  });

  it('prefers the "unavailable" warning when the game would skip the pair', () => {
    const disabled = { ...drums126, enabled: false };
    render(<CompatibilityBadge check={checkPair(drums120, disabled, 10)} pitchRangePercent={10} />);
    expect(screen.getByText('Loop unavailable').parentElement).toHaveClass('text-led-red');
  });

  it('is translated', () => {
    useLocaleStore.setState({ locale: 'fr' });
    render(<CompatibilityBadge check={checkPair(drums120, drums126, 10)} pitchRangePercent={10} />);
    expect(screen.getByText('Mixable · 122,7 BPM')).toBeInTheDocument();
  });
});

describe('CompatibilityPreview', () => {
  it('shows the target BPM and the pitch each deck needs', () => {
    render(
      <CompatibilityPreview check={checkPair(drums120, drums126, 10)} pitchRangePercent={10} />,
    );
    expect(screen.getByText('Playable: both decks can reach the same tempo.')).toBeInTheDocument();
    const terms = screen.getAllByRole('term').map((t) => t.textContent);
    const values = screen.getAllByRole('definition').map((d) => d.textContent);
    expect(terms).toEqual(['Target BPM', 'Deck 1 pitch', 'Deck 2 pitch']);
    expect(values).toEqual(['122.7', '+2.3%', '−2.6%']);
    expect(screen.getByText('BPM difference: 4.9% · pitch range: ±10%')).toBeInTheDocument();
  });

  it('lists every reason a pair is not mixable', () => {
    const arp2 = adminTrack({ bpm: 200, category: 'arpeggio' });
    render(<CompatibilityPreview check={checkPair(arp, arp2, 10)} pitchRangePercent={10} />);
    expect(screen.getByText(/Players will not be able to beatmatch this pair/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'At least one of the two loops must be a drum loop.',
      'The tempos are too far apart for a ±10% pitch range.',
    ]);
    expect(screen.queryByRole('definition')).not.toBeInTheDocument();
  });

  it('blocks the same loop on both decks', () => {
    render(
      <CompatibilityPreview check={checkPair(drums120, drums120, 10)} pitchRangePercent={10} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('The same loop is on both decks.');
  });

  it('warns when a loop is not available in the game', () => {
    const missing = { ...drums126, available: false };
    render(
      <CompatibilityPreview check={checkPair(drums120, missing, 10)} pitchRangePercent={10} />,
    );
    expect(screen.getByText(/the game skips this matchup/)).toBeInTheDocument();
  });
});
