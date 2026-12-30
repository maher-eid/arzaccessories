import { apiClient } from './apiClient';

function buildQuery(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  return params.toString();
}

export async function fetchProducts(filters = {}, signal) {
  const query = buildQuery(filters);
  const response = await apiClient.get(`/products${query ? `?${query}` : ''}`, { signal });
  if (!Array.isArray(response?.data)) {
    throw new Error('The products API returned an invalid response.');
  }
  return {
    products: response.data,
    pagination: response.meta?.pagination || null,
  };
}

export async function fetchProductCollection(collection, filters = {}, signal) {
  const endpoints = {
    featured: '/products/featured',
    newArrivals: '/products/new-arrivals',
    bestSellers: '/products/best-sellers',
  };
  const endpoint = endpoints[collection];
  if (!endpoint) throw new Error(`Unknown product collection: ${collection}`);

  const query = buildQuery(filters);
  const response = await apiClient.get(`${endpoint}${query ? `?${query}` : ''}`, { signal });
  if (!Array.isArray(response?.data)) {
    throw new Error('The product collection API returned an invalid response.');
  }
  return {
    products: response.data,
    pagination: response.meta?.pagination || null,
  };
}

export async function fetchCategories(signal) {
  const response = await apiClient.get('/categories', { signal });
  const categories = response?.data?.categories;
  if (!Array.isArray(categories)) {
    throw new Error('The categories API returned an invalid response.');
  }
  return categories;
}

export async function fetchIphoneModels(signal) {
  const response = await apiClient.get('/iphone-models', { signal });
  const models = response?.data?.models;
  if (!Array.isArray(models)) {
    throw new Error('The iPhone models API returned an invalid response.');
  }
  return models;
}

export async function fetchBanners(signal) {
  const response = await apiClient.get('/banners', { signal });
  const banners = response?.data?.banners;
  if (!Array.isArray(banners)) {
    throw new Error('The banners API returned an invalid response.');
  }
  return banners;
}

export async function fetchProductBySlug(slug, { signal, lang } = {}) {
  const query = buildQuery({ lang });
  const response = await apiClient.get(
    `/products/${encodeURIComponent(slug)}${query ? `?${query}` : ''}`,
    { signal }
  );
  if (!response?.data?.product) {
    throw new Error('The product API returned an invalid response.');
  }
  return response.data.product;
}
