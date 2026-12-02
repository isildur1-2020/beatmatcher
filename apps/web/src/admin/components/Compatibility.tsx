import { CheckIcon, WarningIcon } from '../../components/ui/Icons.tsx';
import { formatNumber, useLocale, useT } from '../../i18n/i18n.ts';
import { type PairCheck, formatRange, formatSignedPercent } from '../lib/compatibility.ts';
import { Badge } from './Badge.tsx';

/** Compact verdict for a matchup row. */
export function CompatibilityBadge({
  check,
  pitchRangePercent,
}: {
  check: PairCheck;
  pitchRangePercent: number;
}) {
  const t = useT();
  const locale = useLocale();
  const range = formatRange(pitchRangePercent, locale);
  const reasons = check.reasons.map((key) => t(key, { range })).join(' ');

  if (check.inactive) {
    return (
      <Badge tone="red" title={t('admin.compat.inactive')}>
        {t('admin.compat.inactiveShort')}
      </Badge>
    );
  }
  if (!check.compat.mixable || check.compat.bestMixBpm === null) {
    return (
      <Badge tone="amber" title={reasons}>
        {t('admin.compat.notMixable')}
      </Badge>
    );
  }
  return (
    <Badge tone="green" title={t('admin.compat.playableHint')}>
      {t('admin.compat.playableAt', { bpm: formatNumber(locale, check.compat.bestMixBpm, 1) })}
    </Badge>
  );
}

function Readout({ label, value, deck }: { label: string; value: string; deck?: 1 | 2 }) {
  return (
    <div className={`min-w-0 ${deck === 2 ? 'deck-2' : 'deck-1'}`}>
      <dt className="mb-1 truncate text-[10px] font-semibold tracking-[0.16em] text-ink-300 uppercase">
        {label}
      </dt>
      <dd
        className={`lcd rounded-md px-2 py-1.5 text-right text-base tabular-nums ${
          deck ? '' : 'text-ink-100! [text-shadow:none]!'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

/** Detailed preview shown while creating a matchup. */
export function CompatibilityPreview({
  check,
  pitchRangePercent,
}: {
  check: PairCheck;
  pitchRangePercent: number;
}) {
  const t = useT();
  const locale = useLocale();
  const { compat } = check;
  const range = formatRange(pitchRangePercent, locale);
  const footnote = t('admin.compat.bpmDiff', {
    value: formatNumber(locale, compat.bpmDiffPercent, 1),
    range,
  });

  if (compat.sameTrack) {
    return (
      <p
        role="alert"
        className="flex items-center gap-2 rounded-xl border border-led-red/30 bg-led-red/5 px-3 py-2.5 text-sm text-led-red"
      >
        <WarningIcon size={16} className="shrink-0" />
        {t('admin.compat.reason.same')}
      </p>
    );
  }

  return (
    <div
      className={`space-y-3 rounded-xl border px-3 py-3 ${
        compat.mixable
          ? 'border-led-green/20 bg-led-green/[0.03]'
          : 'border-led-amber/30 bg-led-amber/[0.04]'
      }`}
    >
      {compat.mixable &&
      compat.bestMixBpm !== null &&
      compat.leftPitchPercent !== null &&
      compat.rightPitchPercent !== null ? (
        <>
          <p className="flex items-center gap-2 text-sm font-semibold text-led-green">
            <CheckIcon size={16} className="shrink-0" />
            {t('admin.compat.playable')}
          </p>
          <dl className="grid grid-cols-3 gap-2">
            <Readout
              label={t('admin.compat.target')}
              value={formatNumber(locale, compat.bestMixBpm, 1)}
            />
            <Readout
              deck={1}
              label={t('admin.compat.deckPitch', { n: 1 })}
              value={`${formatSignedPercent(compat.leftPitchPercent, locale)}%`}
            />
            <Readout
              deck={2}
              label={t('admin.compat.deckPitch', { n: 2 })}
              value={`${formatSignedPercent(compat.rightPitchPercent, locale)}%`}
            />
          </dl>
        </>
      ) : (
        <div className="text-sm text-led-amber">
          <p className="flex items-center gap-2 font-semibold">
            <WarningIcon size={16} className="shrink-0" />
            {t('admin.compat.notMixableLong')}
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-9 text-ink-100">
            {check.reasons.map((key) => (
              <li key={key}>{t(key, { range })}</li>
            ))}
          </ul>
        </div>
      )}
      {check.inactive && (
        <p className="flex items-start gap-2 text-xs text-led-red">
          <WarningIcon size={14} className="mt-0.5 shrink-0" />
          {t('admin.compat.inactive')}
        </p>
      )}
      <p className="text-xs text-ink-300">{footnote}</p>
    </div>
  );
}
