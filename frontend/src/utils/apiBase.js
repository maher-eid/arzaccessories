const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api';

export const API_BASE_URL = (
  import.meta.env.PROD ? '/api' : configuredApiBaseUrl
).replace(/\/+$/, '');

export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '').replace(/\/+$/, '');
