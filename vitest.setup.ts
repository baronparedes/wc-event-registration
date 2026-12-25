import '@testing-library/jest-dom/vitest';

// Block unmocked real network fetch calls in unit tests (prevents happy-dom ECONNREFUSED log churn
// when unmocked hooks/components hit VITE_SUPABASE_URL). Integration tests keep native fetch.
const isIntegrationTest = process.argv.some((arg) => arg.includes('integration.test'));
if (!isIntegrationTest) {
  const blockedFetch: typeof fetch = () =>
    Promise.reject(new TypeError('Unmocked network fetch blocked in unit test'));
  globalThis.fetch = blockedFetch;
  if (typeof window !== 'undefined') {
    window.fetch = blockedFetch;
  }
}

const createStorageMock = () => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string): string | null => store[key] || null,
    setItem: (key: string, value: string): void => {
      store[key] = String(value);
    },
    removeItem: (key: string): void => {
      delete store[key];
    },
    clear: (): void => {
      store = {};
    },
    length: 0,
    key: (index: number): string | null => Object.keys(store)[index] || null,
  };
};

// Define them globally before tests run with independent storage stores
Object.defineProperty(global, 'localStorage', { value: createStorageMock() });
Object.defineProperty(global, 'sessionStorage', { value: createStorageMock() });
