import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/layout/Layout';

// Core Planning Pages
import Dashboard from './pages/Dashboard';
import DemandForecast from './pages/DemandForecast';
import ProductionPlanning from './pages/ProductionPlanning';
import InventoryPlanning from './pages/InventoryPlanning';
import RegionalAnalytics from './pages/RegionalAnalytics';
import CustomerSegments from './pages/CustomerSegments';
import AIInsights from './pages/AIInsights';
import AIAssistant from './pages/AIAssistant';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import ModelComparison from './pages/ModelComparison';

// Production Management & Auth Pages
import Login from './pages/Login';
import DataImport from './pages/DataImport';
import SystemStatus from './pages/SystemStatus';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public Authentication Route */}
        <Route path="/login" element={<Login />} />

        {/* Protected Application Routes */}
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Dashboard />} />
          <Route path="/demand-forecast" element={<DemandForecast />} />
          <Route path="/production-planning" element={<ProductionPlanning />} />
          <Route path="/inventory-planning" element={<InventoryPlanning />} />
          <Route path="/analytics" element={<Navigate to="/regional-analytics" replace />} />
          <Route path="/regional-analytics" element={<RegionalAnalytics />} />
          <Route path="/customer-segments" element={<CustomerSegments />} />
          <Route path="/model-comparison" element={<ModelComparison />} />
          <Route path="/ai-insights" element={<AIInsights />} />
          <Route path="/ai-assistant" element={<AIAssistant />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<Settings />} />

          {/* Role-Restricted Admin & Production Routes */}
          <Route
            path="/import"
            element={
              <ProtectedRoute allowedRoles={['admin', 'production_manager']}>
                <DataImport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/system-status"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <SystemStatus />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
