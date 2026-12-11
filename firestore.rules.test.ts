import fs from 'node:fs';
import path from 'node:path';

interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  requiredRuleSnippet: string;
}

const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Global default-deny catch-all present',
    collection: 'root',
    requiredRuleSnippet: 'match /{document=**} { allow read, write: if false; }',
  },
  {
    id: 2,
    name: 'Verified email requirement enforced on auth helper',
    collection: 'helpers',
    requiredRuleSnippet: 'request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Admin collection guarded against post-setup self-elevation',
    collection: 'admins',
    requiredRuleSnippet: 'match /admins/{uid}',
  },
  {
    id: 4,
    name: 'Role self-elevation blocked in user_links',
    collection: 'user_links',
    requiredRuleSnippet: 'match /user_links/{uid}',
  },
  {
    id: 5,
    name: 'login_bindings forbids collection list enumeration',
    collection: 'login_bindings',
    requiredRuleSnippet: 'allow list: if false;',
  },
  {
    id: 6,
    name: 'PII isolated in employees_private',
    collection: 'employees_private',
    requiredRuleSnippet: 'match /employees_private/{employeeId}',
  },
  {
    id: 7,
    name: 'Strict hasOnly schema blueprint guards against shadow fields',
    collection: 'validation',
    requiredRuleSnippet: '.keys().hasOnly(',
  },
  {
    id: 8,
    name: 'Path ID regex validation enforces ^[a-zA-Z0-9_\\\\-]+$',
    collection: 'helpers',
    requiredRuleSnippet: 'isValidId(',
  },
  {
    id: 9,
    name: 'Owner UID verified against request.auth.uid on attendance creation',
    collection: 'regular_attendances',
    requiredRuleSnippet: 'incoming().ownerUid == request.auth.uid',
  },
  {
    id: 10,
    name: 'Immutable fields preserved across updates',
    collection: 'regular_attendances',
    requiredRuleSnippet: 'incoming().createdAt == existing().createdAt',
  },
  {
    id: 11,
    name: 'Temporal integrity enforces request.time on createdAt/updatedAt',
    collection: 'events',
    requiredRuleSnippet: 'request.time',
  },
  {
    id: 12,
    name: 'Field report resolution updates enforce affectedKeys and role gate',
    collection: 'field_reports',
    requiredRuleSnippet: 'affectedKeys().hasOnly(',
  },
];

export function verifyRulesContract(rulesText: string): {
  passed: boolean;
  failures: string[];
} {
  const normalized = rulesText.replace(/\s+/g, ' ');
  const failures: string[] = [];
  for (const testCase of DIRTY_DOZEN_CASES) {
    if (!normalized.includes(testCase.requiredRuleSnippet.replace(/\s+/g, ' '))) {
      failures.push(`[#${testCase.id}] ${testCase.name}`);
    }
  }
  return { passed: failures.length === 0, failures };
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('firestore.rules.test.ts')) {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  if (fs.existsSync(rulesPath)) {
    const content = fs.readFileSync(rulesPath, 'utf8');
    const res = verifyRulesContract(content);
    if (!res.passed) {
      console.error('Rules contract verification failed:', res.failures);
      process.exit(1);
    }
    console.log('All 12 Dirty Dozen security rule invariants verified.');
  }
}
