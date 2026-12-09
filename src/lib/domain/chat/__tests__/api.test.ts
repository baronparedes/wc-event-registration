import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveUserTokens } from '../api';

const { mockCaller, mockCreateEdgeFunctionCaller } = vi.hoisted(() => {
  const caller = vi.fn();
  return {
    mockCaller: caller,
    mockCreateEdgeFunctionCaller: vi.fn(() => caller),
  };
});

vi.mock('@/lib/infrastructure', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/infrastructure')>('@/lib/infrastructure');
  return {
    ...actual,
    createEdgeFunctionCaller: mockCreateEdgeFunctionCaller,
  };
});

describe('chat domain API functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls resolve-user-tokens with default empty payload and returns map', async () => {
    mockCaller.mockResolvedValueOnce({
      success: true,
      data: {
        'tok-1': { id: 'user-1', name: 'Test Member' },
      },
    });

    const result = await resolveUserTokens();

    expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('resolve-user-tokens');
    expect(mockCaller).toHaveBeenCalledWith({});
    expect(result).toEqual({
      'tok-1': { id: 'user-1', name: 'Test Member' },
    });
  });

  it('passes explicit tokens payload and falls back to empty map when data is missing', async () => {
    mockCaller.mockResolvedValueOnce({
      success: true,
      data: undefined,
    });

    const result = await resolveUserTokens({ tokens: ['tok-2'] });

    expect(mockCaller).toHaveBeenCalledWith({ tokens: ['tok-2'] });
    expect(result).toEqual({});
  });
});
