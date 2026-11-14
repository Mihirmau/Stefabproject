import { useState, useEffect } from 'react';
import { getDbRowCounts } from '../../api/dashboard';
import { Database, RefreshCw, X } from 'lucide-react';

/**
 * DebugPanel - visible floating widget that shows live DB row counts.
 * Polls every 5 seconds so you can see numbers change immediately after import.
 * Only visible when the app is running locally (localhost).
 */
export default function DebugPanel() {
  const [counts, setCounts] = useState(null);
  const [lastImport, setLastImport] = useState(null);
  const [visible, setVisible] = useState(true);
  const [lastFetch, setLastFetch] = useState('');

  const fetchCounts = async () => {
    try {
      const result = await getDbRowCounts();
      setCounts(result.row_counts);
      setLastImport({ at: result.last_import_at, file: result.last_import_file });
      setLastFetch(new Date().toLocaleTimeString('en-IN'));
    } catch (err) {
      // ignore silently
    }
  };

  useEffect(() => {
    fetchCounts();
    const interval = setInterval(fetchCounts, 5000);
    return () => clearInterval(interval);
  }, []);

  // Only show on localhost
  if (!window.location.hostname.includes('localhost') && !window.location.hostname.includes('127.0.0.1')) {
    return null;
  }

  if (!visible) {
    return (
      <button
        onClick={() => setVisible(true)}
        className="fixed bottom-4 right-4 z-50 bg-navy-900 text-white text-xs px-3 py-2 rounded-full flex items-center gap-1 shadow-lg hover:bg-navy-700"
      >
        <Database size={12} /> DB Debug
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 bg-white border-2 border-navy-900 rounded-xl shadow-2xl p-4 w-64 text-xs">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5 font-bold text-navy-900">
          <Database size={14} /> PostgreSQL Row Counts
        </div>
        <div className="flex gap-1">
          <button onClick={fetchCounts} className="text-gray-400 hover:text-gray-600">
            <RefreshCw size={12} />
          </button>
          <button onClick={() => setVisible(false)} className="text-gray-400 hover:text-gray-600">
            <X size={12} />
          </button>
        </div>
      </div>

      {counts ? (
        <div className="space-y-1.5">
          {Object.entries(counts).map(([table, count]) => (
            <div key={table} className="flex justify-between items-center">
              <span className="text-gray-500 capitalize">{table.replace(/_/g, ' ')}</span>
              <span className="font-bold text-navy-900 bg-navy-50 px-2 py-0.5 rounded">{count}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-gray-400 text-center py-2">Connecting...</p>
      )}

      {lastImport?.file && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <p className="text-gray-400">Last import:</p>
          <p className="text-emerald-700 font-semibold truncate">{lastImport.file}</p>
          <p className="text-gray-400">{lastImport.at ? new Date(lastImport.at).toLocaleString('en-IN') : ''}</p>
        </div>
      )}

      <p className="mt-2 text-gray-300 text-center">Updated: {lastFetch}</p>
    </div>
  );
}
