import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';
import { TrendingUp, Filter, Database, RefreshCw, AlertTriangle } from 'lucide-react';
import { PageHeader, CustomTooltip } from '../components/ui';
import { getMachines } from '../api/machines';
import { getMachineForecast, getForecastSummary } from '../api/forecast';

const MONTH_FMT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function nextMonthLabels(count) {
  const now = new Date();
  const out = [];
  for (let i = 1; i <= count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    out.push(`${MONTH_FMT[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`);
  }
  return out;
}

export default function DemandForecast() {
  const [machines, setMachines] = useState([]);
  const [summary, setSummary] = useState([]);
  const [selectedMachineId, setSelectedMachineId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const categories = ['All', ...Array.from(new Set(machines.map(m => m.category_name).filter(Boolean)))];

  const fetchSummary = useCallback(async () => {
    try {
      const res = await getForecastSummary();
      setSummary(res || []);
    } catch (e) { /* keep previous summary */ }
  }, []);

  // Load machines + persisted forecast summary once
  useEffect(() => {
    (async () => {
      try {
        const [machinesRes, summaryRes] = await Promise.all([
          getMachines({ per_page: 50 }),
          fetchSummary(),
        ]);
        const list = (machinesRes.items || []).filter(m => m.is_active !== false);
        setMachines(list);
        if (list.length > 0 && !selectedMachineId) {
          setSelectedMachineId(list[0].id);
        }
      } catch (err) {
        setError(err.message || 'Failed to load machines from the database.');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load the selected machine's live forecast (Prophet + Chronos) whenever it changes
  useEffect(() => {
    if (!selectedMachineId) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetail(null);
    getMachineForecast(selectedMachineId)
      .then((res) => { if (!cancelled) { setDetail(res); setError(null); fetchSummary(); } })
      .catch((err) => { if (!cancelled) setError(err.message || 'Forecast computation failed.'); })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [selectedMachineId, fetchSummary]);

  const machine = machines.find(m => m.id === selectedMachineId) || null;
  const filteredMachines = selectedCategory === 'All'
    ? machines
    : machines.filter(m => m.category_name === selectedCategory);

  // Build the combined historical + forecast chart series from the live detail response
  const futureLabels = nextMonthLabels(8);
  const chartData = [];
  (detail?.historical_last_12 || []).forEach(h => {
    chartData.push({ month: h.month, Historical: h.quantity, Forecast: null, Upper: null, Lower: null });
  });
  (detail?.points || []).forEach((p, i) => {
    chartData.push({
      month: futureLabels[i] || p.month,
      Historical: null,
      Forecast: p.predicted_qty,
      Upper: p.upper_bound,
      Lower: p.lower_bound,
    });
  });

  const lastHistMonth = detail?.historical_last_12?.[detail.historical_last_12.length - 1]?.month;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center">
          <Database size={40} className="mx-auto mb-3 text-navy-600 animate-pulse" />
          <p className="text-gray-600 font-medium">Loading machines and forecasts from the database…</p>
        </div>
      </div>
    );
  }

  if (error && machines.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center bg-red-50 border border-red-200 rounded-xl p-8 max-w-md">
          <AlertTriangle size={40} className="mx-auto mb-3 text-red-500" />
          <h3 className="font-bold text-red-700 mb-2">Failed to load forecast data</h3>
          <p className="text-red-600 text-sm mb-4">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Demand Forecast"
        subtitle="Live AI forecasts (Prophet + Chronos) generated from real order history in the database"
        icon={TrendingUp}
        actions={
          <button onClick={() => { fetchSummary(); if (selectedMachineId) { setSelectedMachineId(null); setTimeout(() => setSelectedMachineId(selectedMachineId), 0); } }} className="btn-secondary text-xs">
            <RefreshCw size={14} />
            Refresh Forecasts
          </button>
        }
      />

      {/* Filters */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="card p-4 mb-5"
      >
        <div className="flex items-center gap-2 mb-3">
          <Filter size={15} className="text-gray-400" />
          <span className="text-sm font-semibold text-gray-700">Filters</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="label mb-1 block">Category</label>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20 text-gray-700"
            >
              {categories.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label mb-1 block">Machine Model</label>
            <select
              value={selectedMachineId || ''}
              onChange={e => setSelectedMachineId(Number(e.target.value))}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20 text-gray-700"
            >
              {machines.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-2 flex items-end pb-1">
            <span className="text-xs text-gray-500">
              Forecasts are computed on demand by the Prophet + Chronos engine from real orders and cached for 12 hours.
            </span>
          </div>
        </div>
      </motion.div>

      {/* Chart */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="card p-5 mb-5"
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="section-title">{machine?.name || 'Machine'} — Demand Trend & Forecast</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {machine
                ? `Unit price: ₹${machine.unit_price.toLocaleString('en-IN')} · Lead time: ${machine.lead_time_days} days · Capacity: ${machine.capacity}`
                : 'Live forecast from the Prophet + Chronos engine'}
              {detail && ` · Model: ${detail.model_used} · Confidence: ${detail.confidence_pct}%`}
            </p>
          </div>
          <div className="flex gap-4 text-xs text-gray-500">
            <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-0.5 bg-navy-900 rounded" />Historical</span>
            <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-0.5 bg-teal-500 rounded border-dashed" />Forecast</span>
          </div>
        </div>

        {detailLoading && (
          <div className="h-72 flex items-center justify-center text-sm text-gray-500">
            <Database size={18} className="mr-2 text-navy-600 animate-pulse" />
            Running forecast on {machine?.model_code}…
          </div>
        )}

        {!detailLoading && chartData.length === 0 && (
          <div className="h-72 flex items-center justify-center text-gray-400 text-sm">
            No historical orders yet for this machine. Import order data to generate a forecast.
          </div>
        )}

        {!detailLoading && chartData.length > 0 && (
          <ResponsiveContainer width="100%" height={320}>
            <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="dHistGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0F4C81" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#0F4C81" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="dForeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#14B8A6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="dConfGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <Tooltip content={<CustomTooltip />} />
              {lastHistMonth && (
                <ReferenceLine x={lastHistMonth} stroke="#e2e8f0" strokeDasharray="4 4" label={{ value: 'Today', fontSize: 10, fill: '#94a3b8', position: 'insideTopLeft' }} />
              )}
              <Area type="monotone" dataKey="Upper" stroke="none" fill="url(#dConfGrad)" name="Upper" />
              <Area type="monotone" dataKey="Lower" stroke="none" fill="#fff" name="Lower" />
              <Area type="monotone" dataKey="Historical" stroke="#0F4C81" strokeWidth={2.5} fill="url(#dHistGrad)" dot={false} name="Historical" connectNulls activeDot={{ r: 4, fill: '#0F4C81' }} />
              <Area type="monotone" dataKey="Forecast" stroke="#14B8A6" strokeWidth={2.5} strokeDasharray="6 4" fill="url(#dForeGrad)" dot={false} name="Forecast" connectNulls activeDot={{ r: 4, fill: '#14B8A6' }} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </motion.div>

      {/* Machine model tabs */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {filteredMachines.map(m => (
          <button
            key={m.id}
            onClick={() => setSelectedMachineId(m.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
              selectedMachineId === m.id
                ? 'text-white shadow-sm'
                : 'bg-white border border-gray-200 text-gray-600 hover:border-gray-300'
            }`}
            style={selectedMachineId === m.id ? { backgroundColor: m.color_hex } : {}}
          >
            {m.model_code}
          </button>
        ))}
      </div>

      {/* Forecast Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
        className="card overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="section-title">Next 3-Month Forecast Summary</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Latest persisted forecast results · {summary.length} of {machines.length} models forecast · Generated live from the forecast table
          </p>
        </div>
        {summary.length === 0 ? (
          <div className="p-8 text-center text-gray-400 text-sm">
            No persisted forecasts yet. Select a machine model above to run its forecast — results appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full data-table">
              <thead>
                <tr>
                  <th>Machine</th>
                  <th>Category</th>
                  {summary[0]?.months?.map((m, i) => (
                    <th key={i} className="text-center">{m.month}</th>
                  ))}
                  <th className="text-center">Total (3M)</th>
                  <th className="text-center">Trend</th>
                  <th className="text-center">Confidence</th>
                  <th className="text-center">Model</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((row, i) => (
                  <motion.tr
                    key={row.machine_id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.35 + i * 0.04 }}
                    className={`cursor-pointer ${selectedMachineId === row.machine_id ? 'bg-navy-50/40' : ''}`}
                    onClick={() => setSelectedMachineId(row.machine_id)}
                  >
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: row.color }} />
                        <span className="font-semibold text-gray-900">{row.machine_name}</span>
                      </div>
                    </td>
                    <td className="text-gray-500 text-xs">{row.category}</td>
                    {row.months.map((m, i) => (
                      <td key={i} className="text-center font-semibold text-gray-800">{m.predicted_qty}</td>
                    ))}
                    <td className="text-center font-bold text-navy-900">{row.forecast_total}</td>
                    <td className="text-center">
                      {row.trend_pct == null ? (
                        <span className="text-xs text-gray-400">—</span>
                      ) : (
                        <span className={`text-xs font-semibold ${row.trend_pct >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                          {row.trend_pct >= 0 ? '▲' : '▼'} {Math.abs(row.trend_pct)}%
                        </span>
                      )}
                    </td>
                    <td className="text-center">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        row.confidence_pct >= 90 ? 'bg-emerald-50 text-emerald-700' :
                        row.confidence_pct >= 80 ? 'bg-blue-50 text-blue-700' :
                        'bg-amber-50 text-amber-700'
                      }`}>{row.confidence_pct}%</span>
                    </td>
                    <td className="text-center text-xs text-gray-500">{row.model_used || '—'}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}