import React, { useState } from 'react';
import { BarChart, Download, X } from 'lucide-react';

const VisualizationPanel = ({ dataset, onCreateVisualization }) => {
  const [showConfig, setShowConfig] = useState(false);
  const [chartType, setChartType] = useState('scatter');
  const [xColumn, setXColumn] = useState('');
  const [yColumn, setYColumn] = useState('');
  const [title, setTitle] = useState('');
  const [currentViz, setCurrentViz] = useState(null);
  const [loading, setLoading] = useState(false);

  if (!dataset || !dataset.column_info) {
    return null;
  }

  const columns = Object.keys(dataset.column_info);
  const numericColumns = columns.filter(col => 
    dataset.column_info[col].includes('int') || 
    dataset.column_info[col].includes('float')
  );

  const handleGenerate = async () => {
    if (!xColumn || (chartType !== 'histogram' && !yColumn)) {
      alert('Please select required columns');
      return;
    }

    setLoading(true);
    
    try {
      const config = {
        type: chartType,
        x: xColumn,
        y: yColumn,
        title: title || `${chartType} Chart`
      };
      
      const result = await onCreateVisualization(dataset.id, config);
      setCurrentViz(result);
      setShowConfig(false);
    } catch (error) {
      alert('Failed to create visualization: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!currentViz) return;
    
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${currentViz.image_base64}`;
    link.download = `chart_${currentViz.visualization_id}.png`;
    link.click();
  };

  return (
    <div className="bg-numa-dark rounded-lg shadow-lg p-6 border border-numa-gray">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold flex items-center gap-2 text-numa-white">
          <BarChart className="w-6 h-6 text-numa-blue" />
          Visualizations
        </h2>
        
        <button
          onClick={() => setShowConfig(!showConfig)}
          className="px-4 py-2 bg-numa-blue text-white rounded-lg hover:bg-numa-blue-dark transition-colors"
        >
          {showConfig ? 'Cancel' : 'Create Chart'}
        </button>
      </div>
      
      {/* Configuration panel */}
      {showConfig && (
        <div className="mb-6 p-4 border border-numa-gray rounded-lg bg-numa-black">
          <h3 className="font-semibold mb-3 text-numa-white">Chart Configuration</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Chart type */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Chart Type
              </label>
              <select
                value={chartType}
                onChange={(e) => setChartType(e.target.value)}
                className="w-full p-2 bg-numa-dark border border-numa-gray rounded focus:ring-2 focus:ring-numa-blue text-numa-white"
              >
                <option value="scatter">Scatter Plot</option>
                <option value="line">Line Chart</option>
                <option value="bar">Bar Chart</option>
                <option value="histogram">Histogram</option>
              </select>
            </div>
            
            {/* X Column */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                X-Axis Column
              </label>
              <select
                value={xColumn}
                onChange={(e) => setXColumn(e.target.value)}
                className="w-full p-2 bg-numa-dark border border-numa-gray rounded focus:ring-2 focus:ring-numa-blue text-numa-white"
              >
                <option value="">Select column...</option>
                {numericColumns.map(col => (
                  <option key={col} value={col}>{col}</option>
                ))}
              </select>
            </div>
            
            {/* Y Column (not needed for histogram) */}
            {chartType !== 'histogram' && (
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Y-Axis Column
                </label>
                <select
                  value={yColumn}
                  onChange={(e) => setYColumn(e.target.value)}
                  className="w-full p-2 bg-numa-dark border border-numa-gray rounded focus:ring-2 focus:ring-numa-blue text-numa-white"
                >
                  <option value="">Select column...</option>
                  {numericColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </select>
              </div>
            )}
            
            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Chart Title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="My Chart"
                className="w-full p-2 bg-numa-dark border border-numa-gray rounded focus:ring-2 focus:ring-numa-blue text-numa-white placeholder-gray-500"
              />
            </div>
          </div>
          
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="mt-4 w-full bg-green-600 text-white py-2 rounded-lg hover:bg-green-700 disabled:bg-gray-600 transition-colors"
          >
            {loading ? 'Generating...' : 'Generate Chart'}
          </button>
        </div>
      )}
      
      {/* Display current visualization */}
      {currentViz && (
        <div className="relative">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-300">
              {chartType.charAt(0).toUpperCase() + chartType.slice(1)} Chart
            </span>
            <div className="flex gap-2">
              <button
                onClick={handleDownload}
                className="p-2 text-gray-400 hover:text-green-400 transition-colors"
                title="Download"
              >
                <Download className="w-5 h-5" />
              </button>
              <button
                onClick={() => setCurrentViz(null)}
                className="p-2 text-gray-400 hover:text-red-400 transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          
          <img
            src={`data:image/png;base64,${currentViz.image_base64}`}
            alt="Visualization"
            className="w-full rounded-lg border border-numa-gray"
          />
        </div>
      )}
    </div>
  );
};

export default VisualizationPanel;