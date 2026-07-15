import { get, post } from './client';
import { toQueryString } from '../utils/helpers';

export const list = (params) => get(`/jobs${toQueryString(params)}`);
export const getById = (id) => get(`/jobs/${id}`);
export const flag = (id) => post(`/jobs/${id}/flag`);
export const remove = (id) => post(`/jobs/${id}/remove`);
export const checkIn = (id, body) => post(`/jobs/${id}/check-in`, body);
export const getCheckInStatus = (id, params) => get(`/jobs/${id}/check-in-status${toQueryString(params)}`);
