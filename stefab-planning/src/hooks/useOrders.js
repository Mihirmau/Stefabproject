import { useApi } from './useApi';
import { getOrders, getRegionalAnalytics, getSegmentAnalytics } from '../api/orders';

export function useOrders(params = {}) {
  return useApi(() => getOrders(params), [JSON.stringify(params)]);
}

export function useRegionalSummary(months = 24) {
  return useApi(() => getRegionalAnalytics(months), [months]);
}

export function useSegmentSummary(months = 24) {
  return useApi(() => getSegmentAnalytics(months), [months]);
}
