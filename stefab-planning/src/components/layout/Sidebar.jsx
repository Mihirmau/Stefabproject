import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard, TrendingUp, Factory, Package,
  // TEMPORARILY DISABLED - AI Assistant & Analytics, re-enable later
  // BarChart3, Bot,
  FileText, Settings, ChevronRight,
  Layers, Activity, Upload, LogOut, UserCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Sidebar({ isOpen }) {
  const location = useLocation();
  const { user, logout, hasRole } = useAuth();

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/demand-forecast', label: 'Demand Forecast', icon: TrendingUp },
    { to: '/production-planning', label: 'Production Planning', icon: Factory },
    { to: '/inventory-planning', label: 'Inventory Planning', icon: Package },
    // TEMPORARILY DISABLED - AI Assistant & Analytics, re-enable later
    // { to: '/analytics', label: 'Analytics', icon: BarChart3, children: [
    //   { to: '/regional-analytics', label: 'Regional Analytics' },
    //   { to: '/customer-segments', label: 'Customer Segments' },
    //   { to: '/model-comparison', label: 'AI Model Comparison' },
    // ]},
    { to: '/ai-insights', label: 'AI Insights', icon: Activity },
    // TEMPORARILY DISABLED - AI Assistant & Analytics, re-enable later
    // { to: '/ai-assistant', label: 'AI Assistant', icon: Bot },
    { to: '/import', label: 'Data Import', icon: Upload, roles: ['admin', 'production_manager'] },
    { to: '/reports', label: 'Reports', icon: FileText },
    { to: '/system-status', label: 'System Status', icon: Activity, roles: ['admin'] },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <motion.aside
      initial={{ x: -280 }}
      animate={{ x: isOpen ? 0 : -280 }}
      transition={{ duration: 0.25, ease: 'easeInOut' }}
      className="fixed left-0 top-16 h-[calc(100vh-4rem)] w-64 bg-white border-r border-gray-100 shadow-sm z-30 flex flex-col overflow-y-auto"
    >
      {/* Sidebar header */}
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Navigation</p>
        {user && (
          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-navy-50 text-navy-900 border border-navy-100">
            {user.role}
          </span>
        )}
      </div>

      {/* Nav items */}
      <nav className="flex-1 px-3 py-3 space-y-0.5">
        {navItems.map((item) => {
          if (item.roles && !hasRole(item.roles)) {
            return null;
          }

          const Icon = item.icon;
          const isActive = item.to === '/'
            ? location.pathname === '/'
            : location.pathname.startsWith(item.to);

          if (item.children) {
            const anyChildActive = item.children.some(c => location.pathname.startsWith(c.to));
            return (
              <div key={item.to}>
                <div className={`sidebar-link ${anyChildActive ? 'text-navy-900 font-semibold' : 'sidebar-link-inactive'}`}>
                  <Icon size={18} className="flex-shrink-0" />
                  <span>{item.label}</span>
                  <ChevronRight size={14} className="ml-auto" />
                </div>
                <div className="ml-6 mt-0.5 space-y-0.5">
                  {item.children.map(child => (
                    <NavLink
                      key={child.to}
                      to={child.to}
                      className={({ isActive }) =>
                        `block px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200 ${
                          isActive
                            ? 'bg-navy-50 text-navy-900 border-l-2 border-navy-900 pl-2'
                            : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                        }`
                      }
                    >
                      {child.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          }

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'sidebar-link-active shadow-sm' : 'sidebar-link-inactive'}`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={18} className={`flex-shrink-0 ${isActive ? 'text-white' : ''}`} />
                  <span>{item.label}</span>
                  {isActive && (
                    <motion.div
                      layoutId="activeIndicator"
                      className="ml-auto w-1.5 h-1.5 rounded-full bg-teal-400"
                    />
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* User Info & Bottom section */}
      <div className="px-4 py-3 border-t border-gray-100 space-y-2.5">
        {user && (
          <div className="flex items-center justify-between p-2 bg-gray-50 rounded-xl border border-gray-100">
            <div className="flex items-center gap-2 min-w-0">
              <UserCircle size={18} className="text-gray-500 flex-shrink-0" />
              <div className="truncate">
                <p className="text-xs font-bold text-gray-900 truncate">{user.full_name || user.email}</p>
                <p className="text-[10px] text-gray-500 truncate">{user.email}</p>
              </div>
            </div>
            <button
              onClick={logout}
              title="Sign Out"
              className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition"
            >
              <LogOut size={15} />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 p-2.5 bg-navy-50 rounded-xl">
          <div className="w-2 h-2 rounded-full bg-emerald-500 pulse-dot flex-shrink-0"></div>
          <div>
            <p className="text-xs font-semibold text-navy-900">PostgreSQL + ML Active</p>
            <p className="text-[10px] text-gray-500">Prophet Engine · 94.2% acc.</p>
          </div>
        </div>
        <p className="text-center text-[10px] text-gray-400">Stefab Planning v2.0.0 Production</p>
      </div>
    </motion.aside>
  );
}
