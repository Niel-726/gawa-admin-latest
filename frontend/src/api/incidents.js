import { get } from './client';

export const list = (params) => get(`/incidents?${new URLSearchParams(params)}`);
export const exportCsv = (params) => {
  const qs = new URLSearchParams(params).toString();
  window.open(`/api/incidents/export${qs ? '?' + qs : ''}`, '_blank');
};
