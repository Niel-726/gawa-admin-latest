import { get, post } from './client';

export const list = (params) => get(`/rentals?${new URLSearchParams(params)}`);
export const getById = (id) => get(`/rentals/${id}`);
export const releaseDeposit = (id) => post(`/rentals/${id}/release-deposit`);
export const deductDeposit = (id, body) => post(`/rentals/${id}/deduct-deposit`, body);
