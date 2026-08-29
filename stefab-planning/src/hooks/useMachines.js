import { useApi } from './useApi';
import { getMachines, getMachineDetail, getCategories } from '../api/machines';

export function useMachines(params = {}) {
  return useApi(() => getMachines(params), [JSON.stringify(params)]);
}

export function useMachine(machineId) {
  return useApi(() => getMachineDetail(machineId), [machineId]);
}

export function useCategories() {
  return useApi(getCategories, []);
}
