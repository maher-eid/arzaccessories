import { apiClient } from './apiClient';

export async function fetchApiHealth(signal) {
  const response = await apiClient.get('/health', { signal });
  return response?.data || null;
}
