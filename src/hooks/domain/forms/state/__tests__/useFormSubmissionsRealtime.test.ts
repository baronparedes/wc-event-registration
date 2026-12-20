import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFormSubmissionsRealtime } from '../useFormSubmissionsRealtime';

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

describe('useFormSubmissionsRealtime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockChannel.on.mockReturnValue(mockChannel);
    mockChannel.subscribe.mockReturnValue(mockChannel);
    mockSupabaseChannel.mockReturnValue(mockChannel);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('does not subscribe when formId is undefined', () => {
    const onSubmissionChange = vi.fn();
    renderHook(() => useFormSubmissionsRealtime(undefined, { onSubmissionChange }));

    expect(mockSupabaseChannel).not.toHaveBeenCalled();
  });

  it('does not subscribe when disabled', () => {
    const onSubmissionChange = vi.fn();
    renderHook(() =>
      useFormSubmissionsRealtime('form-123', { onSubmissionChange, enabled: false }),
    );

    expect(mockSupabaseChannel).not.toHaveBeenCalled();
  });

  it('subscribes with form_id filter when formId is provided', () => {
    const onSubmissionChange = vi.fn();
    renderHook(() => useFormSubmissionsRealtime('form-123', { onSubmissionChange }));

    expect(mockSupabaseChannel).toHaveBeenCalledWith('form-submissions:form-123');
    expect(mockOn).toHaveBeenCalledWith(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'form_submissions',
        filter: 'form_id=eq.form-123',
      },
      expect.any(Function),
    );
    expect(mockSubscribe).toHaveBeenCalled();
  });

  it('calls onSubmissionChange on INSERT payload', () => {
    const onSubmissionChange = vi.fn();
    renderHook(() => useFormSubmissionsRealtime('form-123', { onSubmissionChange }));

    const callback = mockOn.mock.calls[0][2] as (payload: unknown) => void;

    callback({
      eventType: 'INSERT',
      new: {
        id: 'sub-1',
        form_id: 'form-123',
        user_id: 'usr-1',
        status: 'submitted',
        updated_at: '2026-12-20T04:00:00Z',
      },
    });

    expect(onSubmissionChange).toHaveBeenCalledWith({
      eventType: 'INSERT',
      id: 'sub-1',
      form_id: 'form-123',
      user_id: 'usr-1',
      status: 'submitted',
      updated_at: '2026-12-20T04:00:00Z',
    });
  });

  it('calls onSubmissionChange on UPDATE payload', () => {
    const onSubmissionChange = vi.fn();
    renderHook(() => useFormSubmissionsRealtime('form-123', { onSubmissionChange }));

    const callback = mockOn.mock.calls[0][2] as (payload: unknown) => void;

    callback({
      eventType: 'UPDATE',
      new: {
        id: 'sub-2',
        form_id: 'form-123',
        user_id: null,
        status: 'approved',
        updated_at: '2026-12-20T04:05:00Z',
      },
    });

    expect(onSubmissionChange).toHaveBeenCalledWith({
      eventType: 'UPDATE',
      id: 'sub-2',
      form_id: 'form-123',
      user_id: null,
      status: 'approved',
      updated_at: '2026-12-20T04:05:00Z',
    });
  });

  it('calls onSubmissionChange on DELETE payload with old row', () => {
    const onSubmissionChange = vi.fn();
    renderHook(() => useFormSubmissionsRealtime('form-123', { onSubmissionChange }));

    const callback = mockOn.mock.calls[0][2] as (payload: unknown) => void;

    callback({
      eventType: 'DELETE',
      old: {
        id: 'sub-3',
        form_id: 'form-123',
        user_id: 'usr-3',
        status: 'submitted',
        updated_at: '2026-12-20T04:10:00Z',
      },
    });

    expect(onSubmissionChange).toHaveBeenCalledWith({
      eventType: 'DELETE',
      id: 'sub-3',
      form_id: 'form-123',
      user_id: 'usr-3',
      status: 'submitted',
      updated_at: '2026-12-20T04:10:00Z',
    });
  });

  it('ignores malformed or unexpected payloads', () => {
    const onSubmissionChange = vi.fn();
    renderHook(() => useFormSubmissionsRealtime('form-123', { onSubmissionChange }));

    const callback = mockOn.mock.calls[0][2] as (payload: unknown) => void;

    callback({ eventType: 'UNKNOWN', new: {} });
    callback({ eventType: 'INSERT', new: null });
    callback({ eventType: 'DELETE', old: null });

    expect(onSubmissionChange).not.toHaveBeenCalled();
  });

  it('removes channel on unmount', () => {
    const onSubmissionChange = vi.fn();
    const { unmount } = renderHook(() =>
      useFormSubmissionsRealtime('form-123', { onSubmissionChange }),
    );

    unmount();

    expect(mockRemoveChannel).toHaveBeenCalledWith(mockChannel);
  });

  it('resubscribes when formId changes', () => {
    const onSubmissionChange = vi.fn();
    let formId = 'form-1';
    const { rerender } = renderHook(() =>
      useFormSubmissionsRealtime(formId, { onSubmissionChange }),
    );

    expect(mockSupabaseChannel).toHaveBeenCalledWith('form-submissions:form-1');

    formId = 'form-2';
    rerender();

    expect(mockRemoveChannel).toHaveBeenCalledWith(mockChannel);
    expect(mockSupabaseChannel).toHaveBeenCalledWith('form-submissions:form-2');
  });

  it('logs errors when channel status is CHANNEL_ERROR or TIMED_OUT', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onSubmissionChange = vi.fn();

    mockSubscribe.mockImplementation((callback?: (status: string, err?: unknown) => void) => {
      callback?.('CHANNEL_ERROR', new Error('Connection refused'));
      return mockChannel;
    });

    renderHook(() => useFormSubmissionsRealtime('form-123', { onSubmissionChange }));

    expect(errorSpy).toHaveBeenCalledWith(
      '[form-submissions] realtime subscription issue',
      expect.objectContaining({
        formId: 'form-123',
        status: 'CHANNEL_ERROR',
      }),
    );

    errorSpy.mockRestore();
  });
});
