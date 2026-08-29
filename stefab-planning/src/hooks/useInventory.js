import { useApi } from './useApi';
import { getInventoryOverview, getComponentInventory, getProductionRecommendations } from '../api/inventory';

export function useInventory() {
  return useApi(getInventoryOverview, []);
}

export function useComponents() {
  return useApi(getComponentInventory, []);
}

export function useProductionRecommendations() {
  return useApi(getProductionRecommendations, []);
}
