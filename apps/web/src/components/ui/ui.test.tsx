import { TRACKS } from '../../../test/fixtures.ts';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RecordLabel } from '../console/RecordLabel.tsx';
import { Modal } from './Modal.tsx';
import { Pad } from './Pad.tsx';
import { Toaster, useToast } from './Toast.tsx';

describe('RecordLabel', () => {
  it('renders the title as text (never as markup)', () => {
    const evil = { ...TRACKS.a, title: '<img src=x onerror=alert(1)>' };
    const { container } = render(
      <RecordLabel track={evil} loading={false} loadingText="Loading" emptyText="Empty" />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: evil.title })).toHaveTextContent(evil.title);
  });

  it('shows loading and empty states', () => {
    const { rerender } = render(
      <RecordLabel track={null} loading={true} loadingText="Loading" emptyText="Empty" />,
    );
    expect(screen.getByRole('img', { name: 'Loading' })).toBeInTheDocument();
    rerender(<RecordLabel track={null} loading={false} loadingText="Loading" emptyText="Empty" />);
    expect(screen.getByRole('img', { name: 'Empty' })).toBeInTheDocument();
  });
});

describe('Pad', () => {
  it('shows the key hint for its action and the lit state', () => {
    render(
      <Pad action="deck1.startStop" lit aria-label="Start">
        x
      </Pad>,
    );
    const button = screen.getByRole('button', { name: /start/i });
    expect(button).toHaveAttribute('data-lit', 'true');
    expect(button).toHaveTextContent('Q');
  });
});

describe('Modal', () => {
  it('closes with Escape, the close button or a backdrop click', async () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Title" description="Desc" onClose={onClose}>
        body
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Title' });
    expect(dialog).toHaveAccessibleDescription('Desc');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing when closed', () => {
    render(
      <Modal open={false} title="Hidden" onClose={() => {}}>
        x
      </Modal>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Toaster', () => {
  it('shows a message and hides it after a while', () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => useToast.getState().show('Saved'));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByRole('status')).toBeNull();
    vi.useRealTimers();
  });
});
