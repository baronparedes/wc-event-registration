import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePublicRegistrationsRealtime } from '../usePublicRegistrationsRealtime';

const { mockChannel, mockOn, mockSubscribe, mockRemoveChannel, mockSupabaseChannel } = vi.hoisted(
  () => {
    const channel: Record<string, ReturnType<typeof vi.fn>> = {
      on: vi.fn(),
      subscribe: vi.fn(),
    };

    channel.on.mockReturnValue(channel);
    channel.subscribe.mockReturnValue(channel);

    return {
      mockChannel: channel,
      mockOn: channel.on,
      mockSubscribe: channel.subscribe,
      mockRemoveChannel: vi.fn(),
      mockSupabaseChannel: vi.fn(() => channel),
    };
  },
);

vi.mock('@/lib/infrastructure', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/infrastructure')>('@/lib/infrastructure');

  return {
    ...actual,
    supabase: {
      channel: mockSupabaseChannel,
      removeChannel: mockRemoveChannel,
    },
  };
});

describe('usePublicRegistrationsRealtime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockChannel.on.mockReturnValue(mockChannel);
    mockChannel.subscribe.mockReturnValue(mockChannel);
    mockSupabaseChannel.mockReturnValue(mockChannel);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('does not subscribe when eventId is undefined', () => {
    const onRegistrationChange = vi.fn();
    renderHook(() => usePublicRegistrationsRealtime(undefined, { onRegistrationChange }));

    expect(mockSupabaseChannel).not.toHaveBeenCalled();
  });

  it('does not subscribe when disabled', () => {
    const onRegistrationChange = vi.fn();
    renderHook(() =>
      usePublicRegistrationsRealtime('event-123', { onRegistrationChange, enabled: false }),
    );

    expect(mockSupabaseChannel).not.toHaveBeenCalled();
  });

  it('subscribes with event_id filter when eventId is provided', () => {
    const onRegistrationChange = vi.fn();
    renderHook(() => usePublicRegistrationsRealtime('event-123', { onRegistrationChange }));

    expect(mockSupabaseChannel).toHaveBeenCalledWith('event-public-registrations:event-123');
    expect(mockOn).toHaveBeenCalledWith(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'public_registrations',
        filter: 'event_id=eq.event-123',
      },
      expect.any(Function),
    );
    expect(mockSubscribe).toHaveBeenCalled();
  });

  it('calls onRegistrationChange on INSERT payload', () => {
    const onRegistrationChange = vi.fn();
    renderHook(() => usePublicRegistrationsRealtime('event-123', { onRegistrationChange }));

    const callback = mockOn.mock.calls[0][2] as (payload: unknown) => void;

    callback({
      eventType: 'INSERT',
      new: {
        id: 'pub-1',
        event_id: 'event-123',
        email: 'guest@example.com',
        status: 'submitted',
        updated_at: '2026-12-20T04:00:00Z',
      },
    });

    expect(onRegistrationChange).toHaveBeenCalledWith({
      eventType: 'INSERT',
      id: 'pub-1',
      event_id: 'event-123',
      email: 'guest@example.com',
      status: 'submitted',
      updated_at: '2026-12-20T04:00:00Z',
    });
  });

  it('calls onRegistrationChange on UPDATE payload', () => {
    const onRegistrationChange = vi.fn();
    renderHook(() => usePublicRegistrationsRealtime('event-123', { onRegistrationChange }));

    const callback = mockOn.mock.calls[0][2] as (payload: unknown) => void;

    callback({
      eventType: 'UPDATE',
      new: {
        id: 'pub-2',
        event_id: 'event-123',
        email: 'guest2@example.com',
        status: 'cancelled',
        updated_at: '2026-12-20T04:05:00Z',
      },
    });

    expect(onRegistrationChange).toHaveBeenCalledWith({
      eventType: 'UPDATE',
      id: 'pub-2',
      event_id: 'event-123',
      email: 'guest2@example.com',
      status: 'cancelled',
      updated_at: '2026-12-20T04:05:00Z',
    });
  });

  it('calls onRegistrationChange on DELETE payload with old row', () => {
    const onRegistrationChange = vi.fn();
    renderHook(() => usePublicRegistrationsRealtime('event-123', { onRegistrationChange }));

    const callback = mockOn.mock.calls[0][2] as (payload: unknown) => void;

    callback({
      eventType: 'DELETE',
      old: {
        id: 'pub-3',
        event_id: 'event-123',
        email: 'guest3@example.com',
        status: 'submitted',
        updated_at: '2026-12-20T04:10:00Z',
      },
    });

    expect(onRegistrationChange).toHaveBeenCalledWith({
      eventType: 'DELETE',
      id: 'pub-3',
      event_id: 'event-123',
      email: 'guest3@example.com',
      status: 'submitted',
      updated_at: '2026-12-20T04:10:00Z',
    });
  });

  it('ignores malformed or unexpected payloads', () => {
    const onRegistrationChange = vi.fn();
    renderHook(() => usePublicRegistrationsRealtime('event-123', { onRegistrationChange }));

    const callback = mockOn.mock.calls[0][2] as (payload: unknown) => void;

    callback({ eventType: 'UNKNOWN', new: {} });
    callback({ eventType: 'INSERT', new: null });
    callback({ eventType: 'DELETE', old: null });

    expect(onRegistrationChange).not.toHaveBeenCalled();
  });

  it('removes channel on unmount', () => {
    const onRegistrationChange = vi.fn();
    const { unmount } = renderHook(() =>
      usePublicRegistrationsRealtime('event-123', { onRegistrationChange }),
    );

    unmount();

    expect(mockRemoveChannel).toHaveBeenCalledWith(mockChannel);
  });

  it('resubscribes when eventId changes', () => {
    const onRegistrationChange = vi.fn();
    let eventId = 'event-1';
    const { rerender } = renderHook(() =>
      usePublicRegistrationsRealtime(eventId, { onRegistrationChange }),
    );

    expect(mockSupabaseChannel).toHaveBeenCalledWith('event-public-registrations:event-1');

    eventId = 'event-2';
    rerender();

    expect(mockRemoveChannel).toHaveBeenCalledWith(mockChannel);
    expect(mockSupabaseChannel).toHaveBeenCalledWith('event-public-registrations:event-2');
  });

  it('logs errors when channel status is CHANNEL_ERROR or TIMED_OUT', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onRegistrationChange = vi.fn();

    mockSubscribe.mockImplementation((callback?: (status: string, err?: unknown) => void) => {
      callback?.('CHANNEL_ERROR', new Error('Connection refused'));
      return mockChannel;
    });

    renderHook(() => usePublicRegistrationsRealtime('event-123', { onRegistrationChange }));

    expect(errorSpy).toHaveBeenCalledWith(
      '[event-public-registrations] realtime subscription issue',
      expect.objectContaining({
        eventId: 'event-123',
        status: 'CHANNEL_ERROR',
      }),
    );

    errorSpy.mockRestore();
  });
});
