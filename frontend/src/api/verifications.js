import { get, post } from './client';

export const list = (params) => get(`/verifications?${new URLSearchParams(params)}`);
export const getById = (id) => get(`/verifications/${id}`);
export const approve = (id, body) => post(`/verifications/${id}/approve`, body);
export const reject = (id, body) => post(`/verifications/${id}/reject`, body);
