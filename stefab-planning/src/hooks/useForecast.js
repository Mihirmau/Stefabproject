import { useApi } from './useApi';
import { getMachineForecast, getModelBenchmarks } from '../api/forecast';

export function useForecast(machineId) {
  return useApi(
    () => (machineId ? getMachineForecast(machineId) : Promise.resolve(null)),
    [machineId]
  );
}

export function useModelBenchmarks() {
  return useApi(getModelBenchmarks, []);
}
