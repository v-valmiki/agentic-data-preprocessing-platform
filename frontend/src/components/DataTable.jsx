import React, { useState } from 'react';
import { Table, Download, Edit2, Check, X } from 'lucide-react';

const DataTable = ({ dataset, onDownload, workflowTitle, onTitleChange }) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState(workflowTitle || 'Untitled Workflow');
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 20;

  if (!dataset || !dataset.preview) {
    return (
      <div className="bg-numa-dark rounded-lg shadow-lg p-6 border border-numa-gray">
        <p className="text-gray-400 text-center">No data to display</p>
      </div>
    );
  }

  const columns = dataset.preview.length > 0 ? Object.keys(dataset.preview[0]) : [];
  const totalRows = dataset.rows;
  const totalPages = Math.ceil(dataset.preview.length / rowsPerPage);
  const startIdx = (currentPage - 1) * rowsPerPage;
  const endIdx = startIdx + rowsPerPage;
  const currentData = dataset.preview.slice(startIdx, endIdx);

  const handleSaveTitle = () => {
    if (editedTitle.trim() && editedTitle !== workflowTitle) {
      onTitleChange(editedTitle.trim());
    }
    setIsEditingTitle(false);
  };

  const handleCancelEdit = () => {
    setEditedTitle(workflowTitle);
    setIsEditingTitle(false);
  };

  const formatValue = (value) => {
    if (value === null || value === undefined) {
      return <span className="text-gray-500 italic">null</span>;
    }
    if (typeof value === 'number') {
      return value.toLocaleString();
    }
    if (typeof value === 'boolean') {
      return value ? 'true' : 'false';
    }
    return String(value);
  };

  return (
    <div className="bg-numa-dark rounded-lg shadow-lg overflow-hidden border border-numa-gray">
      {/* Header with editable title */}
      <div className="p-6 border-b border-numa-gray">
        <div className="flex items-center justify-between mb-2">
          {/* Editable Title */}
          {isEditingTitle ? (
            <div className="flex items-center gap-2 flex-1">
              <input
                type="text"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTitle();
                  if (e.key === 'Escape') handleCancelEdit();
                }}
                className="text-2xl font-bold px-2 py-1 bg-numa-black border-2 border-numa-blue rounded focus:outline-none flex-1 text-numa-white"
                autoFocus
              />
              <button
                onClick={handleSaveTitle}
                className="p-2 text-green-400 hover:bg-green-900 hover:bg-opacity-20 rounded"
                title="Save"
              >
                <Check className="w-5 h-5" />
              </button>
              <button
                onClick={handleCancelEdit}
                className="p-2 text-red-400 hover:bg-red-900 hover:bg-opacity-20 rounded"
                title="Cancel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-1">
              <h2 className="text-2xl font-bold text-numa-white">{workflowTitle || 'Untitled Workflow'}</h2>
              <button
                onClick={() => setIsEditingTitle(true)}
                className="p-1 text-gray-400 hover:text-numa-blue transition-colors"
                title="Edit title"
              >
                <Edit2 className="w-4 h-4" />
              </button>
            </div>
          )}
          
          {/* Download buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => onDownload('csv')}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              <Download className="w-4 h-4" />
              CSV
            </button>
            <button
              onClick={() => onDownload('excel')}
              className="flex items-center gap-2 px-4 py-2 bg-numa-blue text-white rounded-lg hover:bg-numa-blue-dark transition-colors"
            >
              <Download className="w-4 h-4" />
              Excel
            </button>
          </div>
        </div>
        
        {/* Dataset info */}
        <div className="flex items-center gap-4 text-sm text-gray-400">
          <span className="font-medium text-gray-300">{dataset.filename}</span>
          <span>•</span>
          <span>{totalRows.toLocaleString()} rows × {dataset.columns} columns</span>
        </div>
        
        {/* Column types */}
        {dataset.column_info && (
          <div className="mt-4 p-3 bg-numa-black border border-numa-gray rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <Table className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-semibold text-gray-300">Column Types:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(dataset.column_info).map(([col, type]) => (
                <span
                  key={col}
                  className="px-2 py-1 bg-numa-gray border border-numa-gray rounded text-xs"
                >
                  <span className="font-medium text-numa-white">{col}</span>
                  <span className="text-gray-400 ml-1">({type})</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      
      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-numa-gray border-b border-numa-gray">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-400 uppercase">
                #
              </th>
              {columns.map((column) => (
                <th
                  key={column}
                  className="px-4 py-3 text-left text-xs font-semibold text-gray-400 uppercase"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-numa-gray">
            {currentData.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                className="hover:bg-numa-gray hover:bg-opacity-50 transition-colors"
              >
                <td className="px-4 py-3 text-sm text-gray-400 font-medium">
                  {startIdx + rowIndex + 1}
                </td>
                {columns.map((column) => (
                  <td
                    key={column}
                    className="px-4 py-3 text-sm text-numa-white"
                  >
                    {formatValue(row[column])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      
      {/* Pagination */}
      {totalPages > 1 && (
        <div className="p-4 border-t border-numa-gray flex items-center justify-between">
          <p className="text-sm text-gray-400">
            Showing {startIdx + 1} to {Math.min(endIdx, dataset.preview.length)} of {dataset.preview.length} rows
            {dataset.preview.length < totalRows && (
              <span className="text-gray-500"> (preview only)</span>
            )}
          </p>
          
          <div className="flex gap-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1 bg-numa-gray border border-numa-gray rounded hover:bg-opacity-80 disabled:opacity-50 disabled:cursor-not-allowed text-numa-white"
            >
              Previous
            </button>
            
            <div className="flex gap-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }
                
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`px-3 py-1 border rounded ${
                      currentPage === pageNum
                        ? 'bg-numa-blue text-white border-numa-blue'
                        : 'bg-numa-gray border-numa-gray hover:bg-opacity-80 text-numa-white'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
            
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1 bg-numa-gray border border-numa-gray rounded hover:bg-opacity-80 disabled:opacity-50 disabled:cursor-not-allowed text-numa-white"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DataTable;
