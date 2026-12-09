import apiClient from './apiClient';

export const afterSalesService = {
  getMyCases: async () => {
    const response = await apiClient.get('/after-sales/cases/my');
    return response.data || [];
  },

  requestCase: async (request) => {
    const response = await apiClient.post('/after-sales/cases', request);
    return response.data || [];
  },

  acknowledgeRefund: async (caseId) => {
    const response = await apiClient.post(`/after-sales/cases/${caseId}/acknowledge-refund`);
    return response.data;
  },
};
