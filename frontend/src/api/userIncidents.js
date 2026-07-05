import { get, post } from './client';

export const list = (params) => get(`/user-incidents?${new URLSearchParams(params || {})}`);
export const updateStatus = (id, body) => post(`/user-incidents/${id}/status`, body);
