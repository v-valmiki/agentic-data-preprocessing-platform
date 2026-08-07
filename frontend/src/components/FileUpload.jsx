import React, { useState } from 'react';
import { Upload, FileText, X } from 'lucide-react';

const FileUpload = ({ onUploadSuccess }) => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  const handleFileSelect = (event) => {
    const file = event.target.files[0];
    
    if (!file) return;
    
    const validTypes = [
      'text/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];
    
    if (!validTypes.includes(file.type) && 
        !file.name.endsWith('.csv') && 
        !file.name.endsWith('.xlsx') && 
        !file.name.endsWith('.xls')) {
      setError('Please upload a CSV or Excel file');
      return;
    }
    
    if (file.size > 500 * 1024 * 1024) {
      setError('File size must be less than 500MB');
      return;
    }
    
    setSelectedFile(file);
    setError(null);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    
    setUploading(true);
    setError(null);
    
    try {
      const { uploadFile } = await import('../api');
      const result = await uploadFile(selectedFile);
      onUploadSuccess(result);
      setSelectedFile(null);
    } catch (err) {
      setError(err.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleClear = () => {
    setSelectedFile(null);
    setError(null);
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return bytes + ' bytes';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  return (
    <div className="bg-numa-dark rounded-lg shadow-lg p-6 border border-numa-gray">
      <h2 className="text-2xl font-bold mb-4 flex items-center gap-2 text-numa-white">
        <Upload className="w-6 h-6 text-numa-blue" />
        Upload Dataset
      </h2>
      
      {/* File input area */}
      <div className="border-2 border-dashed border-numa-gray rounded-lg p-8 text-center hover:border-numa-blue transition-colors">
        {!selectedFile ? (
          <div>
            <input
              type="file"
              id="file-upload"
              className="hidden"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileSelect}
            />
            <label
              htmlFor="file-upload"
              className="cursor-pointer flex flex-col items-center"
            >
              <Upload className="w-12 h-12 text-gray-400 mb-2" />
              <span className="text-lg font-medium text-gray-300">
                Click to upload or drag and drop
              </span>
              <span className="text-sm text-gray-500 mt-1">
                CSV or Excel (max 500MB)
              </span>
            </label>
          </div>
        ) : (
          <div className="flex items-center justify-between bg-numa-black p-4 rounded border border-numa-gray">
            <div className="flex items-center gap-3">
              <FileText className="w-8 h-8 text-numa-blue" />
              <div className="text-left">
                <p className="font-medium text-numa-white">{selectedFile.name}</p>
                <p className="text-sm text-gray-400">{formatFileSize(selectedFile.size)}</p>
              </div>
            </div>
            <button
              onClick={handleClear}
              className="text-gray-400 hover:text-red-400 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
      
      {/* Error message */}
      {error && (
        <div className="mt-4 p-3 bg-red-900 bg-opacity-20 border border-red-700 rounded text-red-400 text-sm">
          {error}
        </div>
      )}
      
      {/* Upload button */}
      {selectedFile && (
        <button
          onClick={handleUpload}
          disabled={uploading}
          className="mt-4 w-full bg-numa-blue text-white py-3 rounded-lg font-medium hover:bg-numa-blue-dark disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors"
        >
          {uploading ? 'Uploading...' : 'Upload and Start Processing'}
        </button>
      )}
    </div>
  );
};

export default FileUpload;