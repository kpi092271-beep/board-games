/**
 * Dirty Dozen Security Rule Verification Spec for /users/{userId}
 * Documents expected PERMISSION_DENIED outcomes for adversarial payloads.
 */
export const dirtyDozenPayloads = [
  { name: 'Unauthenticated get', op: 'get', auth: null, path: '/users/userA', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user get', op: 'get', auth: { uid: 'userB', email_verified: true }, path: '/users/userA', expected: 'PERMISSION_DENIED' },
  { name: 'Collection list scraping', op: 'list', auth: { uid: 'userA', email_verified: true }, path: '/users', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email create', op: 'create', auth: { uid: 'userA', email_verified: false }, path: '/users/userA', expected: 'PERMISSION_DENIED' },
  { name: 'UID spoofing on create', op: 'create', auth: { uid: 'userA', email_verified: true }, path: '/users/userA', data: { uid: 'userB' }, expected: 'PERMISSION_DENIED' },
  { name: 'Privilege escalation role=admin', op: 'create', auth: { uid: 'userA', email_verified: true }, path: '/users/userA', data: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { name: 'Shadow ghost field on create', op: 'create', auth: { uid: 'userA', email_verified: true }, path: '/users/userA', data: { extraField: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Client-spoofed timestamp', op: 'create', auth: { uid: 'userA', email_verified: true }, path: '/users/userA', data: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: 'Oversized nickname > 40 chars', op: 'update', auth: { uid: 'userA', email_verified: true }, path: '/users/userA', data: { nickname: 'x'.repeat(41) }, expected: 'PERMISSION_DENIED' },
  { name: 'Immutable createdAt tampering', op: 'update', auth: { uid: 'userA', email_verified: true }, path: '/users/userA', data: { createdAt: 'request.time' }, expected: 'PERMISSION_DENIED' },
  { name: 'Invalid theme enum', op: 'update', auth: { uid: 'userA', email_verified: true }, path: '/users/userA', data: { equipped: { chess: 'invalid', gomoku: 'tapgol_park', baduk: 'tapgol_park', bomb: 'cyber_space' } }, expected: 'PERMISSION_DENIED' },
  { name: 'Out-of-bounds bestBombStage', op: 'update', auth: { uid: 'userA', email_verified: true }, path: '/users/userA', data: { bestBombStage: 99 }, expected: 'PERMISSION_DENIED' }
];
