import { get, post } from './client';

export const listConversations = (params) => get(`/messages?${new URLSearchParams(params)}`);
export const getConversation = (id) => get(`/messages/${id}`);
export const sendMessage = (body) => post('/messages/send', body);
export const createConversation = (body) => post('/messages/create', body);
