import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';
import {
  Package, AlertTriangle, TrendingUp, IndianRupee, Cpu,
  RefreshCw, ArrowUpRight, ArrowDownRight, ChevronRight, Brain, Database
} from 'lucide-react';
import { getDashboardSummary } from '../api/dashboard';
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

const CATEGORY_COLORS = [
  '#0F4C81', '#14B8A6', '#F59E0B', '#7C3AED', '#EF4444', '#059669', '#F97316', '#6366F1'
];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getDashboardSummary();
      setData(result);
      setLastUpdated(new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }));
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data from database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center">
          <Database size={40} className="mx-auto mb-3 text-navy-600 animate-pulse" />
          <p className="text-gray-600 font-medium">Loading live data from Neon PostgreSQL…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center bg-red-50 border border-red-200 rounded-xl p-8 max-w-md">
          <AlertTriangle size={40} className="mx-auto mb-3 text-red-500" />
          <h3 className="font-bold text-red-700 mb-2">Database Connection Error</h3>
          <p className="text-red-600 text-sm mb-4">{error}</p>
          <button onClick={fetchDashboard} className="btn-secondary text-sm">
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const { kpiData = {}, categoryData = [], productionHealth = [], chartData = [] } = data || {};

  const stockoutModels = productionHealth.filter(h => h.status === 'critical');
  const overstockedModels = productionHealth.filter(h => h.status === 'overstocked');

  // Compute total orders from chart
  const totalForecastedUnits = chartData
    .filter(d => d.Forecast != null)
    .reduce((acc, d) => acc + (d.Forecast || 0), 0);

  const kpiCards = [
    {
      label: 'Total Orders in DB',
      value: chartData.reduce((acc, d) => acc + (d.Historical || 0), 0),
      suffix: ' units',
      icon: Package,
      iconBg: 'gradient-navy',
      color: '#0F4C81',
      up: true,
      change: '+live from DB',
    },
    {
      label: 'Stockout Risk Models',
      value: stockoutModels.length,
      suffix: ' models',
      icon: AlertTriangle,
      iconBg: 'bg-red-500',
      color: '#dc2626',
      up: false,
      change: stockoutModels.map(m => m.machineCode || m.machineName).join(', ') || 'None',
    },
    {
      label: 'Overproduced Models',
      value: overstockedModels.length,
      suffix: ' models',
      icon: TrendingUp,
      iconBg: 'bg-orange-500',
      color: '#ea580c',
      up: false,
      change: overstockedModels.map(m => m.machineCode || m.machineName).join(', ') || 'None',
    },
    {
      label: 'Inventory Lines Active',
      value: productionHealth.length,
      suffix: ' lines',
      icon: Cpu,
      iconBg: 'bg-emerald-500',
      color: '#059669',
      up: true,
      change: 'live from DB',
    },
  ];

  // Enrich categoryData with colors
  const enrichedCategoryData = (categoryData || []).map((c, i) => ({
    ...c,
    color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
  }));

  return (
    <div>
      {/* Page Header */}
      <PageHeader
        title="Executive Dashboard"
        subtitle={`Live data from Neon PostgreSQL · Last updated: ${lastUpdated}`}
        icon={Brain}
        actions={
          <button onClick={fetchDashboard} className="btn-secondary text-xs">
            <RefreshCw size={14} />
            Refresh
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {kpiCards.map((kpi, i) => {
          const Icon = kpi.icon;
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
                <span className="text-xs text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Live DB
                </span>
              </div>
              <p className="text-2xl font-bold text-gray-900 mb-1">
                <AnimatedNumber value={typeof kpi.value === 'number' ? kpi.value : 0} suffix={kpi.suffix} />
              </p>
              <p className="text-xs text-gray-500 font-medium mb-2">{kpi.label}</p>
              <p className="text-xs text-gray-400 truncate">{kpi.change}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 mb-5">
        {/* Historical Orders Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.4 }}
          className="card p-5 xl:col-span-2"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="section-title">Historical Sales Volume</h2>
              <p className="text-xs text-gray-500 mt-0.5">Real order quantities pulled directly from Neon PostgreSQL</p>
            </div>
            <span className="text-xs bg-teal-50 text-teal-700 font-semibold px-2 py-0.5 rounded-full border border-teal-200">
              Live
            </span>
          </div>
          {chartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
              No order data found. Import a CSV to see data here.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="Historical" fill="#0F4C81" radius={[3, 3, 0, 0]} name="Orders" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </motion.div>

        {/* Category Distribution */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.4 }}
          className="card p-5 flex flex-col"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="section-title">Sales by Category</h2>
            <span className="text-xs bg-teal-50 text-teal-700 font-semibold px-2 py-0.5 rounded-full border border-teal-200">
              Live
            </span>
          </div>

          {enrichedCategoryData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
              No category data. Import orders CSV to populate.
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie
                    data={enrichedCategoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {enrichedCategoryData.map((entry, index) => (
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
                {enrichedCategoryData.slice(0, 6).map(cat => (
                  <div key={cat.name} className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color }} />
                    <span className="text-xs text-gray-600 truncate">{cat.name}</span>
                  </div>
                ))}
              </div>
            </>
          )}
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
            <p className="text-xs text-gray-500 mt-0.5">
              Live inventory and production status from Neon PostgreSQL — {productionHealth.length} machine lines
            </p>
          </div>
        </div>
        {productionHealth.length === 0 ? (
          <div className="p-8 text-center text-gray-400 text-sm">
            No inventory data found. Import an inventory CSV to see production health.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full data-table">
              <thead>
                <tr>
                  <th>Machine Model</th>
                  <th>Category</th>
                  <th>Current Stock</th>
                  <th>In Production</th>
                  <th>Coverage</th>
                  <th>Health</th>
                </tr>
              </thead>
              <tbody>
                {productionHealth.map((row, i) => {
                  const total = (row.currentStock || 0) + (row.inProduction || 0);
                  const forecast = row.forecastQ || 50;
                  const coverage = Math.round((total / Math.max(forecast, 1)) * 100);
                  return (
                    <motion.tr
                      key={row.machineId || i}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.5 + i * 0.05 }}
                      className="cursor-pointer hover:bg-gray-50/60 transition-colors"
                    >
                      <td>
                        <span className="font-semibold text-gray-900">{row.machineName}</span>
                      </td>
                      <td className="text-gray-500">{row.machineCategory}</td>
                      <td>
                        <span className={`font-semibold ${
                          row.currentStock <= 5 ? 'text-red-600' :
                          row.currentStock <= 8 ? 'text-amber-600' : 'text-gray-900'
                        }`}>{row.currentStock} units</span>
                      </td>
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
        )}
      </motion.div>
    </div>
  );
}
