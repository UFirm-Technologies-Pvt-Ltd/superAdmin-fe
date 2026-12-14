// Pure helpers for the Properties & Licence tab (unit-checked with `node --test src/components/licensing.test.js`).
// The API answers PascalCase (records) — read both casings.
export const pick = (o, ...keys) => {
  for (const k of keys) if (o && o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
};

export function normalizeLicensing(raw) {
  const props = pick(raw, 'Properties', 'properties') || [];
  return {
    clientId: Number(pick(raw, 'ClientId', 'clientId')) || 0,
    databaseName: pick(raw, 'DatabaseName', 'databaseName') || '',
    ready: pick(raw, 'Ready', 'ready') !== false,
    enforce: Boolean(pick(raw, 'Enforce', 'enforce')),
    allRemaining: pick(raw, 'AllRemaining', 'allRemaining') !== false,
    message: pick(raw, 'Message', 'message') || null,
    properties: props.map((p) => ({
      propertyId: Number(pick(p, 'PropertyId', 'propertyId')) || 0,
      name: pick(p, 'Name', 'name') || '',
      assigned: Boolean(pick(p, 'Assigned', 'assigned')),
      ownerClientId: pick(p, 'OwnerClientId', 'ownerClientId') ?? null,
      ownerClientName: pick(p, 'OwnerClientName', 'ownerClientName') ?? null,
    })).filter((p) => p.propertyId > 0),
  };
}

/** A property another client owns cannot be picked here. */
export const ownedByOther = (p, clientId) => p.ownerClientId != null && Number(p.ownerClientId) !== Number(clientId);

/** Validation before save; null = ok. */
export function licensingError({ allRemaining, chosen }) {
  if (!allRemaining && (!Array.isArray(chosen) || chosen.length === 0)) {
    return 'Pick at least one property, or choose "All properties no other client has".';
  }
  return null;
}
