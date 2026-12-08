export function resolveTaskOrganizations(
  selected: string[] | undefined,
  activeOrgId: string | null,
): string[] | undefined {
  if (selected && selected.length > 0) {
    return selected;
  }

  return activeOrgId ? [activeOrgId] : undefined;
}
