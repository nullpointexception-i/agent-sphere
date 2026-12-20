export function formatDateTime(value?: string | null): string {
  if (!value) return '-';
  return value.replace('T', ' ').slice(0, 19);
}

export function formatText(value?: string | number | null): string {
  if (value === null || value === undefined || value === '') return '-';
  return String(value);
}

export function roleDisplayName(role: {
  name?: string | null;
  code?: string | null;
}): string {
  return role.name || role.code || '-';
}
