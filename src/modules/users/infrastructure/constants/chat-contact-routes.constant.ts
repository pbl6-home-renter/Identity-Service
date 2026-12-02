export const CHAT_CONTACT_ROUTES = {
  USER_RELATIONS: (userId: string) => `/internal/chat-contacts/users/${userId}`,
} as const;
