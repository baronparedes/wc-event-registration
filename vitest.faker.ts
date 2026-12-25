import { faker } from '@faker-js/faker/locale/en';

const FAKER_SEED = Number(process.env.FAKER_SEED ?? 20260928);

// Seed once per isolated test file; re-seeding per test would replay values already used by module-scope fixtures.
faker.seed(FAKER_SEED);

export * from '@faker-js/faker/locale/en';
export { faker };
