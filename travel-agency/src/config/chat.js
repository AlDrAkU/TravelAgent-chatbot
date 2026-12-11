const apiUrl = import.meta.env.VITE_CHAT_API_URL || '/api/chat';

export const CHAT_API_URL = apiUrl.replace(/\/+$/, '');
export const CHAT_TITLE = import.meta.env.VITE_CHAT_TITLE || 'Travel Assistant';
export const MAX_MESSAGE_LENGTH = 4000;
