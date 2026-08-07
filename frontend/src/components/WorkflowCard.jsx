import React, { useState } from 'react';
import { FileText, Calendar, Layers, Trash2, Edit2, Check, X } from 'lucide-react';

const WorkflowCard = ({ workflow, onSelect, onDelete, onRefresh }) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState(workflow.title);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleSaveTitle = async () => {
    if (editedTitle.trim() && editedTitle !== workflow.title) {
      try {
        const { updateWorkflow } = await import('../api');
        await updateWorkflow(workflow.id, { title: editedTitle.trim() });
        onRefresh();
      } catch (err) {
        console.error('Failed to update title:', err);
      }
    }
    setIsEditingTitle(false);
  };

  const handleCancelEdit = () => {
    setEditedTitle(workflow.title);
    setIsEditingTitle(false);
  };

  const handleDelete = async (e) => {
    e.stopPropagation();
    if (window.confirm(`Delete workflow "${workflow.title}"? This action cannot be undone.`)) {
      setIsDeleting(true);
      await onDelete();
    }
  };

  const formatDate = (isoString) => {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div
      className={`bg-numa-dark rounded-lg shadow-lg hover:shadow-xl transition-all cursor-pointer overflow-hidden border border-numa-gray hover:border-numa-blue ${
        isDeleting ? 'opacity-50' : ''
      }`}
      onClick={() => !isEditingTitle && onSelect()}
    >
      {/* Card header */}
      <div className="p-6 border-b border-numa-gray">
        {isEditingTitle ? (
          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              value={editedTitle}
              onChange={(e) => setEditedTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveTitle();
                if (e.key === 'Escape') handleCancelEdit();
              }}
              className="flex-1 px-2 py-1 text-lg font-bold bg-numa-black border-2 border-numa-blue rounded focus:outline-none text-numa-white"
              autoFocus
            />
            <button
              onClick={handleSaveTitle}
              className="p-1 text-green-400 hover:bg-green-900 hover:bg-opacity-20 rounded"
            >
              <Check className="w-4 h-4" />
            </button>
            <button
              onClick={handleCancelEdit}
              className="p-1 text-red-400 hover:bg-red-900 hover:bg-opacity-20 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <h3 className="text-lg font-bold text-numa-white truncate">
                {workflow.title}
              </h3>
              <p className="text-sm text-gray-400 mt-1 flex items-center gap-1">
                <FileText className="w-3 h-3" />
                {workflow.original_filename}
              </p>
            </div>
            <div className="flex items-center gap-1 ml-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsEditingTitle(true);
                }}
                className="p-1 text-gray-400 hover:text-numa-blue hover:bg-numa-blue hover:bg-opacity-10 rounded transition-colors"
                title="Edit title"
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                onClick={handleDelete}
                className="p-1 text-gray-400 hover:text-red-400 hover:bg-red-900 hover:bg-opacity-10 rounded transition-colors"
                title="Delete workflow"
                disabled={isDeleting}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Card body */}
      <div className="p-6 space-y-3">
        {/* Statistics */}
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2 text-gray-400">
            <Layers className="w-4 h-4" />
            <span>{workflow.total_operations} operation{workflow.total_operations !== 1 ? 's' : ''}</span>
          </div>
          <div className="flex items-center gap-2 text-gray-400">
            <Calendar className="w-4 h-4" />
            <span>Last edited</span>
          </div>
        </div>

        {/* Timestamps */}
        <div className="text-xs text-gray-500">
          <p>Created: {formatDate(workflow.created_at)}</p>
          <p>Updated: {formatDate(workflow.updated_at)}</p>
        </div>

        {/* Description if exists */}
        {workflow.description && (
          <p className="text-sm text-gray-400 line-clamp-2">
            {workflow.description}
          </p>
        )}
      </div>

      {/* Card footer */}
      <div className="px-6 py-3 bg-numa-black border-t border-numa-gray">
        <button
          onClick={() => onSelect()}
          className="w-full text-center text-sm font-medium text-numa-blue hover:text-numa-blue-dark"
        >
          Open Workflow →
        </button>
      </div>
    </div>
  );
};

export default WorkflowCard;
