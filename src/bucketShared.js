export const statuses = [
  'Done',
  'Want to continue',
  'In Progress',
  'Not Started',
];

export function orderGoals(goals) {
  return [...goals].sort(
    (a, b) =>
      statuses.indexOf(a.status) - statuses.indexOf(b.status) ||
      a.order - b.order ||
      a.id.localeCompare(b.id),
  );
}

export function safeLink(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : '';
  } catch {
    return '';
  }
}
