import { get, post } from './client';

export const login = (email, password) => post('/auth/login', { email, password });
export const requestReset = (email) => post('/auth/request-reset', { email });
export const resetPassword = (email, token, newPassword) => post('/auth/reset-password', { email, token, newPassword });
export const me = () => get('/auth/me');
