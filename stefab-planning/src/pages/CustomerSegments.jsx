import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import { Users, Database, AlertTriangle } from 'lucide-react';
import { getSegmentAnalytics } from '../api/orders';
import { PageHeader, ProgressBar } from '../components/ui';

export default function CustomerSegments() {
  const [segmentData, setSegmentData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getSegmentAnalytics(24);
      setSegmentData(res || []);
    } catch (err) {
      setError(err.message || 'Failed to load segment analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const totalUnits = segmentData.reduce((s, d) => s + d.total_units, 0);

  // Units + revenue share for the donut and legend
  const donutData = segmentData.map(s => ({ name: s.name, value: s.total_units, color: s.color }));

  // Dual-axis bar: real units vs revenue in ₹ Cr
  const barData = segmentData.map(s => ({
    name: s.name,
    Units: s.total_units,
    Revenue: Number((s.revenue / 10000000).toFixed(1)),
  }));

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center">
          <Database size={40} className="mx-auto mb-3 text-navy-600 animate-pulse" />
          <p className="text-gray-600 font-medium">Loading customer segment analytics from Neon PostgreSQL…</p>
        </div>
      </div>
    );
  }

  if (error && segmentData.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center bg-red-50 border border-red-200 rounded-xl p-8 max-w-md">
          <AlertTriangle size={40} className="mx-auto mb-3 text-red-500" />
          <h3 className="font-bold text-red-700 mb-2">Failed to load segment data</h3>
          <p className="text-red-600 text-sm mb-4">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Customer Segment Analytics"
        subtitle="Live demand, revenue, and growth by customer segment from the orders database"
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
          <h2 className="section-title mb-1">Segment Share of Total Units</h2>
          <p className="text-xs text-gray-500 mb-4">24-month cumulative demand distribution ({totalUnits.toLocaleString('en-IN')} units)</p>
          {donutData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-gray-400 text-sm">
              No order data yet — import a CSV to populate.
            </div>
          ) : (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width={180} height={200}>
                <PieChart>
                  <Pie
                    data={donutData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {donutData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => [`${v} units`, '']} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-2">
                {donutData.map(seg => {
                  const pct = Math.round((seg.value / totalUnits) * 100);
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
          )}
        </motion.div>

        {/* Segment Bar Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="card p-5"
        >
          <h2 className="section-title mb-1">Segment Units vs. Revenue</h2>
          <p className="text-xs text-gray-500 mb-4">Real units ordered and realised revenue by segment</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={barData}
              margin={{ top: 0, right: 10, left: -10, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false} angle={-30} textAnchor="end" interval={0} />
              <YAxis yAxisId="units" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="rev" orientation="right" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12, border: '1px solid #e2e8f0' }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar yAxisId="units" dataKey="Units" name="Units (24M)" radius={[5, 5, 0, 0]}>
                {donutData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Bar>
              <Bar yAxisId="rev" dataKey="Revenue" name="Revenue (₹ Cr)" fill="#0F4C81" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {/* Segment Growth Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {segmentData.map((seg, i) => (
          <motion.div
            key={seg.name}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + i * 0.06 }}
            className="card p-4 card-hover text-center"
          >
            <div
              className="w-10 h-10 rounded-xl mx-auto mb-2 flex items-center justify-center text-white text-xs font-bold"
              style={{ backgroundColor: seg.color }}
            >
              {seg.name[0]}
            </div>
            <p className="text-xs font-bold text-gray-900 mb-1 leading-tight">{seg.name}</p>
            <p className="text-lg font-black text-gray-900">{seg.total_units.toLocaleString('en-IN')}</p>
            <p className="text-xs text-gray-400 mb-1">units (24M)</p>
            <p className="text-xs text-emerald-600 font-semibold">+{seg.growth_pct}% YoY</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}