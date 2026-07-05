import { get, post } from './client';

export const list = (params) => get(`/reviews?${new URLSearchParams(params || {})}`);
export const getById = (id) => get(`/reviews/${id}`);
export const moderate = (id, body) => post(`/reviews/${id}/moderate`, body);
