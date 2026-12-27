import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Dialog } from '@/components/ui/Dialog';

describe('Dialog', () => {
  it('renders nothing when closed', () => {
    render(
      <Dialog isOpen={false} onClose={vi.fn()}>
        <Dialog.Header>
          <Dialog.Title>Test Title</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>Test Body</Dialog.Body>
      </Dialog>,
    );

    expect(screen.queryByText('Test Title')).not.toBeInTheDocument();
  });

  it('renders title, description, body, and footer when open', () => {
    render(
      <Dialog isOpen onClose={vi.fn()}>
        <Dialog.Header showCloseButton>
          <Dialog.Title>Test Title</Dialog.Title>
          <Dialog.Description>Test Description</Dialog.Description>
        </Dialog.Header>
        <Dialog.Body>Test Content</Dialog.Body>
        <Dialog.Footer>
          <button type="button">Action</button>
        </Dialog.Footer>
      </Dialog>,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Test Title')).toBeInTheDocument();
    expect(screen.getByText('Test Description')).toBeInTheDocument();
    expect(screen.getByText('Test Content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Action' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close dialog' })).toBeInTheDocument();
  });

  it('calls onClose when clicking the close button in header', () => {
    const onClose = vi.fn();
    render(
      <Dialog isOpen onClose={onClose}>
        <Dialog.Header showCloseButton>
          <Dialog.Title>Test Title</Dialog.Title>
        </Dialog.Header>
      </Dialog>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when pressing Escape key by default', () => {
    const onClose = vi.fn();
    render(
      <Dialog isOpen onClose={onClose}>
        <Dialog.Title>Test Title</Dialog.Title>
      </Dialog>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not call onClose on Escape when closeOnEscape is false', () => {
    const onClose = vi.fn();
    render(
      <Dialog isOpen onClose={onClose} closeOnEscape={false}>
        <Dialog.Title>Test Title</Dialog.Title>
      </Dialog>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('calls onClose when clicking the backdrop', () => {
    const onClose = vi.fn();
    render(
      <Dialog isOpen onClose={onClose}>
        <Dialog.Title>Test Title</Dialog.Title>
      </Dialog>,
    );

    const backdrop = screen.getByLabelText('Close dialog overlay') as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not call onClose when clicking inside the dialog card', () => {
    const onClose = vi.fn();
    render(
      <Dialog isOpen onClose={onClose}>
        <Dialog.Title>Test Title</Dialog.Title>
      </Dialog>,
    );

    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('locks body scroll when opened and restores on unmount', () => {
    const { unmount } = render(
      <Dialog isOpen onClose={vi.fn()}>
        <Dialog.Title>Test Title</Dialog.Title>
      </Dialog>,
    );

    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.style.touchAction).toBe('none');
    unmount();
    expect(document.body.style.overflow).toBe('');
    expect(document.body.style.touchAction).toBe('');
  });

  it('keeps body scroll locked while nested dialog is open and restores scroll when both close in any order', () => {
    const parent = render(
      <Dialog isOpen onClose={vi.fn()}>
        <Dialog.Title>Parent Dialog</Dialog.Title>
      </Dialog>,
    );
    const child = render(
      <Dialog isOpen onClose={vi.fn()}>
        <Dialog.Title>Child Dialog</Dialog.Title>
      </Dialog>,
    );

    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.style.touchAction).toBe('none');

    // Unmount parent first (simulating nested parent+child unmount order)
    parent.unmount();
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.style.touchAction).toBe('none');

    // Unmount child second -> body scroll must be cleanly restored
    child.unmount();
    expect(document.body.style.overflow).toBe('');
    expect(document.body.style.touchAction).toBe('');
  });

  it('closes only the topmost dialog when pressing Escape with stacked dialogs', () => {
    const onCloseParent = vi.fn();
    const onCloseChild = vi.fn();

    render(
      <>
        <Dialog isOpen onClose={onCloseParent}>
          <Dialog.Title>Parent Dialog</Dialog.Title>
        </Dialog>
        <Dialog isOpen onClose={onCloseChild}>
          <Dialog.Title>Child Dialog</Dialog.Title>
        </Dialog>
      </>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCloseChild).toHaveBeenCalledTimes(1);
    expect(onCloseParent).not.toHaveBeenCalled();
  });

  it('applies custom size and maxWidthClass', () => {
    const { rerender } = render(
      <Dialog isOpen onClose={vi.fn()} size="3xl">
        <Dialog.Title>Test Title</Dialog.Title>
      </Dialog>,
    );

    expect(screen.getByRole('dialog')).toHaveClass('max-w-3xl');

    rerender(
      <Dialog isOpen onClose={vi.fn()} maxWidthClass="max-w-7xl">
        <Dialog.Title>Test Title</Dialog.Title>
      </Dialog>,
    );

    expect(screen.getByRole('dialog')).toHaveClass('max-w-7xl');
  });

  it('renders Dialog.Footer with responsive mobile stacking and full-width child button classes', () => {
    render(
      <Dialog isOpen onClose={vi.fn()}>
        <Dialog.Title>Test Title</Dialog.Title>
        <Dialog.Footer data-testid="dialog-footer">
          <button type="button">Cancel</button>
          <button type="button">Confirm</button>
        </Dialog.Footer>
      </Dialog>,
    );

    const footer = screen.getByTestId('dialog-footer');
    expect(footer).toHaveClass('flex-col-reverse');
    expect(footer).toHaveClass('sm:flex-row');
    expect(footer).toHaveClass('sm:justify-end');
    expect(footer).toHaveClass('[&>button]:w-full');
    expect(footer).toHaveClass('sm:[&>button]:w-auto');
    expect(footer).toHaveClass('border-t');
  });

  it('renders Dialog.Footer without border when bordered is false and merges custom className', () => {
    render(
      <Dialog isOpen onClose={vi.fn()}>
        <Dialog.Title>Test Title</Dialog.Title>
        <Dialog.Footer bordered={false} className="custom-footer" data-testid="dialog-footer">
          <button type="button">Close</button>
        </Dialog.Footer>
      </Dialog>,
    );

    const footer = screen.getByTestId('dialog-footer');
    expect(footer).not.toHaveClass('border-t');
    expect(footer).toHaveClass('custom-footer');
  });
});
