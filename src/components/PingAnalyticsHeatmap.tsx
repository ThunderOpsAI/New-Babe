import React, { useMemo } from 'react';
import { PingAnalyticsSample } from '../view/arenaSceneController';

interface PingAnalyticsHeatmapProps {
  /** Up to last 20 tactical ping outcomes, ordered oldest -> newest */
  readonly samples: readonly PingAnalyticsSample[];
}

const TOTAL_SLOTS = 20;

function cellStyleForSample(sample: PingAnalyticsSample | undefined): {
  className: string;
  label: string;
} {
  if (!sample) {
    return {
      className: 'bg-slate-800/70 border-slate-700/45',
      label: 'Empty ping slot',
    };
  }
  if (!sample.resolved || sample.successRate === null) {
    return {
      className: 'bg-sky-400/35 border-sky-400/85 animate-pulse',
      label: `Ping #${sample.id} (Pending) · Potential ${sample.potentialDamage} DMG @ (${sample.coords.x.toFixed(1)}, ${sample.coords.y.toFixed(1)})`,
    };
  }

  const pct = Math.round(sample.successRate * 100);
  const baseLabel = `Ping #${sample.id} (R${sample.roomNumber}): ${sample.damageDealt}/${sample.potentialDamage} DMG (${pct}%) @ (${sample.coords.x.toFixed(1)}, ${sample.coords.y.toFixed(1)})`;

  if (pct >= 85) {
    return {
      className:
        'bg-emerald-400 border-emerald-200/85 shadow-[0_0_5px_rgba(52,211,153,0.45)]',
      label: baseLabel,
    };
  }
  if (pct >= 50) {
    return {
      className: 'bg-teal-500/80 border-teal-300/65',
      label: baseLabel,
    };
  }
  if (pct > 0) {
    return {
      className: 'bg-amber-500/75 border-amber-300/65',
      label: baseLabel,
    };
  }
  return {
    className: 'bg-rose-900/85 border-rose-500/50',
    label: baseLabel,
  };
}

/**
 * Compact header heatmap showing success rate (damage dealt / potential)
 * across the player's last 20 tactical pings.
 */
export const PingAnalyticsHeatmap: React.FC<PingAnalyticsHeatmapProps> = ({
  samples,
}) => {
  const { avgPct, resolvedCount, paddedSlots } = useMemo(() => {
    const recent = samples.slice(-TOTAL_SLOTS);
    const resolved = recent.filter(
      (s) => s.resolved && s.successRate !== null,
    );
    const avg =
      resolved.length > 0
        ? Math.round(
            (resolved.reduce((acc, s) => acc + (s.successRate ?? 0), 0) /
              resolved.length) *
              100,
          )
        : null;

    const slots: Array<PingAnalyticsSample | undefined> = Array.from(
      { length: TOTAL_SLOTS },
      (_, i) => recent[i],
    );
    return {
      avgPct: avg,
      resolvedCount: resolved.length,
      paddedSlots: slots,
    };
  }, [samples]);

  return (
    <div
      data-testid="ping-analytics-heatmap"
      className="flex items-center gap-2 px-2 py-1 rounded-lg bg-[#0b1219]/92 border border-sky-500/35 shrink-0"
      title={
        resolvedCount > 0 && avgPct !== null
          ? `Ping Analytics: ${avgPct}% avg success rate across ${resolvedCount} resolved tactical ping${resolvedCount === 1 ? '' : 's'} (last 20)`
          : 'Ping Analytics: place tactical pings and fire to track damage dealt vs. potential (last 20)'
      }
    >
      <div className="flex flex-col leading-none">
        <span className="text-[9px] font-bold uppercase tracking-wider text-sky-300">
          Ping Map
        </span>
        <span className="text-[11px] font-bold tabular-nums text-emerald-300 mt-0.5">
          {avgPct !== null ? `${avgPct}%` : '—'}
          <span className="text-[9px] font-normal text-slate-400 ml-1">
            {samples.length}/20
          </span>
        </span>
      </div>

      <div
        className="grid grid-cols-10 gap-[2px]"
        role="img"
        aria-label={
          avgPct !== null
            ? `Tactical ping heatmap: ${avgPct}% average success across ${resolvedCount} pings`
            : 'Tactical ping heatmap: no pings recorded yet'
        }
      >
        {paddedSlots.map((sample, idx) => {
          const { className, label } = cellStyleForSample(sample);
          return (
            <span
              key={sample ? `ping-${sample.id}` : `empty-${idx}`}
              data-testid="ping-heatmap-cell"
              data-state={
                !sample
                  ? 'empty'
                  : !sample.resolved
                    ? 'pending'
                    : 'resolved'
              }
              title={label}
              className={`w-2.5 h-2.5 rounded-[2px] border transition-colors ${className}`}
            />
          );
        })}
      </div>
    </div>
  );
};
