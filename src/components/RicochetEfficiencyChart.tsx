import React from 'react';
import { TrendingUp } from 'lucide-react';
import { RoomEfficiencyRecord } from '../view/arenaSceneController';

export interface RicochetEfficiencyChartProps {
  readonly history: readonly RoomEfficiencyRecord[];
}

/**
 * Compact dual-series trend chart displayed below the Kill Gallery in the Room End modal.
 * Plots total bank count versus total damage dealt across the last 5 completed/attempted rooms
 * so players can see whether higher-bank geometric shots translate into stronger combat output.
 */
export const RicochetEfficiencyChart: React.FC<RicochetEfficiencyChartProps> = ({ history }) => {
  const recent = history.slice(-5);
  const sumBanks = recent.reduce((acc, r) => acc + r.totalBanks, 0);
  const sumDamage = recent.reduce((acc, r) => acc + r.totalDamage, 0);
  const dmgPerBank = sumBanks > 0 ? sumDamage / sumBanks : null;

  const width = 360;
  const height = 114;
  const padLeft = 28;
  const padRight = 32;
  const padTop = 14;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxBanks = Math.max(4, ...recent.map((r) => r.totalBanks));
  const maxDamage = Math.max(10, ...recent.map((r) => r.totalDamage));

  const xForIndex = (idx: number): number => {
    if (recent.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (recent.length - 1)) * plotW;
  };
  const yForBanks = (banks: number): number =>
    padTop + plotH - (Math.max(0, banks) / maxBanks) * plotH;
  const yForDamage = (dmg: number): number =>
    padTop + plotH - (Math.max(0, dmg) / maxDamage) * plotH;

  const bankPoints = recent.map((r, i) => ({
    x: xForIndex(i),
    y: yForBanks(r.totalBanks),
    record: r,
  }));
  const dmgPoints = recent.map((r, i) => ({
    x: xForIndex(i),
    y: yForDamage(r.totalDamage),
    record: r,
  }));

  const bankPolyline = bankPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const dmgPolyline = dmgPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div
      data-testid="ricochet-efficiency-chart"
      className="mb-4 rounded-xl bg-slate-900/90 border border-slate-700/80 p-3"
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
          <TrendingUp className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
          Ricochet Efficiency
        </span>
        <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums">
          <span className="text-slate-400">Last {recent.length}/5 rooms</span>
          <span
            data-testid="ricochet-efficiency-ratio"
            className="px-1.5 py-px rounded bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 font-bold"
          >
            {dmgPerBank !== null ? `${dmgPerBank.toFixed(1)} DMG/bank` : '—'}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 mb-1.5">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-400" aria-hidden="true" />
            <span className="text-sky-300 font-semibold">Banks</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400" aria-hidden="true" />
            <span className="text-amber-300 font-semibold">Total DMG</span>
          </span>
        </div>
        <span className="font-mono text-[9px] text-slate-500">Banks vs. Damage Trend</span>
      </div>

      {recent.length === 0 ? (
        <div className="text-[11px] text-slate-500 py-2 text-center">
          Complete rooms to track Banks vs. Damage efficiency.
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[112px] rounded-lg bg-[#081018] border border-slate-800/90"
          role="img"
          aria-label={`Ricochet Efficiency trend across last ${recent.length} rooms comparing banks versus total damage dealt`}
        >
          {/* Horizontal gridlines */}
          {[0, 0.5, 1].map((frac) => {
            const y = padTop + plotH * (1 - frac);
            return (
              <line
                key={frac}
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
                strokeDasharray={frac === 0 ? undefined : '3 3'}
              />
            );
          })}

          {/* Left Y-Axis (Banks) & Right Y-Axis (Damage) scale ticks */}
          <text
            x={padLeft - 4}
            y={padTop + 4}
            textAnchor="end"
            fill="#7dd3fc"
            fontSize="8.5"
            fontFamily="monospace"
          >
            {maxBanks}B
          </text>
          <text
            x={padLeft - 4}
            y={padTop + plotH + 3}
            textAnchor="end"
            fill="#475569"
            fontSize="8"
            fontFamily="monospace"
          >
            0
          </text>
          <text
            x={width - padRight + 4}
            y={padTop + 4}
            textAnchor="start"
            fill="#fcd34d"
            fontSize="8.5"
            fontFamily="monospace"
          >
            {maxDamage}D
          </text>
          <text
            x={width - padRight + 4}
            y={padTop + plotH + 3}
            textAnchor="start"
            fill="#475569"
            fontSize="8"
            fontFamily="monospace"
          >
            0
          </text>

          {/* Subtle translucent damage bars per room */}
          {dmgPoints.map((pt, idx) => {
            const barH = Math.max(2, padTop + plotH - pt.y);
            return (
              <rect
                key={`bar-${pt.record.id}-${idx}`}
                x={pt.x - 8}
                y={pt.y}
                width={16}
                height={barH}
                rx={2}
                fill="#f59e0b"
                opacity={0.14}
              />
            );
          })}

          {/* Total Damage trend line */}
          {dmgPoints.length >= 2 && (
            <polyline
              points={dmgPolyline}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Total Banks trend line */}
          {bankPoints.length >= 2 && (
            <polyline
              points={bankPolyline}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2"
              strokeDasharray="4 2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Nodes & X-Axis room labels */}
          {recent.map((record, idx) => {
            const bx = bankPoints[idx].x;
            const by = bankPoints[idx].y;
            const dy = dmgPoints[idx].y;
            const isLatest = idx === recent.length - 1;
            const label = `R${record.roomNumber}`;

            return (
              <g key={record.id} data-testid="ricochet-efficiency-point">
                <title>
                  {`Room ${record.roomNumber} (${record.roomName}): ${record.totalBanks} banks → ${record.totalDamage} DMG (${record.cleared ? 'Cleared' : 'Failed'})`}
                </title>
                {/* Damage circle node */}
                <circle
                  cx={bx}
                  cy={dy}
                  r={isLatest ? 4 : 3.2}
                  fill="#fbbf24"
                  stroke="#081018"
                  strokeWidth="1.2"
                />
                {/* Banks circle node */}
                <circle
                  cx={bx}
                  cy={by}
                  r={isLatest ? 3.8 : 3}
                  fill="#38bdf8"
                  stroke="#081018"
                  strokeWidth="1.2"
                />
                {/* Compact numeric values above/beside latest or single point */}
                <text
                  x={bx}
                  y={height - 8}
                  textAnchor="middle"
                  fill={isLatest ? '#e2e8f0' : '#94a3b8'}
                  fontSize="9"
                  fontWeight={isLatest ? '700' : '500'}
                  fontFamily="monospace"
                >
                  {label}
                </text>
                <circle
                  cx={bx + 12}
                  cy={height - 11}
                  r={2}
                  fill={record.cleared ? '#34d399' : '#fb7185'}
                />
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};
