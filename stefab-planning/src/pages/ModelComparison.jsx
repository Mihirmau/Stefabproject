import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle, Brain, TrendingUp } from 'lucide-react';
import { aiModelComparison } from '../data/mockData';
import { PageHeader, ProgressBar } from '../components/ui';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Cell
} from 'recharts';

const STATUS_STYLE = {
  Selected: 'bg-navy-900 text-white',
  'Runner-up': 'bg-teal-50 text-teal-700 border border-teal-200',
  Available: 'bg-gray-100 text-gray-600',
};

const radarData = [
  { metric: 'Accuracy', Prophet: 94, 'Holt-Winters': 92, 'Random Forest': 89, XGBoost: 88 },
  { metric: 'Seasonality', Prophet: 96, 'Holt-Winters': 90, 'Random Forest': 75, XGBoost: 72 },
  { metric: 'Speed', Prophet: 88, 'Holt-Winters': 95, 'Random Forest': 70, XGBoost: 68 },
  { metric: 'Sparse Data', Prophet: 82, 'Holt-Winters': 85, 'Random Forest': 65, XGBoost: 62 },
  { metric: 'Scalability', Prophet: 85, 'Holt-Winters': 78, 'Random Forest': 92, XGBoost: 95 },
  { metric: 'Explainability', Prophet: 90, 'Holt-Winters': 88, 'Random Forest': 70, XGBoost: 65 },
];

const mapeData = aiModelComparison.map(m => ({ name: m.name, MAPE: m.mape, RMSE: m.rmse, fill: m.color }));
const COLORS = ['#0F4C81', '#14B8A6', '#7c3aed', '#ea580c'];

export default function ModelComparison() {
  const [selectedModel, setSelectedModel] = useState('Prophet');

  return (
    <div>
      <PageHeader
        title="AI Forecast Engine"
        subtitle="Comparison of forecasting models used for demand prediction — Stefab uses the best-performing model automatically"
        icon={Brain}
      />

      {/* Model Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {aiModelComparison.map((model, i) => (
          <motion.div
            key={model.name}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            whileHover={{ y: -3, transition: { duration: 0.2 } }}
            className={`card p-5 card-hover cursor-pointer transition-all ${
              selectedModel === model.name ? 'ring-2 ring-navy-900 shadow-card-hover' : ''
            } ${model.status === 'Selected' ? 'border-2 border-navy-200 bg-navy-50/30' : ''}`}
            onClick={() => setSelectedModel(model.name)}
          >
            {/* Header */}
            <div className="flex items-start justify-between mb-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-sm"
                style={{ backgroundColor: model.color }}
              >
                {model.name[0]}
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${STATUS_STYLE[model.status]}`}>
                  {model.status === 'Selected' && '✓ '}
                  {model.status}
                </span>
                {model.status === 'Selected' && (
                  <span className="text-xs bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full font-semibold">
                    {model.badge}
                  </span>
                )}
              </div>
            </div>
            <h3 className="font-bold text-gray-900 text-base mb-0.5">{model.name}</h3>
            <p className="text-xs text-gray-500 mb-4">{model.type}</p>

            {/* Metrics */}
            <div className="space-y-2.5">
              {[
                { label: 'MAPE', value: `${model.mape}%`, note: 'lower = better' },
                { label: 'RMSE', value: `${model.rmse}`, note: 'lower = better' },
                { label: 'Accuracy', value: `${model.accuracy}%`, note: '' },
              ].map(m => (
                <div key={m.label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-500">{m.label}</span>
                    <span className={`font-bold ${
                      m.label === 'Accuracy'
                        ? model.accuracy >= 93 ? 'text-emerald-600' : model.accuracy >= 90 ? 'text-blue-600' : 'text-amber-600'
                        : 'text-gray-900'
                    }`}>{m.value}</span>
                  </div>
                  {m.label === 'Accuracy' && (
                    <ProgressBar value={model.accuracy} max={100} color={model.color} />
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      {/* AI Selection Explanation */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="card p-5 mb-5 bg-gradient-to-r from-navy-50 to-teal-50 border border-navy-200"
      >
        <div className="flex gap-3 items-start">
          <div className="w-10 h-10 gradient-navy rounded-xl flex items-center justify-center flex-shrink-0">
            <CheckCircle size={20} className="text-white" />
          </div>
          <div>
            <h3 className="font-bold text-navy-900 text-base mb-1">Why Prophet was Selected</h3>
            <p className="text-sm text-gray-700 leading-relaxed">
              The AI automatically selected <strong>Prophet</strong> because it achieved the lowest forecasting error for Stefab's seasonal demand patterns.
              Prophet's decomposition of trend, seasonality, and holiday effects aligns perfectly with industrial laundry machine demand —
              which is strongly influenced by hotel construction cycles, hospital procurement calendars, and monsoon season effects.
              The model achieved <strong>5.8% MAPE</strong> and <strong>94.2% accuracy</strong> on 24 months of validation data.
            </p>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* MAPE Comparison */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
          className="card p-5"
        >
          <h2 className="section-title mb-1">MAPE & RMSE Comparison</h2>
          <p className="text-xs text-gray-500 mb-4">Lower values = better forecast accuracy</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={mapeData} margin={{ top: 0, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12, border: '1px solid #e2e8f0' }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="MAPE" name="MAPE (%)" radius={[4, 4, 0, 0]}>
                {mapeData.map((entry, i) => <Cell key={i} fill={COLORS[i]} />)}
              </Bar>
              <Bar dataKey="RMSE" name="RMSE" radius={[4, 4, 0, 0]} fill="#e2e8f0">
                {mapeData.map((entry, i) => <Cell key={i} fill={COLORS[i]} fillOpacity={0.4} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Radar Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="card p-5"
        >
          <h2 className="section-title mb-1">Multi-Dimensional Performance</h2>
          <p className="text-xs text-gray-500 mb-4">Comparing models across key performance dimensions</p>
          <ResponsiveContainer width="100%" height={240}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="#e2e8f0" />
              <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10, fill: '#64748b' }} />
              <PolarRadiusAxis domain={[60, 100]} tick={{ fontSize: 9, fill: '#94a3b8' }} tickCount={4} />
              {aiModelComparison.map((model, i) => (
                <Radar
                  key={model.name}
                  name={model.name}
                  dataKey={model.name}
                  stroke={model.color}
                  fill={model.color}
                  fillOpacity={model.status === 'Selected' ? 0.2 : 0.05}
                  strokeWidth={model.status === 'Selected' ? 2.5 : 1.5}
                  strokeDasharray={model.status === 'Available' ? '4 4' : 'none'}
                />
              ))}
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
            </RadarChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {/* Model Detail */}
      {selectedModel && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="card p-5 mt-5"
        >
          {(() => {
            const m = aiModelComparison.find(x => x.name === selectedModel);
            return (
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-black text-lg" style={{ backgroundColor: m.color }}>
                  {m.name[0]}
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">{m.name} — {m.type}</h3>
                  <p className="text-sm text-gray-600 mt-1 max-w-2xl leading-relaxed">{m.description}</p>
                  <div className="flex gap-4 mt-3 text-xs">
                    <span className="text-gray-500">MAPE: <strong className="text-gray-900">{m.mape}%</strong></span>
                    <span className="text-gray-500">RMSE: <strong className="text-gray-900">{m.rmse}</strong></span>
                    <span className="text-gray-500">Accuracy: <strong className="text-emerald-600">{m.accuracy}%</strong></span>
                    <span className={`font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[m.status]}`}>{m.status}</span>
                  </div>
                </div>
              </div>
            );
          })()}
        </motion.div>
      )}
    </div>
  );
}
