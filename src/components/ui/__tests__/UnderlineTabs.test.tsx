import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { UnderlineTabs, UnderlineTabsItem } from '@/components/ui/UnderlineTabs';

describe('UnderlineTabs Component', () => {
  it('renders options correctly with declarative options prop and badges', () => {
    const onChange = vi.fn();
    const options = [
      { value: 'ALL', label: 'All Slots', badge: 12 },
      { value: '9AM', label: '9:00 AM', badge: 5 },
      { value: '12NN', label: '12:00 NN' },
    ];

    render(
      <UnderlineTabs
        value="9AM"
        onChange={onChange}
        options={options}
        ariaLabel="Service time slots"
      />,
    );

    const tablist = screen.getByRole('tablist', { name: 'Service time slots' });
    expect(tablist).toBeInTheDocument();

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);

    expect(screen.getByRole('tab', { name: /9:00 AM/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /All Slots/i })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: '12:00 NN' }));
    expect(onChange).toHaveBeenCalledWith('12NN');
  });

  it('renders correctly with compound UnderlineTabs.Item children', () => {
    const onChange = vi.fn();

    render(
      <UnderlineTabs value="first" onChange={onChange} ariaLabel="Section tabs">
        <UnderlineTabs.Item value="first" icon={<span data-testid="tab-icon">icon</span>}>
          First
        </UnderlineTabs.Item>
        <UnderlineTabs.Item value="second" badge={3}>
          Second
        </UnderlineTabs.Item>
      </UnderlineTabs>,
    );

    expect(screen.getByTestId('tab-icon')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /First/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Second/i })).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(screen.getByRole('tab', { name: /Second/i }));
    expect(onChange).toHaveBeenCalledWith('second');
  });

  it('supports keyboard navigation with ArrowRight, ArrowLeft, Home, and End', () => {
    const onChange = vi.fn();

    render(
      <UnderlineTabs
        value="a"
        onChange={onChange}
        options={[
          { value: 'a', label: 'Tab A' },
          { value: 'b', label: 'Tab B' },
          { value: 'c', label: 'Tab C' },
        ]}
      />,
    );

    const tabA = screen.getByRole('tab', { name: 'Tab A' });
    const tabB = screen.getByRole('tab', { name: 'Tab B' });
    const tabC = screen.getByRole('tab', { name: 'Tab C' });

    tabA.focus();
    fireEvent.keyDown(tabA, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('b');
    expect(document.activeElement).toBe(tabB);

    fireEvent.keyDown(tabB, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith('c');
    expect(document.activeElement).toBe(tabC);

    fireEvent.keyDown(tabC, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith('a');
    expect(document.activeElement).toBe(tabA);

    fireEvent.keyDown(tabA, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('c');
    expect(document.activeElement).toBe(tabC);
  });

  it('respects disabled prop on individual items and on the group', () => {
    const onChange = vi.fn();

    const { rerender } = render(
      <UnderlineTabs value="a" onChange={onChange}>
        <UnderlineTabs.Item value="a">A</UnderlineTabs.Item>
        <UnderlineTabs.Item value="b" disabled>
          B
        </UnderlineTabs.Item>
      </UnderlineTabs>,
    );

    const tabB = screen.getByRole('tab', { name: 'B' });
    expect(tabB).toBeDisabled();
    fireEvent.click(tabB);
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <UnderlineTabs value="a" onChange={onChange} disabled>
        <UnderlineTabs.Item value="a">A</UnderlineTabs.Item>
        <UnderlineTabs.Item value="b">B</UnderlineTabs.Item>
      </UnderlineTabs>,
    );

    const tabA = screen.getByRole('tab', { name: 'A' });
    expect(tabA).toBeDisabled();
    fireEvent.click(tabA);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('throws an error if UnderlineTabsItem is used outside UnderlineTabs', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => {
      render(<UnderlineTabsItem value="orphan">Test</UnderlineTabsItem>);
    }).toThrow('<UnderlineTabs.Item /> must be used within an <UnderlineTabs />.');

    spy.mockRestore();
  });
});
