import { motion } from 'framer-motion';
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, Treemap
} from 'recharts';
import { Users } from 'lucide-react';
import { segmentData, segmentMonthlyData, SEGMENTS } from '../data/mockData';
import { PageHeader, CustomTooltip, ProgressBar } from '../components/ui';

const MONTHS_SHORT = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'];

// Heatmap data: segment × month
const HEAT_INTENSITIES = {
  Hotels: [0.85, 0.88, 0.95, 1.0, 0.98, 0.72, 0.68, 0.75, 0.90, 1.0, 1.05, 0.92],
  Hospitals: [0.90, 0.92, 1.0, 1.08, 1.05, 0.80, 0.78, 0.85, 1.0, 1.12, 1.15, 1.05],
  'Commercial Laundries': [0.80, 0.84, 0.92, 0.95, 0.90, 0.70, 0.65, 0.72, 0.85, 0.95, 0.98, 0.88],
  Industrial: [0.75, 0.80, 0.90, 0.95, 0.92, 0.65, 0.60, 0.68, 0.82, 0.92, 0.95, 0.85],
  Textile: [0.70, 0.75, 0.85, 0.90, 0.88, 0.60, 0.55, 0.65, 0.78, 0.88, 0.92, 0.80],
  Government: [0.65, 0.70, 0.80, 0.88, 0.85, 0.55, 0.50, 0.60, 0.75, 0.85, 0.90, 0.78],
};

function HeatCell({ value, max = 1.15 }) {
  const intensity = value / max;
  const r = Math.round(15 + (intensity * (220 - 15)));
  const g = Math.round(118 - (intensity * 80));
  const b = Math.round(166 - (intensity * 120));
  return (
    <div
      className="flex items-center justify-center text-xs font-semibold rounded"
      style={{
        backgroundColor: `rgba(${Math.round(intensity * 14)}, ${Math.round(50 + intensity * 129)}, ${Math.round(166 - intensity * 40)}, ${0.15 + intensity * 0.7})`,
        color: intensity > 0.7 ? '#0F4C81' : '#64748b',
        width: '100%',
        height: 28,
        fontSize: 9,
      }}
    >
      {Math.round(value * 100)}
    </div>
  );
}

export default function CustomerSegments() {
  return (
    <div>
      <PageHeader
        title="Customer Segment Analytics"
        subtitle="Demand, revenue, and growth analysis by customer segment across all machine models"
        icon={Users}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-5">
        {/* Segment Donut */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="card p-5"
        >
          <h2 className="section-title mb-1">Segment Share of Total Orders</h2>
          <p className="text-xs text-gray-500 mb-4">24-month cumulative demand distribution</p>
          <div className="flex items-center gap-6">
            <ResponsiveContainer width={180} height={200}>
              <PieChart>
                <Pie
                  data={segmentData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {segmentData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => [`${v} units`, '']} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2">
              {segmentData.map(seg => {
                const total = segmentData.reduce((s, d) => s + d.value, 0);
                const pct = Math.round((seg.value / total) * 100);
                return (
                  <div key={seg.name}>
                    <div className="flex justify-between text-xs mb-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: seg.color }} />
                        <span className="font-medium text-gray-700">{seg.name}</span>
                      </div>
                      <span className="font-bold text-gray-900">{pct}%</span>
                    </div>
                    <ProgressBar value={pct} max={100} color={seg.color} />
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>

        {/* Segment Bar Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="card p-5"
        >
          <h2 className="section-title mb-1">Segment Revenue vs. Units</h2>
          <p className="text-xs text-gray-500 mb-4">Comparing total orders and estimated revenue by segment</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={segmentData}
              margin={{ top: 0, right: 10, left: -10, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false} angle={-30} textAnchor="end" interval={0} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12, border: '1px solid #e2e8f0' }} />
              <Bar dataKey="value" name="Orders (units)" radius={[5, 5, 0, 0]}>
                {segmentData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {/* Monthly Segment Stacked */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="card p-5 mb-5"
      >
        <h2 className="section-title mb-1">Monthly Demand by Customer Segment</h2>
        <p className="text-xs text-gray-500 mb-4">Last 12 months of actual orders stacked by segment</p>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={segmentMonthlyData} margin={{ top: 0, right: 10, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12, border: '1px solid #e2e8f0' }} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            {SEGMENTS.map((seg, i) => (
              <Bar key={seg} dataKey={seg} stackId="a" fill={segmentData[i]?.color} radius={i === SEGMENTS.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </motion.div>

      {/* Demand Heatmap */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="card p-5 mb-5"
      >
        <h2 className="section-title mb-1">Seasonal Demand Heatmap</h2>
        <p className="text-xs text-gray-500 mb-4">Monthly demand intensity by customer segment (darker = higher relative demand)</p>
        <div className="overflow-x-auto">
          <div style={{ minWidth: 700 }}>
            {/* Header */}
            <div className="grid mb-1" style={{ gridTemplateColumns: '140px repeat(12, 1fr)' }}>
              <div />
              {MONTHS_SHORT.map(m => (
                <div key={m} className="text-center text-xs font-semibold text-gray-500">{m}</div>
              ))}
            </div>
            {/* Rows */}
            {SEGMENTS.map((seg, si) => (
              <div key={seg} className="grid mb-1 items-center gap-1" style={{ gridTemplateColumns: '140px repeat(12, 1fr)' }}>
                <div className="text-xs font-semibold text-gray-700 pr-2 text-right truncate">{seg}</div>
                {(HEAT_INTENSITIES[seg] || []).map((val, mi) => (
                  <HeatCell key={mi} value={val} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 mt-3">
          <span className="text-xs text-gray-500">Low demand</span>
          <div className="flex gap-0.5">
            {[0.2, 0.4, 0.6, 0.8, 1.0].map(v => (
              <div key={v} className="w-6 h-4 rounded-sm" style={{
                backgroundColor: `rgba(${Math.round(v * 14)}, ${Math.round(50 + v * 129)}, ${Math.round(166 - v * 40)}, ${0.15 + v * 0.7})`
              }} />
            ))}
          </div>
          <span className="text-xs text-gray-500">High demand</span>
        </div>
      </motion.div>

      {/* Segment Growth Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {segmentData.map((seg, i) => (
          <motion.div
            key={seg.name}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + i * 0.06 }}
            className="card p-4 card-hover text-center"
          >
            <div
              className="w-10 h-10 rounded-xl mx-auto mb-2 flex items-center justify-center text-white text-xs font-bold"
              style={{ backgroundColor: seg.color }}
            >
              {seg.name[0]}
            </div>
            <p className="text-xs font-bold text-gray-900 mb-1 leading-tight">{seg.name}</p>
            <p className="text-lg font-black text-gray-900">{seg.value}</p>
            <p className="text-xs text-gray-400 mb-1">units (24M)</p>
            <p className="text-xs font-bold text-emerald-600">+{seg.growth}% YoY</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
