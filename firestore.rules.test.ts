// Security Rules Test Specification (Dirty Dozen Verification Matrix)
export const dirtyDozenCases = [
  { id: 1, name: 'Unauthenticated product list', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email product write', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Self-assigned admin role on /users', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Staff reading another user PII', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Shadow field injection on /products', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'ID poisoning > 128 chars on /products', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Staff deleting product record', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Negative stockQty on /stock_out', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Orphaned stock_in with invalid productId', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Spoofed performedByUid on /stock_history', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Client-forged createdAt timestamp', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Mutation of immutable createdBy/createdAt', expected: 'PERMISSION_DENIED' }
];
