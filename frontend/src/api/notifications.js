import { get, post, patch } from './client';

export const list = (params = {}) => get(`/notifications?${new URLSearchParams(params)}`);
export const create = (body) => post('/notifications', body);
export const markAsRead = (id) => patch(`/notifications/${id}/read`);
export const markAllRead = () => post('/notifications/read-all');
