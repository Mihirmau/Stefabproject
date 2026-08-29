import { useState } from 'react';
import { motion } from 'framer-motion';
import { Settings, User, Bell, Globe, Shield, Database, ChevronRight, Save, CheckCircle } from 'lucide-react';
import { PageHeader } from '../components/ui';

const TABS = [
  { id: 'planning', label: 'Planning Config', icon: Database },
  { id: 'profile', label: 'User Profile', icon: User },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'regional', label: 'Regional & Currency', icon: Globe },
  { id: 'security', label: 'Security', icon: Shield },
];

function Toggle({ value, onChange }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative w-10 h-6 rounded-full transition-colors duration-200 ${value ? 'bg-navy-900' : 'bg-gray-300'}`}
    >
      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ${value ? 'translate-x-5' : 'translate-x-1'}`} />
    </button>
  );
}

function SettingRow({ label, desc, children }) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-gray-100 last:border-0">
      <div className="flex-1 mr-4">
        <p className="text-sm font-semibold text-gray-900">{label}</p>
        {desc && <p className="text-xs text-gray-500 mt-0.5">{desc}</p>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('planning');
  const [saved, setSaved] = useState(false);

  const [settings, setSettings] = useState({
    forecastHorizon: '6',
    confidenceLevel: '88',
    currency: 'INR',
    theme: 'light',
    aiModel: 'Prophet',
    autoRun: true,
    seasonalAdjustment: true,
    outlierDetection: true,
    emailAlerts: true,
    stockoutAlerts: true,
    productionAlerts: true,
    weeklyReport: true,
    forecastUpdate: true,
    language: 'English',
    timezone: 'IST (UTC+5:30)',
    dateFormat: 'DD/MM/YYYY',
    twoFactor: false,
    sessionTimeout: '30',
    dataRetention: '24',
  });

  const update = (key, val) => setSettings(s => ({ ...s, [key]: val }));

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const selectClass = "text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20 text-gray-700 min-w-[140px]";

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Configure forecast parameters, user preferences, and system options"
        icon={Settings}
        actions={
          <button onClick={handleSave} className={`btn-primary text-xs ${saved ? 'bg-emerald-600 hover:bg-emerald-600' : ''}`}>
            {saved ? <><CheckCircle size={14} /> Saved!</> : <><Save size={14} /> Save Changes</>}
          </button>
        }
      />

      <div className="flex gap-5">
        {/* Sidebar */}
        <div className="w-56 flex-shrink-0">
          <div className="card p-2">
            {TABS.map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                    activeTab === tab.id
                      ? 'bg-navy-900 text-white'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                >
                  <Icon size={16} className="flex-shrink-0" />
                  {tab.label}
                  <ChevronRight size={13} className="ml-auto opacity-60" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="card p-6"
          >
            {activeTab === 'planning' && (
              <>
                <h2 className="section-title mb-1">Planning Configuration</h2>
                <p className="text-xs text-gray-500 mb-5">Configure AI forecasting and production planning parameters</p>
                <SettingRow label="Forecast Horizon" desc="Number of months to forecast into the future">
                  <select value={settings.forecastHorizon} onChange={e => update('forecastHorizon', e.target.value)} className={selectClass}>
                    {['3', '6', '12', '18', '24'].map(v => <option key={v} value={v}>{v} Months</option>)}
                  </select>
                </SettingRow>
                <SettingRow label="Confidence Level" desc="Statistical confidence interval for forecast bounds">
                  <select value={settings.confidenceLevel} onChange={e => update('confidenceLevel', e.target.value)} className={selectClass}>
                    {['80', '85', '88', '90', '95'].map(v => <option key={v} value={v}>{v}%</option>)}
                  </select>
                </SettingRow>
                <SettingRow label="AI Forecast Model" desc="Primary model used for demand prediction">
                  <select value={settings.aiModel} onChange={e => update('aiModel', e.target.value)} className={selectClass}>
                    {['Prophet', 'Holt-Winters', 'Random Forest', 'XGBoost', 'Auto-Select'].map(v => <option key={v}>{v}</option>)}
                  </select>
                </SettingRow>
                <SettingRow label="Auto-Run Forecast" desc="Automatically regenerate forecast when new data is available">
                  <Toggle value={settings.autoRun} onChange={v => update('autoRun', v)} />
                </SettingRow>
                <SettingRow label="Seasonal Adjustment" desc="Apply seasonal decomposition to forecast model">
                  <Toggle value={settings.seasonalAdjustment} onChange={v => update('seasonalAdjustment', v)} />
                </SettingRow>
                <SettingRow label="Outlier Detection" desc="Automatically detect and flag demand outliers">
                  <Toggle value={settings.outlierDetection} onChange={v => update('outlierDetection', v)} />
                </SettingRow>
                <SettingRow label="Data Retention (months)" desc="How long to retain historical planning data">
                  <select value={settings.dataRetention} onChange={e => update('dataRetention', e.target.value)} className={selectClass}>
                    {['12', '24', '36', '48'].map(v => <option key={v} value={v}>{v} months</option>)}
                  </select>
                </SettingRow>
              </>
            )}

            {activeTab === 'profile' && (
              <>
                <h2 className="section-title mb-1">User Profile</h2>
                <p className="text-xs text-gray-500 mb-5">Manage your account details and role</p>
                <div className="flex items-center gap-4 mb-6 p-4 bg-gray-50 rounded-xl">
                  <div className="w-16 h-16 gradient-navy rounded-2xl flex items-center justify-center">
                    <span className="text-white text-xl font-black">PM</span>
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-lg">Pradeep Mehta</p>
                    <p className="text-sm text-gray-500">Production Manager</p>
                    <p className="text-xs text-teal-600 font-medium mt-0.5">pradeep@stefab.in</p>
                  </div>
                </div>
                {[
                  { label: 'Full Name', value: 'Pradeep Mehta' },
                  { label: 'Email', value: 'pradeep@stefab.in' },
                  { label: 'Department', value: 'Manufacturing & Operations' },
                  { label: 'Role', value: 'Production Manager' },
                  { label: 'Employee ID', value: 'STF-PM-0042' },
                  { label: 'Reporting To', value: 'Rajesh Kumar (VP Operations)' },
                ].map(f => (
                  <SettingRow key={f.label} label={f.label}>
                    <input
                      type="text"
                      defaultValue={f.value}
                      className={`${selectClass} text-right`}
                    />
                  </SettingRow>
                ))}
              </>
            )}

            {activeTab === 'notifications' && (
              <>
                <h2 className="section-title mb-1">Notification Preferences</h2>
                <p className="text-xs text-gray-500 mb-5">Control which alerts and reports you receive</p>
                <SettingRow label="Email Alerts" desc="Receive all system alerts via email">
                  <Toggle value={settings.emailAlerts} onChange={v => update('emailAlerts', v)} />
                </SettingRow>
                <SettingRow label="Stockout Risk Alerts" desc="Alert when a model reaches critical stock level">
                  <Toggle value={settings.stockoutAlerts} onChange={v => update('stockoutAlerts', v)} />
                </SettingRow>
                <SettingRow label="Production Alerts" desc="Notify when production deviates from plan">
                  <Toggle value={settings.productionAlerts} onChange={v => update('productionAlerts', v)} />
                </SettingRow>
                <SettingRow label="Weekly Report Email" desc="Receive automated weekly production summary">
                  <Toggle value={settings.weeklyReport} onChange={v => update('weeklyReport', v)} />
                </SettingRow>
                <SettingRow label="Forecast Update Notification" desc="Alert when AI model is retrained with new data">
                  <Toggle value={settings.forecastUpdate} onChange={v => update('forecastUpdate', v)} />
                </SettingRow>
              </>
            )}

            {activeTab === 'regional' && (
              <>
                <h2 className="section-title mb-1">Regional & Currency Settings</h2>
                <p className="text-xs text-gray-500 mb-5">Localization and display preferences</p>
                <SettingRow label="Currency" desc="Primary currency for financial calculations">
                  <select value={settings.currency} onChange={e => update('currency', e.target.value)} className={selectClass}>
                    {['INR', 'USD', 'EUR', 'GBP', 'AED'].map(v => <option key={v}>{v}</option>)}
                  </select>
                </SettingRow>
                <SettingRow label="Language" desc="Application display language">
                  <select value={settings.language} onChange={e => update('language', e.target.value)} className={selectClass}>
                    {['English', 'Hindi', 'Tamil', 'Telugu', 'Marathi'].map(v => <option key={v}>{v}</option>)}
                  </select>
                </SettingRow>
                <SettingRow label="Timezone" desc="Timezone for scheduling and timestamps">
                  <select value={settings.timezone} onChange={e => update('timezone', e.target.value)} className={selectClass}>
                    <option>IST (UTC+5:30)</option>
                    <option>UTC</option>
                    <option>GST (UAE)</option>
                  </select>
                </SettingRow>
                <SettingRow label="Date Format" desc="How dates are displayed throughout the application">
                  <select value={settings.dateFormat} onChange={e => update('dateFormat', e.target.value)} className={selectClass}>
                    {['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].map(v => <option key={v}>{v}</option>)}
                  </select>
                </SettingRow>
              </>
            )}

            {activeTab === 'security' && (
              <>
                <h2 className="section-title mb-1">Security Settings</h2>
                <p className="text-xs text-gray-500 mb-5">Manage security and access control</p>
                <SettingRow label="Two-Factor Authentication" desc="Require 2FA for all logins">
                  <Toggle value={settings.twoFactor} onChange={v => update('twoFactor', v)} />
                </SettingRow>
                <SettingRow label="Session Timeout (minutes)" desc="Automatically log out after inactivity">
                  <select value={settings.sessionTimeout} onChange={e => update('sessionTimeout', e.target.value)} className={selectClass}>
                    {['15', '30', '60', '120'].map(v => <option key={v} value={v}>{v} min</option>)}
                  </select>
                </SettingRow>
                <SettingRow label="Access Role" desc="Your system access level">
                  <span className="text-sm font-bold text-navy-900 bg-navy-50 px-3 py-1.5 rounded-lg">Production Manager</span>
                </SettingRow>
                <div className="mt-5 pt-5 border-t border-gray-100">
                  <button className="text-sm text-red-600 hover:text-red-700 font-medium flex items-center gap-2 hover:underline">
                    Change Password
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
