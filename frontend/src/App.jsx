import React, { useState, useEffect, useCallback } from 'react';
import HomePage from './components/HomePage';
import CommandInput from './components/CommandInput';
import DataTable from './components/DataTable';
import HistoryTimeline from './components/HistoryTimeline';
import VisualizationPanel from './components/VisualizationPanel';
import { 
  executeCommand, 
  getDataset, 
  downloadDataset, 
  createVisualization,
  createWorkflow,
  getWorkflow,
  updateWorkflow,
  getWorkflowOperations,
  setOpenAiApiKey,
  clearOpenAiApiKey
} from './api';
import { AlertCircle, KeyRound, Loader, Home } from 'lucide-react';

function ApiKeyGate({ onSubmit }) {
  const [apiKey, setApiKey] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!apiKey.trim()) return;
    onSubmit(apiKey);
  };

  return (
    <div className="min-h-screen bg-numa-black flex items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-numa-dark border border-numa-gray rounded-lg p-6 shadow-lg"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-lg bg-numa-gray flex items-center justify-center">
            <KeyRound className="w-5 h-5 text-numa-blue" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-numa-white">Agentic Data Preprocessor</h1>
            <p className="text-sm text-gray-400">Use your own OpenAI API key for this session.</p>
          </div>
        </div>

        <label htmlFor="openai-key" className="block text-sm font-medium text-gray-300 mb-2">
          OpenAI API key
        </label>
        <input
          id="openai-key"
          type="password"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          autoComplete="off"
          placeholder="sk-..."
          className="w-full px-3 py-3 bg-numa-black border border-numa-gray rounded-lg text-numa-white placeholder-gray-500 focus:ring-2 focus:ring-numa-blue"
        />

        <p className="text-xs text-gray-500 mt-3">
          The key is stored only in browser memory and sent to the API as a request header.
          It is cleared when you refresh or close the page.
        </p>

        <button
          type="submit"
          disabled={!apiKey.trim()}
          className="mt-5 w-full bg-numa-blue hover:bg-numa-blue-dark disabled:bg-gray-600 disabled:cursor-not-allowed text-white py-3 rounded-lg font-medium transition-colors"
        >
          Continue
        </button>
      </form>
    </div>
  );
}

function App() {
  const [hasApiKey, setHasApiKey] = useState(false);
  const [currentView, setCurrentView] = useState('home');
  const [currentWorkflow, setCurrentWorkflow] = useState(null);
  const [currentDataset, setCurrentDataset] = useState(null);
  const [operationHistory, setOperationHistory] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const handleGoHome = useCallback(() => {
    setCurrentView('home');
    setCurrentWorkflow(null);
    setCurrentDataset(null);
    setOperationHistory([]);
    setError(null);
    setSuccessMessage(null);
  }, []);

  const handleApiKeySubmit = useCallback((apiKey) => {
    setOpenAiApiKey(apiKey);
    setHasApiKey(true);
  }, []);

  const handleClearApiKey = useCallback(() => {
    clearOpenAiApiKey();
    setHasApiKey(false);
    handleGoHome();
  }, [handleGoHome]);

  const handleCreateNewWorkflow = useCallback(async (dataset) => {
    try {
      const workflow = await createWorkflow(
        dataset.filename,
        dataset.id,
        "Untitled Workflow"
      );

      setCurrentWorkflow(workflow);
      setCurrentDataset(dataset);
      setCurrentView('workflow');
      setOperationHistory([]);
      
      setSuccessMessage('Created new workflow');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      console.error('Failed to create workflow:', err);
      setError('Failed to create workflow');
    }
  }, []);

  const handleSelectWorkflow = useCallback(async (workflow) => {
    try {
      setIsProcessing(true);
      const workflowData = await getWorkflow(workflow.id);
      const dataset = await getDataset(workflowData.current_dataset_id);
      const operations = await getWorkflowOperations(workflow.id);

      setCurrentWorkflow(workflowData);
      setCurrentDataset(dataset);
      setOperationHistory(operations.operations);
      setCurrentView('workflow');
    } catch (err) {
      console.error('Failed to load workflow:', err);
      setError('Failed to load workflow');
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const handleTitleChange = useCallback(async (newTitle) => {
    if (!currentWorkflow) return;
    try {
      const updated = await updateWorkflow(currentWorkflow.id, { title: newTitle });
      setCurrentWorkflow(updated);
      setSuccessMessage('Title updated');
      setTimeout(() => setSuccessMessage(null), 2000);
    } catch (err) {
      console.error('Failed to update title:', err);
      setError('Failed to update title');
    }
  }, [currentWorkflow]);

  const handleCommandSubmit = useCallback(async (command) => {
    if (!currentDataset || !currentWorkflow) {
      setError('No active workflow');
      return;
    }
  
    setIsProcessing(true);
    setError(null);
  
    try {
      const result = await executeCommand(currentDataset.id, command, currentWorkflow.id);
  
      if (result.success && result.new_dataset_id) {
        const [dataset, workflowData, operations] = await Promise.all([
          getDataset(result.new_dataset_id),
          getWorkflow(currentWorkflow.id),
          getWorkflowOperations(currentWorkflow.id),
        ]);

        setCurrentDataset(dataset);
        setCurrentWorkflow(workflowData);
        setOperationHistory(operations.operations);
        setSuccessMessage(result.description || 'Command completed');
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        let errorMsg = result.error || 'Operation failed';
        
        // Check for visualization-related errors
        if (errorMsg.includes('Axes') || errorMsg.includes('plot') || errorMsg.includes('Visualization Panel')) {
          errorMsg = 'For charts and visualizations, please use the Visualization Panel below instead of text commands.';
        }
        
        setError(errorMsg);
      }
    } catch (err) {
      console.error('Command execution error:', err);
      
      let errorMsg = err.response?.data?.detail || err.message || 'Failed to execute command';

      if (err.response?.status === 401) {
        errorMsg = 'Your OpenAI API key is missing or invalid. Please enter it again.';
        clearOpenAiApiKey();
        setHasApiKey(false);
      }
      
      // Detect visualization errors
      if (errorMsg.includes('Axes') || errorMsg.includes('Figure') || errorMsg.includes('plot')) {
        errorMsg = 'This command tried to create a visualization. Please use the Visualization Panel below to create charts.';
      }
      
      setError(errorMsg);
    } finally {
      setIsProcessing(false);
    }
  }, [currentDataset, currentWorkflow]);

  const handleSelectOperation = useCallback(async (operation) => {
    if (!operation.result_dataset_id) {
      setError('This operation has no saved result');
      return;
    }

    setIsProcessing(true);
    try {
      const dataset = await getDataset(operation.result_dataset_id);
      setCurrentDataset({
        ...dataset,
        preview: dataset.preview || [],
        column_info: dataset.column_info || {}
      });
      setSuccessMessage(`Jumped to version ${operation.version}`);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      console.error('Failed to load dataset version:', err);
      setError('Failed to load dataset version');
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const handleDownload = useCallback((format) => {
    if (!currentDataset) return;
    downloadDataset(currentDataset.id, format)
      .then(() => {
        setSuccessMessage(`Downloaded as ${format.toUpperCase()}`);
        setTimeout(() => setSuccessMessage(null), 3000);
      })
      .catch(err => {
        console.error('Download error:', err);
        setError('Download failed');
      });
  }, [currentDataset]);

  const handleCreateVisualization = useCallback(async (datasetId, config) => {
    try {
      const result = await createVisualization(datasetId, config);
      return result;
    } catch (err) {
      throw new Error(err.response?.data?.detail || 'Visualization failed');
    }
  }, []);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 10000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  if (!hasApiKey) {
    return <ApiKeyGate onSubmit={handleApiKeySubmit} />;
  }

  if (currentView === 'home') {
    return (
      <HomePage
        onSelectWorkflow={handleSelectWorkflow}
        onCreateNewWorkflow={handleCreateNewWorkflow}
        onClearApiKey={handleClearApiKey}
      />
    );
  }

  return (
    <div className="min-h-screen bg-numa-black">
      {/* Header */}
      <header className="bg-numa-dark shadow-lg border-b border-numa-gray">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <button
              onClick={handleGoHome}
              className="flex items-center gap-3 hover:opacity-80 transition-opacity"
            >
              <img src="boxes (3).png" alt="Numa" className="w-8 h-8" />
              <div className="text-left">
                <h1 className="text-2xl font-bold text-numa-white">Numa</h1>
                <p className="text-sm text-gray-400">Click to return home</p>
              </div>
            </button>
            
            {isProcessing && (
              <div className="flex items-center gap-2 text-numa-blue">
                <Loader className="w-5 h-5 animate-spin" />
                <span className="text-sm font-medium">Processing...</span>
              </div>
            )}

            <button
              onClick={handleClearApiKey}
              className="flex items-center gap-2 px-4 py-2 bg-numa-gray hover:bg-opacity-80 text-numa-white rounded-lg transition-colors"
            >
              <KeyRound className="w-5 h-5" />
              <span>Change API Key</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {successMessage && (
          <div className="mb-6 p-4 bg-green-900 bg-opacity-20 border border-green-700 rounded-lg text-green-400 flex items-center gap-2 animate-fade-in">
            <span>{successMessage}</span>
          </div>
        )}
        
        {error && (
          <div className="mb-6 p-4 bg-red-900 bg-opacity-20 border border-red-700 rounded-lg text-red-400 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-300 font-bold">
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-6">
            <CommandInput
              onCommandSubmit={handleCommandSubmit}
              isProcessing={isProcessing}
              disabled={!currentDataset}
              datasetId={currentDataset?.id}
            />
            
            <div className="bg-numa-dark rounded-lg shadow-lg p-4 border border-numa-gray">
              <h3 className="font-semibold mb-3 text-numa-white">Quick Actions</h3>
              <div className="space-y-2">
                <button
                  onClick={() => handleCommandSubmit('Remove all rows with missing values')}
                  disabled={isProcessing}
                  className="w-full text-left px-3 py-2 bg-numa-gray hover:bg-opacity-80 rounded text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-numa-white"
                >
                  Remove nulls
                </button>
                <button
                  onClick={() => handleCommandSubmit('Show summary statistics')}
                  disabled={isProcessing}
                  className="w-full text-left px-3 py-2 bg-numa-gray hover:bg-opacity-80 rounded text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-numa-white"
                >
                  Summary stats
                </button>
                <button
                  onClick={() => handleCommandSubmit('Remove duplicate rows')}
                  disabled={isProcessing}
                  className="w-full text-left px-3 py-2 bg-numa-gray hover:bg-opacity-80 rounded text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-numa-white"
                >
                  Remove duplicates
                </button>
              </div>
            </div>
            
            {operationHistory.length > 0 && (
              <HistoryTimeline
                operations={operationHistory}
                onSelectOperation={handleSelectOperation}
              />
            )}
          </div>

          <div className="lg:col-span-2 space-y-6">
            {currentDataset ? (
              <>
                <DataTable
                  dataset={currentDataset}
                  onDownload={handleDownload}
                  workflowTitle={currentWorkflow?.title}
                  onTitleChange={handleTitleChange}
                  key={currentDataset.id}
                />
                <VisualizationPanel
                  dataset={currentDataset}
                  onCreateVisualization={handleCreateVisualization}
                />
              </>
            ) : (
              <div className="bg-numa-dark rounded-lg shadow-lg p-12 text-center border border-numa-gray">
                <div className="w-16 h-16 bg-numa-gray rounded-full flex items-center justify-center mx-auto mb-4">
                  <Home className="w-8 h-8 text-gray-400" />
                </div>
                <h2 className="text-xl font-semibold text-numa-white mb-2">No Dataset Loaded</h2>
                <p className="text-gray-400">Return home to select a workflow</p>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="bg-numa-dark border-t border-numa-gray mt-12">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <p className="text-center text-sm text-gray-400">
            Built with FastAPI, React, and OpenAI
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;
