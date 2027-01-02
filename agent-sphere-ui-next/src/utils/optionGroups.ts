export interface GroupedSelectOption<T> {
  label: string;
  options: T[];
}

/**
 * Group select options under their provider heading while preserving the
 * first-seen provider order. Options without a provider name use the
 * caller-provided fallback label.
 */
export function groupOptionsByProvider<
  T extends { providerName?: string | null },
>(options: T[], fallbackProviderLabel: string): GroupedSelectOption<T>[] {
  const groups = new Map<string, T[]>();
  for (const option of options) {
    const provider =
      (option.providerName || '').trim() || fallbackProviderLabel;
    const list = groups.get(provider);
    if (list) list.push(option);
    else groups.set(provider, [option]);
  }
  return Array.from(groups, ([label, items]) => ({
    label,
    options: items,
  }));
}
