export const dayKeyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

const noon = (d: Date) => {
  const x = new Date(d);
  x.setHours(12, 0, 0, 0);
  return x;
};

// Consecutive days with a cooked recipe. The streak stays alive until the end of today.
export function computeStreak(dates: string[], now: Date = new Date()) {
  const set = new Set(dates);
  const cookedToday = set.has(dayKeyOf(now));
  const cursor = noon(now);
  if (!cookedToday) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (set.has(dayKeyOf(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { streak, cookedToday };
}

// Monday..Sunday of the current week: true when something was cooked that day
export function weekFlags(dates: string[], now: Date = new Date()): boolean[] {
  const set = new Set(dates);
  const monday = noon(now);
  monday.setDate(monday.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return set.has(dayKeyOf(d));
  });
}