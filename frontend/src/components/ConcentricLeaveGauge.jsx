import React from 'react';

const DEFAULT_COLORS = ['#B4531C', '#E39A6B', '#2F3A45', '#F0C7A5'];

/**
 * Concentric Semicircle Gauge for Leave by Type
 * - Outer ring = largest leave type
 * - Faint peach track (#F0C7A5 at 35%)
 * - Round-capped filled arc = days / total
 * - Total days in center with "days total"
 * - Legend on right with type, days, and share %
 */
export default function ConcentricLeaveGauge({
  data = [],
  width = 240,
  colors = DEFAULT_COLORS,
  takeaway = null,
  className = '',
}) {
  // Sort descending by days so outer ring is largest type
  const sortedData = [...data]
    .filter((d) => Number(d.days) > 0)
    .sort((a, b) => Number(b.days) - Number(a.days));

  const totalDays = sortedData.reduce((sum, d) => sum + Number(d.days || 0), 0);

  if (totalDays === 0) {
    return (
      <div className={`py-3 px-3 text-sm text-[#5B6470] bg-white/50 rounded-xl border border-[#E8DCC4]/50 text-center ${className}`}>
        No leave recorded this month
      </div>
    );
  }

  // Geometry
  const cx = width / 2;
  const strokeWidth = sortedData.length > 2 ? 8 : 10;
  const ringGap = 6;
  const maxRadius = Math.min(cx - strokeWidth - 4, 92);
  const cy = maxRadius + strokeWidth + 8;
  const height = cy + 24;

  return (
    <div className={`flex flex-col sm:flex-row items-center gap-4 ${className}`}>
      {/* SVG Semicircle Gauge */}
      <div className="flex-shrink-0 flex items-center justify-center">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="overflow-visible"
          data-testid="concentric-leave-gauge"
        >
          {sortedData.map((item, idx) => {
            const days = Number(item.days || 0);
            const fraction = days / totalDays;
            const radius = maxRadius - idx * (strokeWidth + ringGap);
            const semicircleLength = Math.PI * radius;
            const arcLength = fraction * semicircleLength;
            const strokeColor = colors[idx % colors.length];

            const pathD = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;

            return (
              <g key={item.leave_type || idx}>
                {/* Background track in faint peach (35%) */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="#F0C7A5"
                  strokeOpacity="0.35"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                />
                {/* Filled arc */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${arcLength} ${semicircleLength}`}
                  strokeDashoffset="0"
                  className="transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  data-testid={`gauge-ring-${item.leave_type}`}
                  data-leave-type={item.leave_type}
                  data-days={days}
                  data-fraction={fraction.toFixed(3)}
                  data-arc-length={arcLength.toFixed(2)}
                  data-semicircle-length={semicircleLength.toFixed(2)}
                />
              </g>
            );
          })}

          {/* Center text */}
          <text
            x={cx}
            y={cy - 6}
            textAnchor="middle"
            className="text-2xl font-bold fill-[#1F2933]"
            data-testid="gauge-total-days"
          >
            {totalDays}
          </text>
          <text
            x={cx}
            y={cy + 12}
            textAnchor="middle"
            className="text-[10px] font-semibold uppercase tracking-wider fill-[#5B6470]"
          >
            days total
          </text>
        </svg>
      </div>

      {/* Legend on the right */}
      <div className="flex-1 w-full space-y-2">
        {sortedData.map((item, idx) => {
          const days = Number(item.days || 0);
          const pct = Math.round((days / totalDays) * 100);
          const color = colors[idx % colors.length];

          return (
            <div
              key={item.leave_type || idx}
              className="flex items-center justify-between text-xs py-1 border-b border-[#E8DCC4]/40 last:border-0"
              data-testid={`gauge-legend-${item.leave_type}`}
            >
              <div className="flex items-center gap-2 truncate">
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="capitalize font-semibold text-[#1F2933] truncate">
                  {item.leave_type}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                <span className="font-bold text-[#1F2933]">{days} d</span>
                <span className="text-[#5B6470] text-[11px] font-medium w-8 text-right">
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}

        {takeaway && (
          <div className="text-[11px] text-[#B4531C] font-semibold pt-1">
            {takeaway}
          </div>
        )}
      </div>
    </div>
  );
}
