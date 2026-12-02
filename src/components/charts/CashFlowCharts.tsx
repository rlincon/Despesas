import { useState } from 'react';
import type {
  CategoryBreakdownItem,
  DailyBalancePoint,
  FutureCommitmentPoint,
  MonthlyCashFlowPoint,
} from '../../types/finance';
import { formatBRL, formatShortDate } from '../../utils/format';

export function MonthlyCashFlowChart({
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
  const height = 270;
  const pad = { top: 24, right: 20, bottom: 38, left: 74 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    1000,
    ...data.flatMap((d) => [d.incomes, d.totalOutflows, Math.abs(d.net)]),
  );
  const niceMax = Math.ceil(maxVal / 1000) * 1000;
  const yScale = (v: number) => pad.top + innerH - (v / niceMax) * innerH;
  const slotW = innerW / Math.max(1, data.length);
  const barW = Math.min(26, slotW * 0.28);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(niceMax * t));

  const netLinePath = data
    .map((d, idx) => {
      const cx = pad.left + slotW * idx + slotW / 2;
      const cy = yScale(Math.max(0, d.net));
      return `${idx === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    })
    .join(' ');

  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500" aria-hidden="true" />
            Entradas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-slate-600 dark:bg-slate-400" aria-hidden="true" />
            Despesas diretas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-amber-500" aria-hidden="true" />
            Faturas de cartão
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-emerald-400" aria-hidden="true" />
            Saldo líquido
          </span>
        </div>
        {hovered ? (
          <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {hovered.label}: +{formatBRL(hovered.incomes)} · -{formatBRL(hovered.totalOutflows)} ·{' '}
            <span
              className={
                hovered.net >= 0
                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                  : 'text-rose-600 dark:text-rose-400 font-medium'
              }
            >
              {formatBRL(hovered.net, { signed: true })}
            </span>
          </div>
        ) : (
          <span>Passe o cursor ou clique em um mês</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Gráfico de fluxo de caixa mensal comparando entradas, despesas diretas e faturas de cartão"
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
                    : 'stroke-slate-200 dark:stroke-slate-800/90'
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
          const directH = (d.directExpenses / niceMax) * innerH;
          const cardH = (d.cardInvoices / niceMax) * innerH;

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
                  x={slotX + 6}
                  y={pad.top - 6}
                  width={slotW - 12}
                  height={innerH + 10}
                  rx={8}
                  className={
                    isSelected
                      ? 'fill-emerald-500/10 dark:fill-emerald-500/10'
                      : 'fill-slate-100/80 dark:fill-slate-800/50'
                  }
                />
              )}

              {/* Incomes bar */}
              <rect
                x={cx - barW - 3}
                y={pad.top + innerH - incomeH}
                width={barW}
                height={Math.max(0, incomeH)}
                rx={4}
                fill={d.isProjected ? '#34D399' : '#10B981'}
                fillOpacity={d.isProjected ? 0.65 : 1}
              />

              {/* Stacked Outflows bar: Direct Expenses (bottom) + Card Invoices (top) */}
              <rect
                x={cx + 3}
                y={pad.top + innerH - directH}
                width={barW}
                height={Math.max(0, directH)}
                rx={cardH > 0 ? 0 : 4}
                className={
                  d.isProjected
                    ? 'fill-slate-400/70 dark:fill-slate-500/70'
                    : 'fill-slate-700 dark:fill-slate-400'
                }
              />
              {cardH > 0 && (
                <rect
                  x={cx + 3}
                  y={pad.top + innerH - directH - cardH}
                  width={barW}
                  height={Math.max(0, cardH)}
                  rx={4}
                  fill={d.isProjected ? '#FBBF24' : '#F59E0B'}
                  fillOpacity={d.isProjected ? 0.7 : 1}
                />
              )}

              <text
                x={cx}
                y={height - 14}
                textAnchor="middle"
                className={`text-[11px] font-medium ${
                  isSelected
                    ? 'fill-emerald-700 dark:fill-emerald-400 font-semibold'
                    : 'fill-slate-500 dark:fill-slate-400'
                }`}
              >
                {d.label}
              </text>
              {d.isProjected && (
                <text
                  x={cx}
                  y={height - 2}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[9px]"
                >
                  previsto
                </text>
              )}
            </g>
          );
        })}

        {/* Net positive trend line */}
        {data.length > 1 && (
          <path
            d={netLinePath}
            fill="none"
            stroke="#10B981"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {data.map((d, idx) => {
          const cx = pad.left + slotW * idx + slotW / 2;
          const cy = yScale(Math.max(0, d.net));
          return (
            <circle
              key={`pt-${d.monthKey}`}
              cx={cx}
              cy={cy}
              r={hoveredIdx === idx ? 4.5 : 3}
              fill={d.net >= 0 ? '#10B981' : '#FB7185'}
              className="stroke-white dark:stroke-[#111827] pointer-events-none"
              strokeWidth={1.5}
            />
          );
        })}
      </svg>
    </div>
  );
}

export function DailyBalanceChart({
  data,
  referenceDate,
}: {
  data: DailyBalancePoint[];
  referenceDate: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 680;
  const height = 250;
  const pad = { top: 28, right: 20, bottom: 32, left: 78 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  if (data.length === 0) return null;

  const balances = data.map((d) => d.balance);
  const rawMin = Math.min(0, ...balances);
  const rawMax = Math.max(1000, ...balances);
  const roughStep = (rawMax - rawMin) / 4;
  const niceStep =
    roughStep <= 500
      ? 500
      : roughStep <= 1000
        ? 1000
        : roughStep <= 2500
          ? 2500
          : roughStep <= 5000
            ? 5000
            : Math.ceil(roughStep / 5000) * 5000;
  const minVal = Math.floor(rawMin / niceStep) * niceStep;
  const maxVal = Math.ceil(rawMax / niceStep) * niceStep;
  const span = Math.max(niceStep, maxVal - minVal);

  const xScale = (idx: number) =>
    pad.left + (data.length > 1 ? (idx / (data.length - 1)) * innerW : innerW / 2);
  const yScale = (val: number) => pad.top + innerH - ((val - minVal) / span) * innerH;

  const linePath = data
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xScale(idx).toFixed(1)} ${yScale(pt.balance).toFixed(1)}`)
    .join(' ');

  const zeroY = yScale(0);
  const areaPath = `${linePath} L ${xScale(data.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${xScale(0).toFixed(1)} ${zeroY.toFixed(1)} Z`;

  const tickCount = Math.round(span / niceStep);
  const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => minVal + i * niceStep);
  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;
  const todayIdx = data.findIndex((d) => d.date === referenceDate);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>Saldo acumulado previsto nas contas correntes ao longo do mês</span>
        {hovered ? (
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {formatShortDate(hovered.date)}: Saldo{' '}
            <strong
              className={
                hovered.balance >= 0
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              {formatBRL(hovered.balance)}
            </strong>
            {hovered.inflows > 0 ? ` · +${formatBRL(hovered.inflows)}` : ''}
            {hovered.outflows > 0 ? ` · -${formatBRL(hovered.outflows)}` : ''}
          </span>
        ) : (
          <span>Passe o cursor sobre os dias para ver movimentações</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Evolução diária do saldo bancário no mês selecionado"
      >
        <defs>
          <linearGradient id="dailyBalanceFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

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
                    ? 'stroke-slate-400 dark:stroke-slate-600'
                    : 'stroke-slate-200 dark:stroke-slate-800/90'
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

        <path d={areaPath} fill="url(#dailyBalanceFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#10B981"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />

        {todayIdx >= 0 && (
          <g>
            <line
              x1={xScale(todayIdx)}
              x2={xScale(todayIdx)}
              y1={pad.top}
              y2={pad.top + innerH}
              stroke="#10B981"
              strokeDasharray="3 3"
              strokeOpacity={0.6}
            />
            <text
              x={xScale(todayIdx)}
              y={pad.top - 10}
              textAnchor="middle"
              className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-semibold"
            >
              Hoje
            </text>
          </g>
        )}

        {data.map((pt, idx) => {
          const cx = xScale(idx);
          const cy = yScale(pt.balance);
          const showLabel =
            pt.day === 1 || (pt.day % 5 === 0 && pt.day <= data.length - 3) || pt.day === data.length;
          const hasActivity = pt.inflows > 0 || pt.outflows > 0;

          return (
            <g
              key={pt.date}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <rect
                x={cx - innerW / data.length / 2}
                y={pad.top}
                width={innerW / data.length}
                height={innerH}
                fill="transparent"
                className="cursor-crosshair"
              />
              {(hasActivity || hoveredIdx === idx) && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={hoveredIdx === idx ? 4.5 : 2.8}
                  fill={pt.balance < 0 ? '#FB7185' : '#10B981'}
                  className="stroke-white dark:stroke-[#111827] pointer-events-none"
                  strokeWidth={1.5}
                />
              )}
              {showLabel && (
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {String(pt.day).padStart(2, '0')}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function CategoryDonutChart({
  items,
  total,
}: {
  items: CategoryBreakdownItem[];
  total: number;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const size = 196;
  const strokeWidth = 26;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const activeItem = items.find((i) => i.categoryId === activeId) ?? null;

  let cumulative = 0;

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label="Distribuição percentual de despesas por categoria"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className="stroke-slate-100 dark:stroke-slate-800"
            strokeWidth={strokeWidth}
          />
          {items.map((item) => {
            const fraction = total > 0 ? item.amount / total : 0;
            const dash = fraction * circumference;
            const gap = circumference - dash;
            const offset = -cumulative * circumference;
            cumulative += fraction;
            const isActive = activeId === item.categoryId;

            return (
              <circle
                key={item.categoryId}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth={isActive ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${Math.max(0, dash - 1.5)} ${gap + 1.5}`}
                strokeDashoffset={offset}
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setActiveId(item.categoryId)}
                onMouseLeave={() => setActiveId(null)}
              />
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-5">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-full">
            {activeItem ? activeItem.name : 'Total do mês'}
          </span>
          <span className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatBRL(activeItem ? activeItem.amount : total)}
          </span>
          {activeItem && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {activeItem.sharePercent.toFixed(1)}%
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function FutureCommitmentsChart({ data }: { data: FutureCommitmentPoint[] }) {
  const maxTotal = Math.max(500, ...data.map((d) => d.total));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500" aria-hidden="true" />
          Contas fixas mensais
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-sky-500" aria-hidden="true" />
          Parcelas em conta
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-amber-500" aria-hidden="true" />
          Parcelas no cartão
        </span>
      </div>

      <div className="space-y-3">
        {data.map((row) => {
          const fixedPct = (row.fixedBills / maxTotal) * 100;
          const instPct = (row.installments / maxTotal) * 100;
          const cardPct = (row.cardInstallments / maxTotal) * 100;

          return (
            <div key={row.monthKey} className="grid grid-cols-[54px_1fr_110px] items-center gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {row.label}
              </span>
              <div className="h-5 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800/80 flex">
                {fixedPct > 0 && (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-200"
                    style={{ width: `${fixedPct}%` }}
                    title={`Fixas: ${formatBRL(row.fixedBills)}`}
                  />
                )}
                {instPct > 0 && (
                  <div
                    className="h-full bg-sky-500 transition-all duration-200"
                    style={{ width: `${instPct}%` }}
                    title={`Parcelas em conta: ${formatBRL(row.installments)}`}
                  />
                )}
                {cardPct > 0 && (
                  <div
                    className="h-full bg-amber-500 transition-all duration-200"
                    style={{ width: `${cardPct}%` }}
                    title={`Parcelas no cartão: ${formatBRL(row.cardInstallments)}`}
                  />
                )}
              </div>
              <span className="text-right font-mono text-xs font-medium tabular-nums text-slate-800 dark:text-slate-200">
                {formatBRL(row.total)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
