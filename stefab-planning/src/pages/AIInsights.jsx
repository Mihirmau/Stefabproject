import { motion } from 'framer-motion';
import { Activity, TrendingUp, AlertTriangle, Package, MapPin, IndianRupee, Clock, Cloud } from 'lucide-react';
import { aiInsights } from '../data/mockData';
import { PageHeader, ConfidenceBadge } from '../components/ui';

const ICON_MAP = {
  'trending-up': TrendingUp,
  'map-pin': MapPin,
  'alert-triangle': AlertTriangle,
  'package': Package,
  'briefcase': Activity,
  'cloud-rain': Cloud,
  'indian-rupee': IndianRupee,
  'clock': Clock,
};

const GRADIENT_MAP = {
  navy: 'from-navy-900 to-blue-700',
  teal: 'from-teal-500 to-teal-700',
  red: 'from-red-500 to-red-700',
  purple: 'from-purple-600 to-purple-800',
  orange: 'from-orange-500 to-orange-700',
  green: 'from-emerald-500 to-emerald-700',
};

const IMPACT_BADGE = {
  Critical: 'bg-red-100 text-red-700 border-red-200',
  High: 'bg-orange-100 text-orange-700 border-orange-200',
  Medium: 'bg-amber-100 text-amber-700 border-amber-200',
  Low: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

export default function AIInsights() {
  return (
    <div>
      <PageHeader
        title="AI Insights"
        subtitle="Real-time AI-generated insights from demand forecasting, inventory analysis, and market intelligence"
        icon={Activity}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 border border-teal-200 rounded-lg">
              <div className="w-2 h-2 rounded-full bg-teal-500 animate-pulse" />
              <span className="text-xs font-semibold text-teal-700">Prophet AI · Live</span>
            </div>
          </div>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Insights', value: aiInsights.length, color: '#0F4C81', bg: 'bg-navy-50' },
          { label: 'Critical Alerts', value: aiInsights.filter(i => i.impact === 'Critical').length, color: '#dc2626', bg: 'bg-red-50' },
          { label: 'High Impact', value: aiInsights.filter(i => i.impact === 'High').length, color: '#ea580c', bg: 'bg-orange-50' },
          { label: 'Avg Confidence', value: `${Math.round(aiInsights.reduce((s, i) => s + i.confidence, 0) / aiInsights.length)}%`, color: '#059669', bg: 'bg-emerald-50' },
        ].map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            className={`card p-4 ${stat.bg}`}
          >
            <p className="text-2xl font-black mb-1" style={{ color: stat.color }}>{stat.value}</p>
            <p className="text-xs font-semibold text-gray-600">{stat.label}</p>
          </motion.div>
        ))}
      </div>

      {/* Insight Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {aiInsights.map((insight, i) => {
          const Icon = ICON_MAP[insight.icon] || Activity;
          const gradient = GRADIENT_MAP[insight.color];
          return (
            <motion.div
              key={insight.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="card card-hover overflow-hidden cursor-pointer"
            >
              {/* Card Header */}
              <div className={`bg-gradient-to-r ${gradient} px-5 py-4 text-white`}>
                <div className="flex items-start justify-between">
                  <div className="w-9 h-9 bg-white/15 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Icon size={18} />
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${IMPACT_BADGE[insight.impact]}`}>
                      {insight.impact} Impact
                    </span>
                    <span className="text-xs bg-white/15 text-white px-2 py-0.5 rounded-full">{insight.category}</span>
                  </div>
                </div>
                <h3 className="font-bold text-sm mt-3 leading-snug">{insight.title}</h3>
              </div>

              {/* Card Body */}
              <div className="px-5 py-4">
                <p className="text-sm text-gray-600 leading-relaxed mb-4">{insight.body}</p>
                <div className="flex items-center justify-between">
                  <ConfidenceBadge value={insight.confidence} />
                  <span className="text-xs text-gray-400">{insight.timestamp}</span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* AI Model Info */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="mt-6 card p-5 bg-gradient-to-r from-navy-50 to-teal-50 border border-navy-100"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 gradient-navy rounded-xl flex items-center justify-center">
            <Activity size={20} className="text-white" />
          </div>
          <div>
            <p className="font-bold text-navy-900">Insights generated by Prophet AI Model</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Model accuracy: 94.2% · Last trained: Aug 1, 2026 · Data: 24 months historical + market signals
            </p>
          </div>
          <div className="ml-auto text-right hidden md:block">
            <p className="text-xs text-gray-500">Next refresh</p>
            <p className="font-semibold text-navy-900 text-sm">Aug 2, 2026 06:00</p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
