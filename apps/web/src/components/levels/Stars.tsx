export function Stars({ count, size = 'sm' }: { count: number; size?: 'sm' | 'lg' }) {
  return (
    <span
      className={`inline-flex gap-0.5 ${size === 'lg' ? 'text-3xl' : 'text-sm'}`}
      role="img"
      aria-label={`${count}/3 ★`}
      data-stars={count}
    >
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          className={
            i <= count
              ? 'text-led-amber drop-shadow-[0_0_6px_var(--color-led-amber)]'
              : 'text-ink-500'
          }
        >
          ★
        </span>
      ))}
    </span>
  );
}
