import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';
import { TrendingUp, Filter, Download, ChevronDown } from 'lucide-react';
import {
  historicalSales, forecastData, MACHINES
} from '../data/mockData';
import { PageHeader, CustomTooltip, StatusBadge } from '../components/ui';

const CATEGORIES = ['All', 'Washer Extractors', 'Dryers', 'Ironers', 'Tunnel Washers', 'Dry Cleaning', 'Hydro Extractors', 'Finishing'];
const REGIONS = ['All Regions', 'North India', 'South India', 'East India', 'West India', 'Export'];
const SEGMENTS = ['All Segments', 'Hotels', 'Hospitals', 'Commercial Laundries', 'Industrial', 'Textile', 'Government'];
const HORIZONS = ['3 Months', '6 Months', '12 Months'];
const REGION_WEIGHTS = [0.28, 0.32, 0.15, 0.18, 0.07];

export default function DemandForecast() {
  const [selectedMachine, setSelectedMachine] = useState('AXS15');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedRegion, setSelectedRegion] = useState('All Regions');
  const [selectedSegment, setSelectedSegment] = useState('All Segments');
  const [horizon, setHorizon] = useState('6 Months');

  const machine = MACHINES.find(m => m.id === selectedMachine);
  const filteredMachines = selectedCategory === 'All'
    ? MACHINES
    : MACHINES.filter(m => m.category === selectedCategory);

  // Chart data
  const chartData = [
    ...historicalSales.slice(-12).map(d => ({
      month: d.month,
      Historical: d[selectedMachine],
      Forecast: null,
      Upper: null,
      Lower: null,
    })),
    ...forecastData.map(d => ({
      month: d.month,
      Historical: null,
      Forecast: d[selectedMachine],
      Upper: d[`${selectedMachine}_high`],
      Lower: d[`${selectedMachine}_low`],
    })),
  ];

  // Forecast table data
  const forecastTable = MACHINES.map(m => {
    const aug = forecastData[0][m.id];
    const sep = forecastData[1][m.id];
    const oct = forecastData[2][m.id];
    const prev = historicalSales[historicalSales.length - 1][m.id];
    const trend = ((aug + sep + oct) / 3 - prev) / prev * 100;
    return {
      machine: m,
      aug, sep, oct,
      trend: trend.toFixed(1),
      confidence: [91, 88, 85, 92, 78, 82, 80, 76, 88, 84][MACHINES.indexOf(m)],
    };
  });

  return (
    <div>
      <PageHeader
        title="Demand Forecast"
        subtitle="AI-generated demand forecasts with confidence intervals by machine, region, and customer segment"
        icon={TrendingUp}
        actions={
          <button className="btn-primary text-xs">
            <Download size={14} />
            Export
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
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Category */}
          <div>
            <label className="label mb-1 block">Category</label>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20 text-gray-700"
            >
              {CATEGORIES.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          {/* Machine */}
          <div>
            <label className="label mb-1 block">Machine Model</label>
            <select
              value={selectedMachine}
              onChange={e => setSelectedMachine(e.target.value)}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20 text-gray-700"
            >
              {filteredMachines.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          {/* Region */}
          <div>
            <label className="label mb-1 block">Region</label>
            <select
              value={selectedRegion}
              onChange={e => setSelectedRegion(e.target.value)}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20 text-gray-700"
            >
              {REGIONS.map(r => <option key={r}>{r}</option>)}
            </select>
          </div>
          {/* Segment */}
          <div>
            <label className="label mb-1 block">Customer Segment</label>
            <select
              value={selectedSegment}
              onChange={e => setSelectedSegment(e.target.value)}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20 text-gray-700"
            >
              {SEGMENTS.map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
          {/* Horizon */}
          <div>
            <label className="label mb-1 block">Forecast Horizon</label>
            <select
              value={horizon}
              onChange={e => setHorizon(e.target.value)}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20 text-gray-700"
            >
              {HORIZONS.map(h => <option key={h}>{h}</option>)}
            </select>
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
            <h2 className="section-title">{machine?.name} — Demand Trend & Forecast</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Unit price: ₹{machine?.unitPrice?.toLocaleString('en-IN')} · Lead time: {machine?.leadTimeDays} days · Capacity: {machine?.capacity}
            </p>
          </div>
          <div className="flex gap-4 text-xs text-gray-500">
            <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-0.5 bg-navy-900 rounded" />Historical</span>
            <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-0.5 bg-teal-500 rounded border-dashed" />Forecast</span>
          </div>
        </div>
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
            <ReferenceLine x="Jul-26" stroke="#e2e8f0" strokeDasharray="4 4" label={{ value: 'Today', fontSize: 10, fill: '#94a3b8', position: 'insideTopLeft' }} />
            <Area type="monotone" dataKey="Upper" stroke="none" fill="url(#dConfGrad)" name="Upper" />
            <Area type="monotone" dataKey="Lower" stroke="none" fill="#fff" name="Lower" />
            <Area type="monotone" dataKey="Historical" stroke="#0F4C81" strokeWidth={2.5} fill="url(#dHistGrad)" dot={false} name="Historical" connectNulls activeDot={{ r: 4, fill: '#0F4C81' }} />
            <Area type="monotone" dataKey="Forecast" stroke="#14B8A6" strokeWidth={2.5} strokeDasharray="6 4" fill="url(#dForeGrad)" dot={false} name="Forecast" connectNulls activeDot={{ r: 4, fill: '#14B8A6' }} />
          </AreaChart>
        </ResponsiveContainer>
      </motion.div>

      {/* Machine model tabs */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {MACHINES.map(m => (
          <button
            key={m.id}
            onClick={() => setSelectedMachine(m.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
              selectedMachine === m.id
                ? 'text-white shadow-sm'
                : 'bg-white border border-gray-200 text-gray-600 hover:border-gray-300'
            }`}
            style={selectedMachine === m.id ? { backgroundColor: m.color } : {}}
          >
            {m.id}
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
          <h2 className="section-title">3-Month Forecast Summary</h2>
          <p className="text-xs text-gray-500 mt-0.5">Predicted units per machine for Aug–Oct 2026 · Powered by Prophet AI model</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full data-table">
            <thead>
              <tr>
                <th>Machine</th>
                <th>Category</th>
                <th className="text-center">Aug 2026</th>
                <th className="text-center">Sep 2026</th>
                <th className="text-center">Oct 2026</th>
                <th className="text-center">Trend</th>
                <th className="text-center">Confidence</th>
                <th>Unit Price</th>
              </tr>
            </thead>
            <tbody>
              {forecastTable.map((row, i) => (
                <motion.tr
                  key={row.machine.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.35 + i * 0.04 }}
                  className={`cursor-pointer ${selectedMachine === row.machine.id ? 'bg-navy-50/40' : ''}`}
                  onClick={() => setSelectedMachine(row.machine.id)}
                >
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: row.machine.color }} />
                      <span className="font-semibold text-gray-900">{row.machine.name}</span>
                    </div>
                  </td>
                  <td className="text-gray-500 text-xs">{row.machine.category}</td>
                  <td className="text-center font-semibold text-gray-800">{row.aug}</td>
                  <td className="text-center font-semibold text-gray-800">{row.sep}</td>
                  <td className="text-center font-semibold text-gray-800">{row.oct}</td>
                  <td className="text-center">
                    <span className={`text-xs font-semibold ${
                      parseFloat(row.trend) > 0 ? 'text-emerald-600' : 'text-red-500'
                    }`}>
                      {parseFloat(row.trend) > 0 ? '▲' : '▼'} {Math.abs(row.trend)}%
                    </span>
                  </td>
                  <td className="text-center">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      row.confidence >= 90 ? 'bg-emerald-50 text-emerald-700' :
                      row.confidence >= 80 ? 'bg-blue-50 text-blue-700' :
                      'bg-amber-50 text-amber-700'
                    }`}>{row.confidence}%</span>
                  </td>
                  <td className="text-gray-600 text-xs">
                    ₹{(row.machine.unitPrice / 1000).toFixed(0)}K
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}
