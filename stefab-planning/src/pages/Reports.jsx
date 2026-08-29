import { motion } from 'framer-motion';
import { FileText, Download, Share2, Printer, CheckCircle, TrendingUp, Package, IndianRupee } from 'lucide-react';
import { PageHeader, ProgressBar } from '../components/ui';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import {
  historicalSales, forecastData, MACHINES, reportSummary,
  categoryData, regionalData
} from '../data/mockData';

const REPORT_SECTIONS = [
  { id: 'executive', label: 'Executive Summary', icon: CheckCircle },
  { id: 'forecast', label: 'Forecast Summary', icon: TrendingUp },
  { id: 'regional', label: 'Demand by Region', icon: TrendingUp },
  { id: 'production', label: 'Production Plan', icon: Package },
  { id: 'inventory', label: 'Inventory Recommendations', icon: Package },
  { id: 'savings', label: 'Estimated Savings', icon: IndianRupee },
];

const forecastBarData = MACHINES.map(m => ({
  name: m.id,
  Aug: forecastData[0]?.[m.id] || 0,
  Sep: forecastData[1]?.[m.id] || 0,
  Oct: forecastData[2]?.[m.id] || 0,
}));

export default function Reports() {
  const handlePrint = () => window.print();

  return (
    <div>
      <PageHeader
        title="Reports"
        subtitle="Automated executive and operational reports for demand, production, and inventory planning"
        icon={FileText}
        actions={
          <div className="flex gap-2">
            <button onClick={handlePrint} className="btn-secondary text-xs">
              <Printer size={14} />
              Print
            </button>
            <button className="btn-secondary text-xs">
              <Share2 size={14} />
              Share
            </button>
            <button className="btn-teal text-xs">
              <Download size={14} />
              Download PDF
            </button>
          </div>
        }
      />

      {/* Report Navigation */}
      <div className="flex gap-2 mb-5 flex-wrap">
        {REPORT_SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="btn-secondary text-xs">
            {s.label}
          </a>
        ))}
      </div>

      <div className="space-y-5">
        {/* Executive Summary */}
        <motion.section
          id="executive"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="card p-6"
        >
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Executive Summary</h2>
              <p className="text-sm text-gray-500 mt-0.5">Stefab Smart Demand & Production Planning System</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">Report Period</p>
              <p className="font-bold text-navy-900">{reportSummary.period}</p>
              <p className="text-xs text-gray-400">Generated: {reportSummary.generatedOn}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
            {[
              { label: 'Total Forecast Units', value: `${reportSummary.totalForecastUnits}`, unit: 'units', color: '#0F4C81', bg: 'bg-navy-50' },
              { label: 'Revenue Projection', value: `₹${(reportSummary.totalForecastRevenue / 10000000).toFixed(1)} Cr`, unit: '', color: '#059669', bg: 'bg-emerald-50' },
              { label: 'Production Efficiency', value: `${reportSummary.productionEfficiency}%`, unit: 'target', color: '#14B8A6', bg: 'bg-teal-50' },
              { label: 'On-Time Delivery', value: `${reportSummary.onTimeDelivery}%`, unit: 'last qtr', color: '#7c3aed', bg: 'bg-purple-50' },
            ].map(m => (
              <div key={m.label} className={`${m.bg} rounded-xl p-4`}>
                <p className="text-2xl font-black mb-0.5" style={{ color: m.color }}>{m.value}</p>
                <p className="text-xs font-semibold text-gray-600">{m.label}</p>
                {m.unit && <p className="text-xs text-gray-400">{m.unit}</p>}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-2">Top Performing Models</p>
              {reportSummary.topMachines.map((id, i) => {
                const m = MACHINES.find(x => x.id === id);
                return (
                  <div key={id} className="flex items-center gap-3 py-2 border-b border-gray-100 last:border-0">
                    <span className="text-xs font-bold text-gray-400 w-5">#{i + 1}</span>
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: m?.color }} />
                    <span className="text-sm font-medium text-gray-800 flex-1">{m?.name}</span>
                    <span className="text-xs text-gray-500">{m?.category}</span>
                  </div>
                );
              })}
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-2">Active Alerts</p>
              <div className="space-y-2">
                <div className="flex items-center gap-2 p-2 bg-red-50 rounded-lg text-sm text-red-700">
                  <div className="w-2 h-2 rounded-full bg-red-500" />
                  3 models at stockout risk (AXE20, D80, FI180)
                </div>
                <div className="flex items-center gap-2 p-2 bg-amber-50 rounded-lg text-sm text-amber-700">
                  <div className="w-2 h-2 rounded-full bg-amber-500" />
                  Component reorder needed for Motors, VFDs
                </div>
                <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg text-sm text-blue-700">
                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                  10 production recommendations generated
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Forecast Summary */}
        <motion.section
          id="forecast"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="card p-6"
        >
          <h2 className="text-lg font-bold text-gray-900 mb-4">Forecast Summary — Aug to Oct 2026</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={forecastBarData} margin={{ top: 0, right: 10, left: -10, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} angle={-30} textAnchor="end" />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12, border: '1px solid #e2e8f0' }} />
              <Bar dataKey="Aug" fill="#0F4C81" radius={[3, 3, 0, 0]} name="Aug 2026" />
              <Bar dataKey="Sep" fill="#14B8A6" radius={[3, 3, 0, 0]} name="Sep 2026" />
              <Bar dataKey="Oct" fill="#7c3aed" radius={[3, 3, 0, 0]} name="Oct 2026" />
            </BarChart>
          </ResponsiveContainer>
        </motion.section>

        {/* Demand by Region */}
        <motion.section
          id="regional"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="card p-6"
        >
          <h2 className="text-lg font-bold text-gray-900 mb-4">Demand by Region</h2>
          <div className="overflow-x-auto">
            <table className="w-full data-table">
              <thead>
                <tr>
                  <th>Region</th>
                  <th>Market Share</th>
                  <th>Total Orders (24M)</th>
                  <th>Q3 Forecast</th>
                  <th>YoY Growth</th>
                  <th>Revenue (₹)</th>
                  <th>Top Segment</th>
                </tr>
              </thead>
              <tbody>
                {regionalData.map(r => (
                  <tr key={r.region}>
                    <td className="font-semibold text-gray-900">{r.region}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <ProgressBar value={r.weight * 100} max={100} color="#0F4C81" className="w-20" />
                        <span className="text-xs">{Math.round(r.weight * 100)}%</span>
                      </div>
                    </td>
                    <td className="font-semibold">{r.totalOrders}</td>
                    <td className="text-teal-600 font-medium">{r.forecastDemand}</td>
                    <td className="text-emerald-600 font-semibold">+{r.growth}%</td>
                    <td>₹{(r.revenue / 10000000).toFixed(2)} Cr</td>
                    <td className="text-gray-500 text-xs">{r.topSegment}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.section>

        {/* Production Plan */}
        <motion.section
          id="production"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="card p-6"
        >
          <h2 className="text-lg font-bold text-gray-900 mb-4">Production Plan — Q3 FY 2026-27</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            {[
              { label: 'Models to Ramp Up', value: '6', color: '#059669' },
              { label: 'Models to Maintain', value: '4', color: '#d97706' },
              { label: 'Total Recommended Units', value: '249', color: '#0F4C81' },
            ].map(m => (
              <div key={m.label} className="text-center p-4 bg-gray-50 rounded-xl">
                <p className="text-3xl font-black mb-1" style={{ color: m.color }}>{m.value}</p>
                <p className="text-sm text-gray-600">{m.label}</p>
              </div>
            ))}
          </div>
          <div className="p-4 bg-navy-50 border border-navy-200 rounded-xl text-sm text-navy-800">
            <strong>Key Milestones:</strong> Start D80 & AXE20 production by Aug 2 · Begin TW300 & FI180 by Aug 5 · Target first delivery batch by Aug 24, 2026.
          </div>
        </motion.section>

        {/* Inventory Recommendations */}
        <motion.section
          id="inventory"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="card p-6"
        >
          <h2 className="text-lg font-bold text-gray-900 mb-4">Inventory Recommendations</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-3">Components to Order (This Week)</p>
              {[
                { name: 'Electric Motors (Siemens)', qty: '87 units', value: '₹33.6L', urgent: true },
                { name: 'Steel Sheets (SAIL)', qty: '38.5 tons', value: '₹32.7L', urgent: true },
                { name: 'Variable Frequency Drives (ABB)', qty: '42 units', value: '₹20.9L', urgent: true },
                { name: 'Bearings (SKF India)', qty: '430 units', value: '₹19.8L', urgent: false },
                { name: 'Electrical Panels (Schneider)', qty: '56 units', value: '₹6.7L', urgent: false },
              ].map(item => (
                <div key={item.name} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${item.urgent ? 'bg-red-500' : 'bg-amber-500'}`} />
                    <span className="text-sm text-gray-800">{item.name}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-navy-900">{item.value}</span>
                    <span className="text-xs text-gray-400 ml-2">({item.qty})</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-center">
              <ResponsiveContainer width={200} height={200}>
                <PieChart>
                  <Pie data={categoryData} cx="50%" cy="50%" outerRadius={80} dataKey="value" paddingAngle={2}>
                    {categoryData.map((e, i) => <Cell key={i} fill={e.color} />)}
                  </Pie>
                  <Tooltip formatter={(v) => [`${v} units`, '']} contentStyle={{ borderRadius: 8, fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.section>

        {/* Estimated Savings */}
        <motion.section
          id="savings"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="card p-6 bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200"
        >
          <h2 className="text-lg font-bold text-gray-900 mb-4">Estimated Cost Savings — Q3 FY 2026-27</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              { label: 'Bulk Steel Procurement', saving: '₹48.0L', desc: '6.2% discount at 100T+' },
              { label: 'Reduced Overproduction', saving: '₹14.0L', desc: 'Better demand alignment' },
              { label: 'Supplier Term Optimization', saving: '₹7.5L', desc: 'Early payment 2.5% disc.' },
              { label: 'Production Scheduling', saving: '₹2.5L', desc: '18% less changeover time' },
            ].map(m => (
              <div key={m.label} className="bg-white rounded-xl p-4 border border-emerald-100 shadow-sm">
                <p className="text-2xl font-black text-emerald-600 mb-1">{m.saving}</p>
                <p className="text-sm font-semibold text-gray-900 mb-0.5">{m.label}</p>
                <p className="text-xs text-gray-500">{m.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between p-4 bg-white rounded-xl border border-emerald-200">
            <div>
              <p className="text-sm text-gray-600">Total Identified Savings (Q3)</p>
              <p className="text-3xl font-black text-emerald-600">₹72.0 Lakhs</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-600">vs Last Quarter</p>
              <p className="text-lg font-bold text-emerald-600">+22.5% improvement</p>
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
