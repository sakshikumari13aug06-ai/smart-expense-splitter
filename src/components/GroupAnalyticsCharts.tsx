"use client";

import { useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatCents,
  type CategorySummary,
  type MemberBalance,
  type TimelinePoint,
} from "@/lib/accounting";

interface GroupAnalyticsChartsProps {
  currency: string;
  totalExpenseCents: number;
  categoryBreakdown: CategorySummary[];
  memberBalances: MemberBalance[];
  timeline: TimelinePoint[];
}

const emptySubscribe = () => () => {};

export function GroupAnalyticsCharts({
  currency,
  totalExpenseCents,
  categoryBreakdown,
  memberBalances,
  timeline,
}: GroupAnalyticsChartsProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const pieData = categoryBreakdown.map((c) => ({
    name: c.label,
    value: c.amountCents / 100,
    cents: c.amountCents,
    color: c.color,
    percentage: c.percentage,
    count: c.count,
  }));

  const memberBarData = memberBalances.map((m) => ({
    name: m.displayName.split(" ")[0],
    fullName: m.displayName,
    paid: Number((m.paidCents / 100).toFixed(2)),
    share: Number((m.owedCents / 100).toFixed(2)),
  }));

  const timelineData = timeline.map((pt) => ({
    label: pt.label,
    amount: Number((pt.amountCents / 100).toFixed(2)),
    cents: pt.amountCents,
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Category Spending Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Spending by Category
            </h3>
            <p className="text-xs text-slate-500">
              Visual breakdown across {categoryBreakdown.length} categories
            </p>
          </div>
          <span className="tabular-nums text-xs font-semibold text-slate-700">
            {formatCents(totalExpenseCents, currency)}
          </span>
        </div>

        {categoryBreakdown.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-sm text-slate-400">
            Add expenses to visualize category breakdown.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 sm:items-center">
            <div className="h-52 w-full min-w-0">
              {mounted && (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) =>
                        formatCents(Math.round(Number(val) * 100), currency)
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <ul className="space-y-2.5">
              {categoryBreakdown.map((c) => (
                <li key={c.category}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: c.color }}
                      />
                      {c.label}
                    </span>
                    <span className="tabular-nums font-semibold text-slate-900">
                      {c.percentage}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, c.percentage)}%`,
                        backgroundColor: c.color,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Paid vs Fair Share Bar Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Paid Out-of-Pocket vs. Fair Share
            </h3>
            <p className="text-xs text-slate-500">
              Gaps between green and slate bars determine net settlements
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
              Paid
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-400" />
              Fair Share
            </span>
          </div>
        </div>

        {memberBarData.length === 0 || totalExpenseCents === 0 ? (
          <div className="flex h-64 items-center justify-center text-sm text-slate-400">
            No expense history available yet.
          </div>
        ) : (
          <div className="mt-4 h-56 w-full min-w-0">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={memberBarData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: "#475569" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) =>
                      formatCents(Math.round(Number(val) * 100), currency)
                    }
                  />
                  <Bar
                    dataKey="paid"
                    name="Paid"
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="share"
                    name="Fair Share"
                    fill="#94a3b8"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        )}
      </div>

      {/* Spending Timeline */}
      {timelineData.length > 1 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-12">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daily Expense Timeline
              </h3>
              <p className="text-xs text-slate-500">
                Chronological spend velocity across logged dates
              </p>
            </div>
          </div>
          <div className="mt-4 h-48 w-full min-w-0">
            {mounted && (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={timelineData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: "#475569" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) =>
                      formatCents(Math.round(Number(val) * 100), currency)
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Spent"
                    stroke="#4f46e5"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#spendGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
