import { get, post } from './client';

export const list = (params) => get(`/appeals?${new URLSearchParams(params)}`);
export const getById = (id) => get(`/appeals/${id}`);
export const forward = (id, body) => post(`/appeals/${id}/forward`, body);
export const decide = (id, body) => post(`/appeals/${id}/decide`, body);
