/** Greeting for the time of day in eastern Australia. The server runs on UTC, so its own hour is wrong. */
export function australianGreeting(now: Date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-AU', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'Australia/Sydney',
    }).format(now)
  );
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
