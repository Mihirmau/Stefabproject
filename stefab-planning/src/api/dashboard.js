import apiClient from './client';

export function getDashboardSummary() {
  return apiClient('/dashboard/summary');
}

export function getDbRowCounts() {
  return apiClient('/dashboard/debug/row-counts');
}
