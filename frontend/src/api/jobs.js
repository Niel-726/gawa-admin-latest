import { get, post } from './client';

export const list = (params) => get(`/jobs?${new URLSearchParams(params)}`);
export const getById = (id) => get(`/jobs/${id}`);
export const flag = (id) => post(`/jobs/${id}/flag`);
export const remove = (id) => post(`/jobs/${id}/remove`);
