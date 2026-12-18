declare module 'web-push' {
  const webPush: {
    sendNotification(subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string, options: { TTL: number; urgency: string; timeout: number; vapidDetails: { subject: string; publicKey: string; privateKey: string } }): Promise<unknown>;
  };
  export default webPush;
}
