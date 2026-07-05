import { get, post } from './client';

export const list = (params) => get(`/disputes?${new URLSearchParams(params)}`);
export const getById = (id) => get(`/disputes/${id}`);
export const updateStatus = (id, body) => post(`/disputes/${id}/status`, body);
