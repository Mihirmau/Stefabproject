import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis
} from 'recharts';
import { MapPin, BarChart3 } from 'lucide-react';
import { regionalData, regionBarData, MACHINES, REGIONS } from '../data/mockData';
import { PageHeader, CustomTooltip } from '../components/ui';

const REGION_SVG = {
  'North India': { x: 230, y: 110, color: '#0F4C81' },
  'South India': { x: 240, y: 320, color: '#14B8A6' },
  'East India': { x: 360, y: 200, color: '#7c3aed' },
  'West India': { x: 110, y: 230, color: '#ea580c' },
  'Export': { x: 450, y: 100, color: '#059669' },
};

const REGION_PATHS = {
  'North India': 'M180,60 L310,60 L330,160 L260,190 L180,160 Z',
  'South India': 'M190,270 L300,270 L280,380 L240,400 L200,380 Z',
  'East India': 'M310,140 L400,120 L420,240 L330,260 L310,200 Z',
  'West India': 'M80,200 L180,170 L190,270 L150,310 L80,280 Z',
};

export default function RegionalAnalytics() {
  const [activeRegion, setActiveRegion] = useState(null);
  const [view, setView] = useState('map');

  const hoveredData = activeRegion ? regionalData.find(r => r.region === activeRegion) : null;

  const radarData = REGIONS.slice(0, 4).map(r => {
    const rd = regionalData.find(d => d.region === r);
    return { region: rd.shortName, Demand: rd.totalOrders, Growth: rd.growth * 10, Forecast: rd.forecastDemand };
  });

  return (
    <div>
      <PageHeader
        title="Regional Analytics"
        subtitle="Demand distribution and revenue performance across Indian regions and export markets"
        icon={MapPin}
        actions={
          <div className="flex gap-2">
            <button
              onClick={() => setView('map')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${view === 'map' ? 'bg-navy-900 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
            >
              India Map
            </button>
            <button
              onClick={() => setView('chart')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${view === 'chart' ? 'bg-navy-900 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
            >
              Bar Chart
            </button>
            <button
              onClick={() => setView('radar')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${view === 'radar' ? 'bg-navy-900 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
            >
              Radar
            </button>
          </div>
        }
      />

      {/* Region KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mb-5">
        {regionalData.map((r, i) => (
          <motion.div
            key={r.region}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            className={`card p-4 card-hover cursor-pointer transition-all ${
              activeRegion === r.region ? 'ring-2 ring-navy-900' : ''
            }`}
            onClick={() => setActiveRegion(activeRegion === r.region ? null : r.region)}
          >
            <div
              className="w-8 h-8 rounded-lg mb-2 flex items-center justify-center text-white text-xs font-bold"
              style={{ backgroundColor: REGION_SVG[r.region]?.color }}
            >
              {r.shortName[0]}
            </div>
            <p className="font-bold text-lg text-gray-900">{r.totalOrders}</p>
            <p className="text-xs font-semibold text-gray-700 mb-1">{r.shortName}</p>
            <p className="text-xs text-emerald-600 font-semibold">+{r.growth}% YoY</p>
            <p className="text-xs text-gray-400 mt-1 truncate">{r.topSegment}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Map / Chart area */}
        <div className="xl:col-span-2">
          {view === 'map' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="card p-6"
            >
              <h2 className="section-title mb-1">India — Regional Demand Distribution</h2>
              <p className="text-xs text-gray-500 mb-4">Hover or click regions to view details</p>

              <div className="flex justify-center">
                <svg viewBox="0 0 550 460" width="100%" className="max-w-lg" style={{ maxHeight: 360 }}>
                  {/* Background */}
                  <rect width="550" height="460" fill="#f8fafc" rx="12" />

                  {/* Grid lines */}
                  {[100, 200, 300, 400].map(x => (
                    <line key={x} x1={x} y1="0" x2={x} y2="460" stroke="#e2e8f0" strokeWidth="0.5" />
                  ))}
                  {[100, 200, 300, 400].map(y => (
                    <line key={y} x1="0" y1={y} x2="550" y2={y} stroke="#e2e8f0" strokeWidth="0.5" />
                  ))}

                  {/* Region shapes */}
                  {Object.entries(REGION_PATHS).map(([region, path]) => {
                    const rd = regionalData.find(r => r.region === region);
                    const col = REGION_SVG[region]?.color;
                    const isActive = activeRegion === region;
                    return (
                      <g key={region}>
                        <path
                          d={path}
                          fill={col}
                          fillOpacity={isActive ? 0.9 : 0.6}
                          stroke={col}
                          strokeWidth={isActive ? 2.5 : 1}
                          className="cursor-pointer transition-all duration-200"
                          onClick={() => setActiveRegion(activeRegion === region ? null : region)}
                          style={{ filter: isActive ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.2))' : 'none' }}
                        />
                        {/* Label */}
                        <text
                          x={REGION_SVG[region]?.x}
                          y={REGION_SVG[region]?.y + 5}
                          textAnchor="middle"
                          fontSize={isActive ? "11" : "10"}
                          fontWeight={isActive ? "700" : "600"}
                          fill="white"
                          className="pointer-events-none"
                        >
                          {rd?.shortName}
                        </text>
                        <text
                          x={REGION_SVG[region]?.x}
                          y={REGION_SVG[region]?.y + 18}
                          textAnchor="middle"
                          fontSize="9"
                          fill="white"
                          fillOpacity="0.9"
                          className="pointer-events-none"
                        >
                          {rd?.totalOrders} units
                        </text>
                      </g>
                    );
                  })}

                  {/* Export bubble */}
                  {(() => {
                    const exp = regionalData.find(r => r.region === 'Export');
                    const isActive = activeRegion === 'Export';
                    return (
                      <g>
                        <circle
                          cx="470" cy="90" r={isActive ? "38" : "34"}
                          fill="#059669" fillOpacity={isActive ? 0.9 : 0.6}
                          stroke="#059669" strokeWidth={isActive ? 2 : 1}
                          className="cursor-pointer transition-all duration-200"
                          onClick={() => setActiveRegion(activeRegion === 'Export' ? null : 'Export')}
                          style={{ filter: isActive ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.2))' : 'none' }}
                        />
                        <text x="470" y="88" textAnchor="middle" fontSize="10" fontWeight="700" fill="white" className="pointer-events-none">Export</text>
                        <text x="470" y="101" textAnchor="middle" fontSize="9" fill="white" fillOpacity="0.9" className="pointer-events-none">{exp?.totalOrders} units</text>
                      </g>
                    );
                  })()}

                  {/* Legend */}
                  {regionalData.map((r, i) => (
                    <g key={r.region} transform={`translate(10, ${360 + i * 14})`}>
                      <rect width="10" height="10" rx="2" fill={REGION_SVG[r.region]?.color} />
                      <text x="14" y="9" fontSize="9" fill="#64748b">{r.shortName}: {Math.round(r.weight * 100)}%</text>
                    </g>
                  ))}
                </svg>
              </div>
            </motion.div>
          )}

          {view === 'chart' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="card p-5"
            >
              <h2 className="section-title mb-1">Regional Demand by Machine Model</h2>
              <p className="text-xs text-gray-500 mb-4">Units ordered in last 3 months, stacked by region</p>
              <ResponsiveContainer width="100%" height={360}>
                <BarChart data={regionBarData} margin={{ top: 0, right: 10, left: -10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} angle={-30} textAnchor="end" />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12, border: '1px solid #e2e8f0' }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {['North', 'South', 'East', 'West', 'Export'].map((r, i) => (
                    <Bar key={r} dataKey={r} stackId="a" fill={Object.values(REGION_SVG)[i]?.color} name={r} radius={i === 4 ? [4, 4, 0, 0] : [0, 0, 0, 0]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </motion.div>
          )}

          {view === 'radar' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="card p-5"
            >
              <h2 className="section-title mb-4">Regional Performance Radar</h2>
              <ResponsiveContainer width="100%" height={360}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="region" tick={{ fontSize: 12, fill: '#64748b', fontWeight: 600 }} />
                  <PolarRadiusAxis angle={30} tick={{ fontSize: 9, fill: '#94a3b8' }} />
                  <Radar name="Demand (units)" dataKey="Demand" stroke="#0F4C81" fill="#0F4C81" fillOpacity={0.2} strokeWidth={2} />
                  <Radar name="Growth (×10)" dataKey="Growth" stroke="#14B8A6" fill="#14B8A6" fillOpacity={0.15} strokeWidth={2} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                </RadarChart>
              </ResponsiveContainer>
            </motion.div>
          )}
        </div>

        {/* Right panel */}
        <div className="space-y-4">
          {/* Region Detail Card */}
          {hoveredData ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="card p-5"
            >
              <div
                className="w-full h-2 rounded-t-lg mb-4 -mt-5 -mx-5 px-5"
                style={{ backgroundColor: REGION_SVG[hoveredData.region]?.color, marginTop: -20, marginLeft: -20, marginRight: -20, width: 'calc(100% + 40px)', borderRadius: '12px 12px 0 0', height: 4 }}
              />
              <h3 className="font-bold text-gray-900 text-lg mb-4">{hoveredData.region}</h3>
              <div className="space-y-3">
                {[
                  { label: 'Total Orders (24M)', value: `${hoveredData.totalOrders} units` },
                  { label: 'Revenue (24M)', value: `₹${(hoveredData.revenue / 10000000).toFixed(1)} Cr` },
                  { label: 'YoY Growth', value: `+${hoveredData.growth}%` },
                  { label: 'Top Segment', value: hoveredData.topSegment },
                  { label: 'Q3 Forecast', value: `${hoveredData.forecastDemand} units` },
                  { label: 'Market Share', value: `${Math.round(hoveredData.weight * 100)}%` },
                ].map(m => (
                  <div key={m.label} className="flex justify-between text-sm border-b border-gray-50 pb-2">
                    <span className="text-gray-500">{m.label}</span>
                    <span className="font-semibold text-gray-900">{m.value}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="card p-5 text-center">
              <MapPin size={32} className="text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-500">Click a region to see details</p>
            </div>
          )}

          {/* Region list */}
          <div className="card p-5">
            <h3 className="section-title mb-3">All Regions</h3>
            <div className="space-y-3">
              {regionalData.map(r => (
                <div
                  key={r.region}
                  className="flex items-center gap-3 cursor-pointer p-2 rounded-lg hover:bg-gray-50"
                  onClick={() => setActiveRegion(r.region)}
                >
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: REGION_SVG[r.region]?.color }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-gray-800">{r.shortName}</span>
                      <span className="text-gray-600 font-semibold">{r.totalOrders} units</span>
                    </div>
                    <div className="mt-1 w-full bg-gray-100 rounded-full h-1">
                      <div
                        className="h-1 rounded-full transition-all duration-700"
                        style={{ width: `${r.weight * 100}%`, backgroundColor: REGION_SVG[r.region]?.color }}
                      />
                    </div>
                  </div>
                  <span className="text-xs text-emerald-600 font-semibold flex-shrink-0">+{r.growth}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
