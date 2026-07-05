import { get, post } from './client';

export const list = (params) => get(`/reports?${new URLSearchParams(params)}`);
export const moderate = (id, body) => post(`/reports/${id}/moderate`, body);
