import React, { useState } from 'react';
import { History, CheckCircle, XCircle, Clock, Code, ChevronDown, ChevronRight, Package } from 'lucide-react';

const HistoryTimeline = ({ operations, onSelectOperation }) => {
  const [expandedOps, setExpandedOps] = useState(new Set());

  if (!operations || operations.length === 0) {
    return (
      <div className="bg-numa-dark rounded-lg shadow-lg p-6 border border-numa-gray">
        <h2 className="text-2xl font-bold mb-4 flex items-center gap-2 text-numa-white">
          <History className="w-6 h-6 text-numa-blue" />
          Operation Log
        </h2>
        <p className="text-gray-400 text-center py-8">
          No operations yet. Start by running commands on your data.
        </p>
      </div>
    );
  }

  const toggleExpand = (opId) => {
    setExpandedOps(prev => {
      const next = new Set(prev);
      if (next.has(opId)) {
        next.delete(opId);
      } else {
        next.add(opId);
      }
      return next;
    });
  };

  const formatTime = (seconds) => {
    if (seconds < 1) return `${(seconds * 1000).toFixed(0)}ms`;
    return `${seconds.toFixed(2)}s`;
  };

  const formatTimestamp = (isoString) => {
    const date = new Date(isoString);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  return (
    <div className="bg-numa-dark rounded-lg shadow-lg p-6 border border-numa-gray">
      <h2 className="text-2xl font-bold mb-4 flex items-center gap-2 text-numa-white">
        <History className="w-6 h-6 text-numa-blue" />
        Operation Log
      </h2>
      
      <div className="space-y-3">
        {operations.map((op, index) => {
          const isExpanded = expandedOps.has(op.id);
          const isSuccess = op.status === 'success';
          
          return (
            <div
              key={op.id}
              className={`border rounded-lg overflow-hidden transition-all ${
                isSuccess
                  ? 'border-green-700 bg-green-900 bg-opacity-10'
                  : 'border-red-700 bg-red-900 bg-opacity-10'
              }`}
            >
              {/* Operation header */}
              <div className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3 flex-1">
                    {/* Status icon */}
                    {isSuccess ? (
                      <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                    )}
                    
                    {/* Operation info */}
                    <div className="flex-1 min-w-0">
                      {/* Version badge and timestamp */}
                      <div className="flex items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 bg-numa-blue text-white text-xs font-bold rounded">
                          v{op.version}
                        </span>
                        <span className="text-xs text-gray-400">
                          {formatTimestamp(op.created_at)}
                        </span>
                      </div>
                      
                      {/* Command */}
                      <p className="text-sm text-gray-300 font-medium mb-1">
                        "{op.command}"
                      </p>
                      
                      {/* Description */}
                      <p className="text-sm text-gray-400">
                        {op.description}
                      </p>
                      
                      {/* Pandas function badge */}
                      {op.pandas_function && (
                        <div className="flex items-center gap-2 mt-2">
                          <Package className="w-3 h-3 text-purple-400" />
                          <span className="text-xs font-mono bg-purple-900 bg-opacity-30 text-purple-300 px-2 py-0.5 rounded border border-purple-700">
                            pandas.{op.pandas_function}
                          </span>
                        </div>
                      )}
                      
                      {/* Metadata */}
                      <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatTime(op.execution_time)}
                        </span>
                        {op.result_dataset_id && (
                          <button
                            onClick={() => onSelectOperation(op)}
                            className="text-numa-blue hover:text-numa-blue-dark font-medium"
                          >
                            → Jump to this version
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  {/* Expand button */}
                  {op.code && (
                    <button
                      onClick={() => toggleExpand(op.id)}
                      className="ml-2 p-1 hover:bg-numa-gray hover:bg-opacity-50 rounded transition-colors"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-5 h-5 text-gray-400" />
                      ) : (
                        <ChevronRight className="w-5 h-5 text-gray-400" />
                      )}
                    </button>
                  )}
                </div>
              </div>
              
              {/* Expanded code section */}
              {isExpanded && op.code && (
                <div className="border-t border-numa-gray bg-numa-black p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Code className="w-4 h-4 text-gray-400" />
                    <span className="text-sm font-semibold text-gray-300">
                      Generated Code:
                    </span>
                  </div>
                  <pre className="bg-black text-gray-100 p-3 rounded text-xs overflow-x-auto font-mono border border-numa-gray">
                    <code>{op.code}</code>
                  </pre>
                </div>
              )}
              
              {/* Error message */}
              {!isSuccess && op.error_message && (
                <div className="border-t border-red-700 bg-red-900 bg-opacity-20 p-4">
                  <p className="text-sm text-red-400">
                    <strong>Error:</strong> {op.error_message}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
      
      {/* Summary */}
      <div className="mt-4 pt-4 border-t border-numa-gray">
        <p className="text-sm text-gray-400 text-center">
          Total operations: {operations.length} | 
          Success: {operations.filter(op => op.status === 'success').length} | 
          Failed: {operations.filter(op => op.status === 'error').length}
        </p>
      </div>
    </div>
  );
};

export default HistoryTimeline;