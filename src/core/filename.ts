export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
}

export function exportFilename(
  title: string,
  extension: 'jpg' | 'pdf' | 'zine',
  date: Date = new Date(),
): string {
  const base = slugify(title) || 'local-zine';
  const stamp = date.toISOString().slice(0, 10);
  return `${base}-${stamp}.${extension}`;
}
