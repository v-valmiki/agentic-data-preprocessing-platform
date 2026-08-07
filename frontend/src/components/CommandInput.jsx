import React, { useState, useEffect, useCallback } from 'react';
import { Send, Loader, Sparkles, RefreshCw } from 'lucide-react';

const CommandInput = ({ onCommandSubmit, isProcessing, disabled, datasetId }) => {
  const [command, setCommand] = useState('');
  const [showExamples, setShowExamples] = useState(true);
  const [recommendedPrompts, setRecommendedPrompts] = useState([]);
  const [datasetSummary, setDatasetSummary] = useState(null);
  const [loadingPrompts, setLoadingPrompts] = useState(false);

  const loadRecommendedPrompts = useCallback(async () => {
    if (!datasetId) return;
    
    setLoadingPrompts(true);
    try {
      const { getRecommendedPrompts } = await import('../api');
      const response = await getRecommendedPrompts(datasetId);
      setRecommendedPrompts(response.prompts);
      setDatasetSummary(response.dataset_summary);
    } catch (err) {
      console.error('Failed to load prompts:', err);
      setRecommendedPrompts([
        "Remove all rows with missing values",
        "Remove duplicate rows",
        "Show summary statistics",
        "Sort data by first column",
      ]);
    } finally {
      setLoadingPrompts(false);
    }
  }, [datasetId]);

  useEffect(() => {
    if (datasetId) {
      loadRecommendedPrompts();
    }
  }, [datasetId, loadRecommendedPrompts]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!command.trim() || isProcessing) return;
    onCommandSubmit(command.trim());
    setCommand('');
    setShowExamples(false);
  };

  const selectExample = (example) => {
    setCommand(example);
    setShowExamples(false);
  };

  return (
    <div className="bg-numa-dark rounded-lg shadow-lg p-6 border border-numa-gray">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold flex items-center gap-2 text-numa-white">
          <Sparkles className="w-6 h-6 text-numa-blue" />
          AI Command
        </h2>
        {datasetId && (
          <button
            onClick={loadRecommendedPrompts}
            disabled={loadingPrompts}
            className="p-2 text-gray-400 hover:text-numa-blue transition-colors"
            title="Refresh prompts"
          >
            <RefreshCw className={`w-5 h-5 ${loadingPrompts ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
      
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <textarea
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Describe what you want to do with your data..."
            disabled={disabled || isProcessing}
            className="w-full p-4 pr-12 bg-numa-black border border-numa-gray rounded-lg focus:ring-2 focus:ring-numa-blue focus:border-transparent resize-none disabled:opacity-50 disabled:cursor-not-allowed text-numa-white placeholder-gray-500"
            rows={3}
          />
          
          <button
            type="submit"
            disabled={!command.trim() || disabled || isProcessing}
            className="absolute right-2 bottom-2 p-2 bg-numa-blue text-white rounded-md hover:bg-numa-blue-dark disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors"
          >
            {isProcessing ? (
              <Loader className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        </div>
        
        <div className="text-sm text-gray-400 text-right">
          {command.length} / 500 characters
        </div>
      </form>
      
      {datasetSummary && (
        <div className="mt-4 p-3 bg-numa-black border border-numa-gray rounded-lg text-sm">
          <p className="text-gray-300">
            <strong className="text-numa-white">Dataset:</strong> {datasetSummary.rows} rows × {datasetSummary.columns} columns
          </p>
          {datasetSummary.columns_with_nulls?.length > 0 && (
            <p className="text-orange-400 mt-1">
              Contains missing values in: {datasetSummary.columns_with_nulls.join(', ')}
            </p>
          )}
          {datasetSummary.has_duplicates && (
            <p className="text-orange-400 mt-1">
              Contains duplicate rows
            </p>
          )}
        </div>
      )}
      
      {showExamples && recommendedPrompts.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-numa-white mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-numa-blue" />
            Smart suggestions for your data:
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {recommendedPrompts.map((prompt, index) => (
              <button
                key={index}
                onClick={() => selectExample(prompt)}
                disabled={disabled || isProcessing}
                className="text-left p-3 bg-numa-gray hover:bg-opacity-80 border border-numa-gray hover:border-numa-blue rounded-lg text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-gray-300">{prompt}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      
      <div className="mt-6 p-4 bg-numa-gray bg-opacity-50 border border-numa-gray rounded-lg">
        <h4 className="font-semibold text-numa-white mb-2">Tips:</h4>
        <ul className="text-sm text-gray-400 space-y-1">
          <li>Prompts above are generated based on your specific dataset</li>
          <li>Use natural language - no coding required</li>
          <li>Each command creates a new version you can return to</li>
          <li>Ask for visualizations: "plot X vs Y"</li>
        </ul>
      </div>
    </div>
  );
};

export default CommandInput;