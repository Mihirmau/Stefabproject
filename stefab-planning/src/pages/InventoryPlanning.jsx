import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Package, Truck, AlertTriangle, Database, RefreshCw } from 'lucide-react';
import { getInventoryOverview, getComponentInventory } from '../api/inventory';
import { spareParts_AXS15 } from '../data/mockData';
import { PageHeader, ProgressBar } from '../components/ui';

function iconFor(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('motor')) return '⚡';
  if (n.includes('steel')) return '🔩';
  if (n.includes('bearing')) return '⚙️';
  if (n.includes('panel') || n.includes('control')) return '🔌';
  if (n.includes('pump')) return '📟';
  if (n.includes('drum') || n.includes('cylinder')) return '🥁';
  if (n.includes('belt')) return '🔧';
  return '🔩';
}

function riskFromStatus(status) {
  const s = (status || '').toLowerCase();
  if (s.includes('critical')) return 'Critical';
  if (s.includes('reorder')) return 'Low';
  return 'Healthy';
}

function suggestedPurchase(comp) {
  const safeDays = comp.lead_time_days * 1.5;
  const gapDays = Math.max(0, safeDays - comp.days_of_supply);
  return Math.max(0, Math.round(gapDays * comp.avg_daily_usage));
}

export default function InventoryPlanning() {
  const [activeTab, setActiveTab] = useState('components');
  const [selectedComp, setSelectedComp] = useState(null);
  const [inventoryData, setInventoryData] = useState([]);
  const [componentData, setComponentData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [invResult, compResult] = await Promise.all([
        getInventoryOverview(),
        getComponentInventory().catch(() => []),
      ]);
      setInventoryData(invResult || []);
      setComponentData(compResult || []);
    } catch (err) {
      setError(err.message || 'Failed to load inventory data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // Derive supplier overview from live component inventory data
  const supplierData = [];
  {
    const bySupplier = {};
    componentData.forEach((c) => {
      if (!bySupplier[c.supplier]) bySupplier[c.supplier] = [];
      bySupplier[c.supplier].push(c);
    });
    Object.entries(bySupplier).forEach(([supplier, comps]) => {
      const leadTime = Math.max(...comps.map((c) => c.lead_time_days));
      const minSupply = Math.min(...comps.map((c) => c.days_of_supply));
      const reorderCount = comps.filter((c) => c.reorder_needed).length;
      supplierData.push({
        supplier,
        component: comps.map((c) => c.name).join(', '),
        leadTime,
        reliability: Math.max(85, Math.round(100 - reorderCount * 4)),
        lastDelivery: `${minSupply.toFixed(1)}d of supply left`,
      });
    });
  }

  return (
    <div>
      {loading && (
        <div className="flex items-center justify-center min-h-64">
          <div className="text-center">
            <Database size={40} className="mx-auto mb-3 text-navy-600 animate-pulse" />
            <p className="text-gray-600 font-medium">Loading live inventory data from Neon PostgreSQL…</p>
          </div>
        </div>
      )}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm flex items-center gap-2">
          <AlertTriangle size={16} /> {error}
          <button onClick={fetchData} className="ml-auto btn-secondary text-xs"><RefreshCw size={12}/> Retry</button>
        </div>
      )}
      {!loading && (
        <>
      <PageHeader
        title="Inventory Planning"
        subtitle={`Live inventory status · ${inventoryData.length} machine lines from Neon PostgreSQL`}
        icon={Package}
        actions={
          <div className="flex gap-2">
            {['components', 'suppliers', 'spare-parts'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all duration-200 ${
                  activeTab === tab
                    ? 'bg-navy-900 text-white'
                    : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                {tab === 'spare-parts' ? 'AXS15 Spare Parts' : tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        }
      />

      {activeTab === 'components' && (
        <>
          {/* Component Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            {componentData.map((comp, i) => {
              const risk = riskFromStatus(comp.status);
              const safeDays = comp.lead_time_days * 1.5;
              const supplyPct = Math.min(100, Math.round((comp.days_of_supply / Math.max(safeDays, 0.1)) * 100));
              return (
                <motion.div
                  key={comp.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.07 }}
                  className={`card p-5 card-hover cursor-pointer transition-all ${
                    selectedComp?.id === comp.id ? 'ring-2 ring-navy-900 shadow-card-hover' : ''
                  }`}
                  onClick={() => setSelectedComp(selectedComp?.id === comp.id ? null : comp)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="text-2xl">{iconFor(comp.name)}</div>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      risk === 'Critical' ? 'bg-red-50 text-red-600' :
                      risk === 'Low' ? 'bg-amber-50 text-amber-600' :
                      'bg-emerald-50 text-emerald-600'
                    }`}>{risk}</span>
                  </div>
                  <h3 className="font-bold text-gray-900 text-sm mb-3 leading-tight">{comp.name}</h3>

                  <div className="space-y-2 mb-3">
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-500">Current Stock</span>
                      <span className="font-semibold text-gray-900">{comp.current_stock} {comp.unit}</span>
                    </div>
                    <ProgressBar
                      value={comp.days_of_supply}
                      max={safeDays}
                      color={risk === 'Critical' ? '#dc2626' : risk === 'Low' ? '#d97706' : '#059669'}
                    />
                    <div className="flex justify-between text-xs text-gray-400">
                      <span>Days of Supply: {comp.days_of_supply}d</span>
                      <span>{supplyPct}% of safe buffer</span>
                    </div>
                  </div>

                  <div className="border-t border-gray-100 pt-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-500">Avg Daily Usage</span>
                      <span className="font-medium text-gray-700">{comp.avg_daily_usage} {comp.unit}/day</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-500">Lead Time</span>
                      <span className="font-medium text-teal-600">{comp.lead_time_days} days</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-500">Supplier</span>
                      <span className="font-bold text-navy-900 truncate max-w-[120px]">{comp.supplier}</span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Selected component detail */}
          {selectedComp && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="card p-6 mb-5"
            >
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{selectedComp.name} — Detailed View</h3>
                  <p className="text-sm text-gray-500 mt-0.5">Supplier: {selectedComp.supplier} · Lead Time: {selectedComp.lead_time_days} days</p>
                </div>
                <button
                  onClick={() => setSelectedComp(null)}
                  className="text-xs text-gray-400 hover:text-gray-700"
                >✕ Close</button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Current Stock', value: `${selectedComp.current_stock} ${selectedComp.unit}`, color: '#0F4C81' },
                  { label: 'Days of Supply', value: `${selectedComp.days_of_supply} days`, color: '#7c3aed' },
                  { label: 'Suggested Purchase', value: `${suggestedPurchase(selectedComp)} ${selectedComp.unit}`, color: '#059669' },
                  { label: 'Unit Cost', value: `₹${selectedComp.unit_cost.toLocaleString('en-IN')}`, color: '#ea580c' },
                ].map(m => (
                  <div key={m.label} className="p-4 bg-gray-50 rounded-xl border border-gray-100 text-center">
                    <p className="text-xl font-bold mb-1" style={{ color: m.color }}>{m.value}</p>
                    <p className="text-xs text-gray-500">{m.label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 p-3 bg-navy-50 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={15} className="text-navy-900" />
                  <p className="text-sm font-semibold text-navy-900">
                    Estimated Purchase Value: ₹{(suggestedPurchase(selectedComp) * selectedComp.unit_cost).toLocaleString('en-IN')}
                  </p>
                </div>
                <button className="btn-primary text-xs">
                  Raise Purchase Order
                </button>
              </div>
            </motion.div>
          )}

          {/* Component Inventory Summary */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="card overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="section-title">Component Inventory Summary</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full data-table">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Supplier</th>
                    <th className="text-center">Current Stock</th>
                    <th className="text-center">Avg Daily Usage</th>
                    <th className="text-center">Days of Supply</th>
                    <th className="text-center">Lead Time</th>
                    <th className="text-center">Unit Cost (₹)</th>
                    <th className="text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {componentData.map((comp, i) => {
                    const risk = riskFromStatus(comp.status);
                    return (
                      <tr key={comp.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setSelectedComp(comp)}>
                        <td>
                          <div className="flex items-center gap-2">
                            <span>{iconFor(comp.name)}</span>
                            <span className="font-medium text-gray-900">{comp.name}</span>
                          </div>
                        </td>
                        <td className="text-gray-500 text-xs">{comp.supplier}</td>
                        <td className="text-center font-semibold">{comp.current_stock}</td>
                        <td className="text-center text-gray-600">{comp.avg_daily_usage}</td>
                        <td className="text-center text-gray-500">{comp.days_of_supply}d</td>
                        <td className="text-center text-teal-600 font-medium">{comp.lead_time_days}d</td>
                        <td className="text-center text-xs">₹{comp.unit_cost.toLocaleString('en-IN')}</td>
                        <td className="text-center">
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            risk === 'Critical' ? 'bg-red-50 text-red-600' :
                            risk === 'Low' ? 'bg-amber-50 text-amber-600' :
                            'bg-emerald-50 text-emerald-600'
                          }`}>{risk}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.div>
        </>
      )}

      {activeTab === 'suppliers' && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {supplierData.map((s, i) => (
            <motion.div
              key={s.supplier}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="card p-5 card-hover"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-10 h-10 gradient-navy rounded-xl flex items-center justify-center">
                  <Truck size={18} className="text-white" />
                </div>
                <span className={`text-xs font-bold px-2 py-1 rounded-full ${
                  s.reliability >= 97 ? 'bg-emerald-50 text-emerald-600' :
                  s.reliability >= 95 ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'
                }`}>{s.reliability}% reliable</span>
              </div>
              <h3 className="font-bold text-gray-900 text-base mb-1">{s.supplier}</h3>
              <p className="text-xs text-gray-500 mb-4">{s.component}</p>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Lead Time</span>
                  <span className="font-bold text-navy-900">{s.leadTime} days</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Reliability</span>
                  <span className="font-medium text-gray-700">{s.reliability}%</span>
                </div>
                <ProgressBar value={s.reliability} max={100} color={s.reliability >= 97 ? '#059669' : '#d97706'} />
                <div className="flex justify-between text-xs text-gray-400 pt-1">
                  <span>Lowest stock buffer</span>
                  <span>{s.lastDelivery}</span>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}

      {activeTab === 'spare-parts' && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="card overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="section-title">AXS15 / AXI Series — Spare Parts Price List</h2>
                <p className="text-xs text-gray-500 mt-0.5">W.E.F. 01-03-2022 · All prices in INR · GST 18% applicable</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500">Total Parts Listed</p>
                <p className="text-xl font-bold text-navy-900">{spareParts_AXS15.length}</p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full data-table">
              <thead>
                <tr>
                  <th>Sl.</th>
                  <th>Description</th>
                  <th>Part Code</th>
                  <th className="text-center">Qty</th>
                  <th className="text-right">Rate (₹)</th>
                  <th className="text-right">Total (₹)</th>
                  <th className="text-center">GST %</th>
                  <th className="text-right">Total w/ GST (₹)</th>
                </tr>
              </thead>
              <tbody>
                {spareParts_AXS15.map((part) => {
                  const total = part.qty * part.rate;
                  const gstAmt = total * part.gst / 100;
                  return (
                    <tr key={part.sl}>
                      <td className="text-gray-400 text-xs w-8">{part.sl}</td>
                      <td className="font-medium text-gray-900">{part.description}</td>
                      <td className="text-xs text-gray-500 font-mono">{part.partCode}</td>
                      <td className="text-center text-gray-700">{part.qty}</td>
                      <td className="text-right font-medium text-gray-900">{part.rate.toLocaleString('en-IN')}</td>
                      <td className="text-right font-semibold text-gray-900">{total.toLocaleString('en-IN')}</td>
                      <td className="text-center text-amber-600 text-xs">{part.gst}%</td>
                      <td className="text-right font-bold text-navy-900">{(total + gstAmt).toLocaleString('en-IN')}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-navy-50">
                  <td colSpan={4} className="px-4 py-3 font-bold text-navy-900 text-sm">TOTAL</td>
                  <td className="text-right px-4 py-3 font-bold text-navy-900">
                    ₹{spareParts_AXS15.reduce((s, p) => s + p.qty * p.rate, 0).toLocaleString('en-IN')}
                  </td>
                  <td className="text-right px-4 py-3 font-bold text-navy-900">
                    ₹{spareParts_AXS15.reduce((s, p) => s + p.qty * p.rate, 0).toLocaleString('en-IN')}
                  </td>
                  <td />
                  <td className="text-right px-4 py-3 font-bold text-navy-900 text-sm">
                    ₹{(spareParts_AXS15.reduce((s, p) => s + p.qty * p.rate, 0) * 1.18).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </motion.div>
      )}
        </>
      )}
    </div>
  );
}