import { get, post } from './client';

export const list = (params) => get(`/transactions?${new URLSearchParams(params)}`);
export const getById = (id) => get(`/transactions/${id}`);
export const releaseEscrow = (id) => post(`/transactions/${id}/release-escrow`);
export const processRefund = (id, body) => post(`/transactions/${id}/refund`, body);
export const approvePayout = (id) => post(`/transactions/${id}/approve-payout`);
