import React, { useMemo } from 'react';
import * as d3 from 'd3';

interface DamageSparklineProps {
  /** Up to last 10 shot damage values, ordered oldest -> newest */
  data: readonly number[];
}

const WIDTH = 112;
const HEIGHT = 28;
const PAD_X = 4;
const PAD_Y = 4;

export const DamageSparkline: React.FC<DamageSparklineProps> = ({ data }) => {
  const { linePath, areaPath, points, maxDmg, latestDmg } = useMemo(() => {
    const maxVal = Math.max(3, ...data);
    const count = data.length;
    const xScale = d3
      .scaleLinear()
      .domain([0, Math.max(1, count - 1)])
      .range([PAD_X, WIDTH - PAD_X]);
    const yScale = d3
      .scaleLinear()
      .domain([0, maxVal])
      .range([HEIGHT - PAD_Y, PAD_Y]);

    const lineGen = d3
      .line<number>()
      .x((_, i) => (count === 1 ? WIDTH / 2 : xScale(i)))
      .y((d) => yScale(d))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<number>()
      .x((_, i) => (count === 1 ? WIDTH / 2 : xScale(i)))
      .y0(HEIGHT - PAD_Y)
      .y1((d) => yScale(d))
      .curve(d3.curveMonotoneX);

    const pts = data.map((d, i) => ({
      x: count === 1 ? WIDTH / 2 : xScale(i),
      y: yScale(d),
      value: d,
    }));

    return {
      linePath: count > 1 ? lineGen(data) ?? '' : '',
      areaPath: count > 1 ? areaGen(data) ?? '' : '',
      points: pts,
      maxDmg: count > 0 ? Math.max(...data) : 0,
      latestDmg: count > 0 ? data[count - 1] : 0,
    };
  }, [data]);

  return (
    <div
      className="flex items-center gap-2 px-2 py-1 rounded-lg bg-[#0b1219]/92 border border-slate-800/90 shrink-0"
      title={`Damage over last ${data.length} shot${data.length === 1 ? '' : 's'} (Peak: ${maxDmg} DMG)`}
    >
      <div className="flex flex-col leading-none">
        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
          DMG 10-Shot
        </span>
        <span className="text-[11px] font-bold tabular-nums text-amber-300 mt-0.5">
          {data.length > 0 ? `${latestDmg}` : '—'}
          {maxDmg > 0 && (
            <span className="text-[9px] font-normal text-teal-300 ml-1">
              max {maxDmg}
            </span>
          )}
        </span>
      </div>

      <svg
        width={WIDTH}
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="overflow-visible"
        aria-label="Damage dealt over the last 10 shots"
      >
        <defs>
          <linearGradient id="dmgSparkFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <line
          x1={PAD_X}
          y1={HEIGHT - PAD_Y}
          x2={WIDTH - PAD_X}
          y2={HEIGHT - PAD_Y}
          stroke="#1e293b"
          strokeWidth="1"
        />

        {areaPath && <path d={areaPath} fill="url(#dmgSparkFill)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#2dd4bf"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        )}

        {points.map((pt, idx) => {
          const isPeak = pt.value === maxDmg && maxDmg > 0;
          const isLast = idx === points.length - 1;
          return (
            <circle
              key={idx}
              cx={pt.x}
              cy={pt.y}
              r={isPeak ? 2.6 : isLast ? 2.2 : 1.5}
              fill={isPeak ? '#fbbf24' : isLast ? '#38bdf8' : '#2dd4bf'}
            />
          );
        })}
      </svg>
    </div>
  );
};
