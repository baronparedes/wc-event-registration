// Block unmocked real network fetch calls in unit tests (prevents ECONNREFUSED log churn
// when unmocked code hits VITE_SUPABASE_URL). Integration tests keep native fetch.
const isIntegrationTest = process.argv.some((arg) => arg.includes('integration.test'));
if (!isIntegrationTest) {
  const blockedFetch: typeof fetch = () =>
    Promise.reject(new TypeError('Unmocked network fetch blocked in unit test'));
  globalThis.fetch = blockedFetch;
}
