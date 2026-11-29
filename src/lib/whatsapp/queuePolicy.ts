export const botConcurrency = () =>
  Math.max(
    1,
    Math.min(4, Math.floor(Number(process.env.BOT_CONCURRENCY) || 2)),
  );
export const retryDelay = (attempt: number) =>
  [1000, 5000, 15000, 60000][Math.min(3, Math.max(0, attempt - 1))];
export function groupDeadline(first: number, last: number) {
  return Math.min(first + 5000, last + 2000);
}
export function canGroup(text: string, admin: boolean, audio: unknown) {
  return (
    process.env.BOT_GROUP_MESSAGES !== "false" &&
    !admin &&
    !audio &&
    text.length <= 300 &&
    !/^(?:CONFIRMAR|CANCELAR|HUMANO|PERSONA|ASESOR)\b/i.test(text)
  );
}
