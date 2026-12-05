import { useState } from 'react';
import type { MonthlyCashFlowPoint } from '../../types/finance';
import type { CategoryBarItem } from '../../utils/finance';
import { formatBRL } from '../../utils/format';

/**
 * Clean vertical bar chart comparing Receitas vs Despesas by period (month).
 */
export function PeriodBarChart({
  data,
  selectedMonthKey,
  onSelectMonth,
}: {
  data: MonthlyCashFlowPoint[];
  selectedMonthKey: string;
  onSelectMonth?: (monthKey: string) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 680;
  const height = 250;
  const pad = { top: 20, right: 16, bottom: 34, left: 72 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    1000,
    ...data.flatMap((d) => [d.incomes, d.totalOutflows]),
  );
  const niceMax = Math.ceil(maxVal / 1000) * 1000;
  const yScale = (v: number) => pad.top + innerH - (v / niceMax) * innerH;
  const slotW = innerW / Math.max(1, data.length);
  const barW = Math.min(28, Math.max(8, slotW * 0.3));

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(niceMax * t));
  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="relative">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500" aria-hidden="true" />
            Receitas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-rose-500" aria-hidden="true" />
            Despesas
          </span>
        </div>

        {hovered ? (
          <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {hovered.label}:{' '}
            <span className="text-emerald-600 dark:text-emerald-400">
              +{formatBRL(hovered.incomes)}
            </span>{' '}
            ·{' '}
            <span className="text-rose-600 dark:text-rose-400">
              -{formatBRL(hovered.totalOutflows)}
            </span>
          </div>
        ) : (
          <span>Clique em um mês para selecionar</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Gráfico de barras comparando receitas e despesas por período"
      >
        {yTicks.map((tick) => {
          const y = yScale(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                className={
                  tick === 0
                    ? 'stroke-slate-300 dark:stroke-slate-700'
                    : 'stroke-slate-200 dark:stroke-slate-800/80'
                }
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
              <text
                x={pad.left - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono tabular-nums"
              >
                {tick === 0 ? 'R$ 0' : formatBRL(tick, { compact: true })}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const slotX = pad.left + slotW * idx;
          const cx = slotX + slotW / 2;
          const isSelected = d.monthKey === selectedMonthKey;
          const isHovered = hoveredIdx === idx;

          const incomeH = (d.incomes / niceMax) * innerH;
          const expenseH = (d.totalOutflows / niceMax) * innerH;
          const gap = Math.max(2, Math.min(4, slotW * 0.05));

          return (
            <g
              key={d.monthKey}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectMonth?.(d.monthKey)}
            >
              {(isSelected || isHovered) && (
                <rect
                  x={slotX + 4}
                  y={pad.top - 4}
                  width={Math.max(0, slotW - 8)}
                  height={innerH + 8}
                  rx={8}
                  className={
                    isSelected
                      ? 'fill-emerald-500/8 dark:fill-emerald-500/10'
                      : 'fill-slate-100/80 dark:fill-slate-800/40'
                  }
                />
              )}

              {/* Receitas bar */}
              <rect
                x={cx - barW - gap / 2}
                y={pad.top + innerH - incomeH}
                width={barW}
                height={Math.max(0, incomeH)}
                rx={4}
                fill="#10B981"
                fillOpacity={d.isProjected ? 0.55 : 0.95}
              />

              {/* Despesas bar */}
              <rect
                x={cx + gap / 2}
                y={pad.top + innerH - expenseH}
                width={barW}
                height={Math.max(0, expenseH)}
                rx={4}
                fill="#F43F5E"
                fillOpacity={d.isProjected ? 0.55 : 0.9}
              />

              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className={`text-[11px] font-medium ${
                  isSelected
                    ? 'fill-emerald-700 dark:fill-emerald-400 font-semibold'
                    : 'fill-slate-500 dark:fill-slate-400'
                }`}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Clean horizontal bar chart for Receitas e Despesas por Categoria.
 */
export function CategoryBarChart({
  items,
  emptyMessage = 'Nenhum lançamento registrado neste período.',
}: {
  items: CategoryBarItem[];
  emptyMessage?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <p className="text-xs text-slate-500 dark:text-slate-400">{emptyMessage}</p>
      </div>
    );
  }

  const maxAmount = Math.max(1, ...items.map((item) => item.amount));

  return (
    <div className="space-y-3.5" role="list" aria-label="Gráfico de barras por categoria">
      {items.map((item) => {
        const widthPct = Math.max(2, (item.amount / maxAmount) * 100);
        const isIncome = item.kind === 'income';
        const barColor = item.color || (isIncome ? '#10B981' : '#F43F5E');

        return (
          <div key={`${item.kind}-${item.categoryId}`} role="listitem" className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: barColor }}
                  aria-hidden="true"
                />
                <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                  {item.name}
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
                  {isIncome ? 'Receita' : 'Despesa'} · {item.count}{' '}
                  {item.count === 1 ? 'item' : 'itens'}
                </span>
              </div>

              <div className="font-mono tabular-nums text-right shrink-0">
                <span
                  className={`font-semibold ${
                    isIncome
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {isIncome ? '+' : '-'}
                  {formatBRL(item.amount)}
                </span>
                <span className="ml-1.5 text-slate-400 dark:text-slate-500">
                  ({item.sharePercent.toFixed(0)}%)
                </span>
              </div>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800/90">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{ width: `${Math.min(100, widthPct)}%`, backgroundColor: barColor }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
