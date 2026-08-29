import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';
import {
  Package, AlertTriangle, TrendingUp, IndianRupee, Cpu,
  RefreshCw, ArrowUpRight, ArrowDownRight, ChevronRight, Brain
} from 'lucide-react';
import { motion as m } from 'framer-motion';
import {
  historicalSales, forecastData, combinedChartData, categoryData,
  inventoryStatus, aiInsights, kpiData, MACHINES
} from '../data/mockData';
import {
  AnimatedNumber, Sparkline, StatusBadge, CustomTooltip, PageHeader, ProgressBar
} from '../components/ui';

const CARD_VARIANTS = {
  hidden: { opacity: 0, y: 20 },
  visible: (i) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.08, duration: 0.4, ease: 'easeOut' }
  }),
};

const kpis = [
  {
    label: 'Forecasted Units (Q3)',
    value: kpiData.forecastedUnitsNextQuarter.value,
    change: kpiData.forecastedUnitsNextQuarter.change,
    sparkline: kpiData.forecastedUnitsNextQuarter.sparkline,
    icon: Package,
    prefix: '',
    suffix: ' units',
    color: '#0F4C81',
    bg: 'bg-navy-50',
    iconBg: 'gradient-navy',
    up: true,
  },
  {
    label: 'Stockout Risk Models',
    value: kpiData.stockoutRiskModels.value,
    change: Math.abs(kpiData.stockoutRiskModels.change),
    sparkline: kpiData.stockoutRiskModels.sparkline,
    icon: AlertTriangle,
    prefix: '',
    suffix: ' models',
    color: '#dc2626',
    bg: 'bg-red-50',
    iconBg: 'bg-red-500',
    up: false,
    inverted: true,
    sub: kpiData.stockoutRiskModels.models.join(', '),
  },
  {
    label: 'Overproduced Models',
    value: kpiData.overproducedModels.value,
    change: Math.abs(kpiData.overproducedModels.change),
    sparkline: kpiData.overproducedModels.sparkline,
    icon: TrendingUp,
    prefix: '',
    suffix: ' models',
    color: '#ea580c',
    bg: 'bg-orange-50',
    iconBg: 'bg-orange-500',
    up: false,
    inverted: true,
    sub: kpiData.overproducedModels.models.join(', '),
  },
  {
    label: 'Est. Cost Savings (₹)',
    value: Math.round(kpiData.estimatedCostSavings.value / 100000),
    change: kpiData.estimatedCostSavings.change,
    sparkline: kpiData.estimatedCostSavings.sparkline.map(v => Math.round(v / 100000)),
    icon: IndianRupee,
    prefix: '₹',
    suffix: 'L',
    color: '#059669',
    bg: 'bg-emerald-50',
    iconBg: 'bg-emerald-500',
    up: true,
  },
];

// Rotating AI insights for panel
const ROTATING_INSIGHTS = [
  { text: 'Demand for AXS15 Washer Extractor expected to increase 18% in Q3.', icon: '📈', color: 'navy' },
  { text: 'Recommend increasing production of D80 by 38 units immediately.', icon: '⚠️', color: 'red' },
  { text: 'Hospital segment driving demand — South India leads with 32% share.', icon: '🏥', color: 'teal' },
  { text: 'Bearing inventory needs replenishment. Order 430 units this week.', icon: '⚙️', color: 'purple' },
  { text: 'AXE20 at stockout risk. 4-week coverage only. Ramp production.', icon: '🚨', color: 'red' },
  { text: 'TW300 long-lead item. Start production by Aug 3 for Oct delivery.', icon: '🏭', color: 'navy' },
  { text: 'Estimated ₹72L cost savings possible with bulk steel procurement.', icon: '💰', color: 'green' },
];

export default function Dashboard() {
  const [insightIndex, setInsightIndex] = useState(0);
  const [lastUpdated] = useState(new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }));

  useEffect(() => {
    const timer = setInterval(() => {
      setInsightIndex(i => (i + 1) % ROTATING_INSIGHTS.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  // Prepare chart data
  const chartData = [
    ...historicalSales.slice(-12).map(d => ({
      month: d.month,
      Historical: d.total,
      Forecast: null,
      Upper: null,
      Lower: null,
    })),
    ...forecastData.map(d => ({
      month: d.month,
      Historical: null,
      Forecast: d.total,
      Upper: d.totalHigh,
      Lower: d.totalLow,
    })),
  ];

  const productionHealth = inventoryStatus.map(inv => {
    const machine = MACHINES.find(m => m.id === inv.machineId);
    return { ...inv, machine };
  });

  const colorMap = {
    navy: { bg: 'bg-navy-50', text: 'text-navy-900', border: 'border-navy-200' },
    teal: { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' },
    red: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' },
    purple: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
    green: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  };

  return (
    <div>
      {/* Page Header */}
      <PageHeader
        title="Executive Dashboard"
        subtitle={`AI-Powered Production Intelligence · Last updated: ${lastUpdated}`}
        icon={Brain}
        actions={
          <button className="btn-secondary text-xs">
            <RefreshCw size={14} />
            Refresh
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {kpis.map((kpi, i) => {
          const Icon = kpi.icon;
          const isUp = kpi.up;
          return (
            <motion.div
              key={kpi.label}
              custom={i}
              variants={CARD_VARIANTS}
              initial="hidden"
              animate="visible"
              className="card p-5 card-hover cursor-pointer"
            >
              <div className="flex items-start justify-between mb-3">
                <div className={`w-10 h-10 ${kpi.iconBg} rounded-xl flex items-center justify-center`}>
                  <Icon size={20} className="text-white" />
                </div>
                <Sparkline data={kpi.sparkline} color={kpi.color} height={28} />
              </div>
              <p className="text-2xl font-bold text-gray-900 mb-1">
                <AnimatedNumber value={kpi.value} prefix={kpi.prefix} suffix={kpi.suffix} />
              </p>
              <p className="text-xs text-gray-500 font-medium mb-2">{kpi.label}</p>
              {kpi.sub && (
                <p className="text-xs text-gray-400 mb-2 truncate">{kpi.sub}</p>
              )}
              <div className={`flex items-center gap-1 text-xs font-semibold ${
                (isUp ? !kpi.inverted : kpi.inverted) ? 'text-emerald-600' : 'text-red-600'
              }`}>
                {isUp
                  ? <ArrowUpRight size={13} />
                  : <ArrowDownRight size={13} />
                }
                <span>{kpi.change}% vs last quarter</span>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 mb-5">
        {/* Forecast Overview Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.4 }}
          className="card p-5 xl:col-span-2"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="section-title">Demand Forecast Overview</h2>
              <p className="text-xs text-gray-500 mt-0.5">Historical orders vs AI-predicted demand with 88% confidence interval</p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-navy-900 inline-block rounded" />Historical</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-teal-500 inline-block rounded" />Forecast</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-2 bg-teal-100 inline-block rounded opacity-70" />Confidence</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="histGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0F4C81" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#0F4C81" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="foreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#14B8A6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="confGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.12} />
                  <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine x="Jul-26" stroke="#e2e8f0" strokeDasharray="4 4" label={{ value: 'Today', fontSize: 10, fill: '#94a3b8' }} />
              <Area type="monotone" dataKey="Upper" stroke="none" fill="url(#confGrad)" name="Upper Bound" />
              <Area type="monotone" dataKey="Lower" stroke="none" fill="#fff" name="Lower Bound" />
              <Area type="monotone" dataKey="Historical" stroke="#0F4C81" strokeWidth={2} fill="url(#histGrad)" dot={false} name="Historical" connectNulls />
              <Area type="monotone" dataKey="Forecast" stroke="#14B8A6" strokeWidth={2} strokeDasharray="6 3" fill="url(#foreGrad)" dot={false} name="Forecast" connectNulls />
            </AreaChart>
          </ResponsiveContainer>
        </motion.div>

        {/* AI Insights Panel */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.4 }}
          className="card p-5 flex flex-col"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="section-title">AI Insights</h2>
            <span className="text-xs bg-teal-50 text-teal-700 font-semibold px-2 py-0.5 rounded-full border border-teal-200">
              Live
            </span>
          </div>

          {/* Rotating insight */}
          <div className="flex-shrink-0 h-24 relative overflow-hidden mb-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={insightIndex}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.4 }}
                className="absolute inset-0 p-4 bg-gradient-to-br from-navy-50 to-teal-50 rounded-xl border border-navy-100"
              >
                <div className="flex gap-3 items-start">
                  <span className="text-2xl">{ROTATING_INSIGHTS[insightIndex].icon}</span>
                  <p className="text-sm text-gray-700 leading-relaxed font-medium">
                    {ROTATING_INSIGHTS[insightIndex].text}
                  </p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Dot indicators */}
          <div className="flex gap-1 justify-center mb-4">
            {ROTATING_INSIGHTS.map((_, i) => (
              <button
                key={i}
                onClick={() => setInsightIndex(i)}
                className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
                  i === insightIndex ? 'bg-navy-900 w-3' : 'bg-gray-300'
                }`}
              />
            ))}
          </div>

          {/* Category Donut */}
          <div>
            <p className="text-xs font-semibold text-gray-600 mb-3">Category Distribution (24M)</p>
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={70}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, n) => [v + ' units', n]}
                  contentStyle={{ borderRadius: 8, fontSize: 12, border: '1px solid #e2e8f0' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-1">
              {categoryData.slice(0, 6).map(cat => (
                <div key={cat.name} className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="text-xs text-gray-600 truncate">{cat.name}</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Production Health Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5, duration: 0.4 }}
        className="card overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="section-title">Production Health Monitor</h2>
            <p className="text-xs text-gray-500 mt-0.5">Real-time inventory and production status across all machine models</p>
          </div>
          <button className="btn-secondary text-xs">
            <ChevronRight size={14} />
            View Full Plan
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full data-table">
            <thead>
              <tr>
                <th>Machine Model</th>
                <th>Category</th>
                <th>Current Stock</th>
                <th>Q3 Forecast</th>
                <th>Lead Time</th>
                <th>In Production</th>
                <th>Coverage</th>
                <th>Health</th>
              </tr>
            </thead>
            <tbody>
              {productionHealth.map((row, i) => {
                const coverage = Math.round(((row.currentStock + row.inProduction) / row.forecastQ) * 100);
                return (
                  <motion.tr
                    key={row.machineId}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.5 + i * 0.05 }}
                    className="cursor-pointer hover:bg-gray-50/60 transition-colors"
                  >
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: row.machine?.color }} />
                        <span className="font-semibold text-gray-900">{row.machine?.name}</span>
                      </div>
                    </td>
                    <td className="text-gray-500">{row.machine?.category}</td>
                    <td>
                      <span className={`font-semibold ${
                        row.currentStock <= 5 ? 'text-red-600' :
                        row.currentStock <= 8 ? 'text-amber-600' : 'text-gray-900'
                      }`}>{row.currentStock} units</span>
                    </td>
                    <td className="text-gray-700">{row.forecastQ} units</td>
                    <td className="text-gray-700">{row.leadTime} days</td>
                    <td className="text-teal-700 font-medium">{row.inProduction} units</td>
                    <td className="min-w-[120px]">
                      <div className="flex items-center gap-2">
                        <ProgressBar value={coverage} max={100} color={
                          coverage >= 80 ? '#059669' : coverage >= 50 ? '#d97706' : '#dc2626'
                        } className="flex-1" />
                        <span className="text-xs font-medium text-gray-600 w-8 text-right">{coverage}%</span>
                      </div>
                    </td>
                    <td><StatusBadge status={row.status} /></td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}
