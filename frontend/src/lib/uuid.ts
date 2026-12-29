/** A random uuid (v4). Only for telling my own requests apart (idempotency keys), not for anything secret. */
export function nieuweUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (teken) => {
    const n = Math.floor(Math.random() * 16);
    return (teken === 'x' ? n : (n & 0x3) | 0x8).toString(16);
  });
}
