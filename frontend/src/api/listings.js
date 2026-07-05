import { get, post } from './client';

export const list = (params) => get(`/listings?${new URLSearchParams(params)}`);
export const getById = (id) => get(`/listings/${id}`);
export const flag = (id) => post(`/listings/${id}/flag`);
export const remove = (id) => post(`/listings/${id}/remove`);
