// Web build: there is no push in the browser. This file replaces push.ts on web
// (Metro picks *.web.ts), so expo-notifications is never loaded and can't log warnings.
export function usePushNotifications() {}
