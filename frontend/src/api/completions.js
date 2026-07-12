import { get, post } from './client';
import { toQueryString } from '../utils/helpers';

export const listDisputed = (params = {}) => get(`/completions/disputed${toQueryString(params)}`);
export const resolveDispute = (id, body) => post(`/completions/${id}/resolve`, body);
