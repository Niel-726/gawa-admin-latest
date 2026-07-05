import { get, post } from './client';

export const listFlagged = (params) => get(`/moderation?${new URLSearchParams(params)}`);
export const moderate = (id, body) => post(`/moderation/${id}/moderate`, body);
