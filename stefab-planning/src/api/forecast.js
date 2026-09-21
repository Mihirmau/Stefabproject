import apiClient from './client';

export function getMachineForecast(machineId) {
  return apiClient(`/forecast/${machineId}`);
}

export function getForecastSummary() {
  return apiClient('/forecast/summary');
}

export function getModelBenchmarks() {
  return apiClient('/forecast/comparison');
}

export function triggerRetrainModels() {
  return apiClient('/forecast/retrain', {
    method: 'POST',
  });
}
