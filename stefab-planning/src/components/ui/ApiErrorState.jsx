import { AlertTriangle, RefreshCw, ServerOff } from 'lucide-react';

/**
 * Enterprise error feedback component displayed when an API or backend connection fails.
 */
export function ApiErrorState({ error, onRetry, compact = false, title = 'Data Temporarily Unavailable' }) {
  if (compact) {
    return (
      <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-3 text-red-700 text-xs">
        <div className="flex items-center gap-2">
          <AlertTriangle size={15} className="text-red-600 flex-shrink-0" />
          <span>{error || 'Unable to fetch data from planning server.'}</span>
        </div>
        {onRetry && (
          <button
            onClick={onRetry}
            className="flex items-center gap-1 font-semibold text-red-700 hover:text-red-900 bg-white border border-red-200 px-2.5 py-1 rounded-lg transition-colors"
          >
            <RefreshCw size={12} />
            Retry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="card p-8 text-center max-w-lg mx-auto my-6 border-red-100 bg-gradient-to-b from-white to-red-50/20">
      <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4 text-red-600">
        <ServerOff size={24} />
      </div>
      <h3 className="text-base font-bold text-gray-900 mb-1">{title}</h3>
      <p className="text-xs text-gray-500 mb-5 leading-relaxed">
        {error || 'The system could not establish a connection to the PostgreSQL database or FastAPI backend service.'}
      </p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-2 btn-secondary text-xs px-4 py-2"
        >
          <RefreshCw size={14} />
          Reconnect
        </button>
      )}
    </div>
  );
}

export default ApiErrorState;
