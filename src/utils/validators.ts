export function validateRepoFormat(repo: string): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(repo);
}

export function validateSessionIDs(ids: string | string[]): boolean {
  const idArray = Array.isArray(ids) ? ids : [ids];
  return idArray.every((id) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    )
  );
}

export function validateMessageCounts(count: number): boolean {
  return Number.isInteger(count) && count >= 0;
}
