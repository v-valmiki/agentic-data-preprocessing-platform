import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

let openAiApiKey = '';

export const setOpenAiApiKey = (apiKey) => {
  openAiApiKey = apiKey.trim();
};

export const clearOpenAiApiKey = () => {
  openAiApiKey = '';
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000,
  withCredentials: false,
});

api.interceptors.request.use(
  (config) => {
    if (openAiApiKey) {
      config.headers['X-OpenAI-API-Key'] = openAiApiKey;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.code === 'ERR_NETWORK') {
      const enhancedError = new Error('Cannot connect to the API server.');
      enhancedError.isNetworkError = true;
      return Promise.reject(enhancedError);
    }
    return Promise.reject(error);
  }
);

export const uploadFile = async (file) => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post('/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

  return response.data;
};

export const executeCommand = async (datasetId, command, workflowId = null) => {
  const response = await api.post('/command', {
    dataset_id: datasetId,
    workflow_id: workflowId,
    command: command.trim(),
  });

  return response.data;
};

export const getDataset = async (datasetId) => {
  const response = await api.get(`/dataset/${datasetId}`);
  return response.data;
};

export const downloadDataset = async (datasetId, format = 'csv') => {
  const response = await api.get(`/download/${datasetId}`, {
    params: { format },
    responseType: 'blob',
  });

  const extension = format === 'excel' ? 'xlsx' : 'csv';
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `dataset_${datasetId}.${extension}`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const createVisualization = async (datasetId, config) => {
  const response = await api.post('/visualize', {
    dataset_id: datasetId,
    chart_type: config.type,
    x_column: config.x,
    y_column: config.y,
    title: config.title,
  });

  return response.data;
};

export const createWorkflow = async (
  originalFilename,
  originalDatasetId,
  title = 'Untitled Workflow'
) => {
  const response = await api.post('/workflows', {
    title,
    original_filename: originalFilename,
    original_dataset_id: originalDatasetId,
  });

  return response.data;
};

export const listWorkflows = async (activeOnly = true) => {
  const response = await api.get('/workflows', {
    params: { active_only: activeOnly },
  });

  return response.data;
};

export const getWorkflow = async (workflowId) => {
  const response = await api.get(`/workflows/${workflowId}`);
  return response.data;
};

export const updateWorkflow = async (workflowId, updates) => {
  const response = await api.patch(`/workflows/${workflowId}`, updates);
  return response.data;
};

export const deleteWorkflow = async (workflowId) => {
  const response = await api.delete(`/workflows/${workflowId}`);
  return response.data;
};

export const getWorkflowOperations = async (workflowId) => {
  const response = await api.get(`/workflows/${workflowId}/operations`);
  return response.data;
};

export const getRecommendedPrompts = async (datasetId) => {
  const response = await api.post('/recommend-prompts', null, {
    params: { dataset_id: datasetId },
  });

  return response.data;
};

export default api;
