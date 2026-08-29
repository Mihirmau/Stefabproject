import apiClient from './client';

export function getInventoryOverview() {
  return apiClient('/inventory');
}

export function updateInventory(machineId, updateData) {
  return apiClient(`/inventory/${machineId}`, {
    method: 'PUT',
    body: JSON.stringify(updateData),
  });
}

export function getComponentInventory() {
  return apiClient('/inventory/components');
}

export function getProductionRecommendations() {
  return apiClient('/production/recommendations');
}
