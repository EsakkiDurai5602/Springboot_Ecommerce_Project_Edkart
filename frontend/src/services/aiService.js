import apiClient from './apiClient';

export const aiService = {
  chat: async (message, conversationId = null) => {
    const payload = { message };
    if (conversationId) {
      payload.conversation_id = conversationId;
    }
    const res = await apiClient.post('/ai/chat', payload, { timeout: 45000 });
    return res.data;
  },

  getConversations: async () => {
    const res = await apiClient.get('/ai/conversations');
    return res.data || [];
  },

  getConversation: async (conversationId) => {
    const res = await apiClient.get(`/ai/conversations/${conversationId}`);
    return res.data;
  },

  deleteConversation: async (conversationId) => {
    const res = await apiClient.delete(`/ai/conversations/${conversationId}`);
    return res.data;
  },
};
