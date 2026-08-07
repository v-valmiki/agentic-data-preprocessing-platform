import React, { useState, useEffect } from 'react';
import { KeyRound, Plus, Loader, Folder } from 'lucide-react';
import WorkflowCard from './WorkflowCard';
import FileUpload from './FileUpload';

const HomePage = ({ onSelectWorkflow, onCreateNewWorkflow, onClearApiKey }) => {
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);

  useEffect(() => {
    loadWorkflows();
  }, []);

  const loadWorkflows = async () => {
    setLoading(true);
    try {
      const { listWorkflows } = await import('../api');
      const data = await listWorkflows(true);
      setWorkflows(data.workflows);
    } catch (err) {
      console.error('Failed to load workflows:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadSuccess = async (dataset) => {
    setShowUpload(false);
    await onCreateNewWorkflow(dataset);
    loadWorkflows();
  };

  const handleDeleteWorkflow = async (workflowId) => {
    try {
      const { deleteWorkflow } = await import('../api');
      await deleteWorkflow(workflowId);
      loadWorkflows();
    } catch (err) {
      console.error('Failed to delete workflow:', err);
    }
  };

  return (
    <div className="min-h-screen bg-numa-black">
      <header className="bg-numa-dark shadow-lg border-b border-numa-gray">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
            <img src="boxes (3).png" alt="Numa" className="w-12 h-12 rounded-lg object-cover" />
              <div>
                <h1 className="text-3xl font-bold text-numa-white">Numa</h1>
                <p className="text-sm text-gray-400 mt-1">AI-powered data preprocessing workspace</p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <button
                onClick={onClearApiKey}
                className="flex items-center gap-2 px-4 py-3 bg-numa-gray text-numa-white rounded-lg hover:bg-opacity-80 transition-colors font-medium"
              >
                <KeyRound className="w-5 h-5" />
                Change API Key
              </button>
              <button
                onClick={() => setShowUpload(true)}
                className="flex items-center gap-2 px-6 py-3 bg-numa-blue text-white rounded-lg hover:bg-numa-blue-dark transition-colors font-medium"
              >
                <Plus className="w-5 h-5" />
                New Workflow
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {showUpload ? (
          <div className="max-w-2xl mx-auto">
            <div className="mb-4">
              <button
                onClick={() => setShowUpload(false)}
                className="text-numa-blue hover:text-numa-blue-dark font-medium"
              >
                ← Back to workflows
              </button>
            </div>
            <FileUpload onUploadSuccess={handleUploadSuccess} />
          </div>
        ) : (
          <>
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-numa-white flex items-center gap-2">
                <Folder className="w-6 h-6 text-gray-400" />
                Your Workflows
              </h2>
              <p className="text-gray-400 mt-1">
                {workflows.length} workflow{workflows.length !== 1 ? 's' : ''} saved
              </p>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader className="w-8 h-8 animate-spin text-numa-blue" />
              </div>
            ) : workflows.length === 0 ? (
              <div className="bg-numa-dark rounded-lg shadow-lg p-12 text-center border border-numa-gray">
                <div className="w-16 h-16 bg-numa-gray rounded-full flex items-center justify-center mx-auto mb-4">
                  <Folder className="w-8 h-8 text-gray-400" />
                </div>
                <h3 className="text-xl font-semibold text-numa-white mb-2">No workflows yet</h3>
                <p className="text-gray-400 mb-6">Upload a dataset to create your first workflow</p>
                <button
                  onClick={() => setShowUpload(true)}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-numa-blue text-white rounded-lg hover:bg-numa-blue-dark transition-colors font-medium"
                >
                  <Plus className="w-5 h-5" />
                  Create First Workflow
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {workflows.map((workflow) => (
                  <WorkflowCard
                    key={workflow.id}
                    workflow={workflow}
                    onSelect={() => onSelectWorkflow(workflow)}
                    onDelete={() => handleDeleteWorkflow(workflow.id)}
                    onRefresh={loadWorkflows}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default HomePage;
