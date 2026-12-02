import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useLocaleStore } from '../../i18n/i18n.ts';
import { GridBadge } from './GridBadge.tsx';

beforeEach(() => useLocaleStore.setState({ locale: 'en' }));

const badge = (text: string) => screen.getByText(text).closest('span[title], span.inline-flex');

describe('GridBadge', () => {
  it.each([
    ['unchecked', 'Not analysed', 'text-ink-200', 'not been analysed'],
    ['verified', 'Grid verified', 'text-led-green', 'confirms the BPM'],
    ['corrected', 'Grid corrected', 'text-deck1', 'was corrected'],
    ['doubtful', 'Needs review', 'text-led-amber', 'Levels mode leaves this loop out'],
  ] as const)('shows %s with colour, text and an explanation', (status, text, tone, hint) => {
    render(<GridBadge status={status} />);
    const el = badge(text);
    expect(el).toHaveClass(tone);
    expect(el).toHaveAttribute('title', expect.stringContaining(hint));
    // announced with its meaning, not only its colour
    expect(el).toHaveTextContent(`Beat grid: ${text}`);
  });

  it('adds the last measurement to the explanation', () => {
    render(
      <GridBadge
        status="corrected"
        report={{ status: 'corrected', measuredBpm: 136.991, confidence: 0.874 }}
      />,
    );
    expect(badge('Grid corrected')).toHaveAttribute(
      'title',
      expect.stringContaining('Last analysis: 136.991 BPM measured, 87% confidence.'),
    );
  });

  it('shows the analysis in progress', () => {
    render(<GridBadge status="unchecked" analysing />);
    expect(badge('Analysing…')).toHaveTextContent('Beat grid: Analysing…');
  });

  it('is translated', () => {
    useLocaleStore.setState({ locale: 'es' });
    render(<GridBadge status="doubtful" />);
    expect(screen.getByText('Por revisar')).toBeInTheDocument();
  });
});
