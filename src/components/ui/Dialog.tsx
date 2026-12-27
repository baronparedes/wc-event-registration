import {
  type HTMLAttributes,
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useId,
} from 'react';

import { createPortal } from 'react-dom';

import { X } from 'lucide-react';
import { twMerge } from 'tailwind-merge';

export type DialogSize =
  | 'sm'
  | 'md'
  | 'lg'
  | 'xl'
  | '2xl'
  | '3xl'
  | '4xl'
  | '5xl'
  | '6xl'
  | '7xl'
  | 'full';

const DIALOG_SIZE_CLASSES: Record<DialogSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl',
  '7xl': 'max-w-7xl',
  full: 'max-w-[calc(100vw-2rem)]',
};

type DialogContextValue = {
  onClose: () => void;
  titleId: string;
  descriptionId: string;
};

let activeScrollLocks = 0;
let savedBodyOverflow: string | null = null;
let savedBodyTouchAction: string | null = null;

function acquireBodyScrollLock() {
  if (activeScrollLocks === 0) {
    savedBodyOverflow = document.body.style.overflow;
    savedBodyTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
  }
  activeScrollLocks += 1;
}

function releaseBodyScrollLock() {
  if (activeScrollLocks === 0) return;
  activeScrollLocks -= 1;
  if (activeScrollLocks === 0) {
    document.body.style.overflow = savedBodyOverflow ?? '';
    document.body.style.touchAction = savedBodyTouchAction ?? '';
    savedBodyOverflow = null;
    savedBodyTouchAction = null;
  }
}

const openEscapeDialogStack: string[] = [];

const DialogContext = createContext<DialogContextValue | null>(null);

function useDialogContext() {
  return useContext(DialogContext);
}

export type DialogProps = {
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  size?: DialogSize;
  maxWidthClass?: string;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  lockScroll?: boolean;
  role?: 'dialog' | 'alertdialog';
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  className?: string;
  containerClassName?: string;
};

export function Dialog({
  isOpen,
  onClose,
  children,
  size = 'lg',
  maxWidthClass,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  lockScroll = true,
  role = 'dialog',
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  className = '',
  containerClassName = '',
}: DialogProps) {
  const generatedId = useId();
  const titleId = ariaLabelledBy || `dialog-title-${generatedId}`;
  const descriptionId = ariaDescribedBy || `dialog-description-${generatedId}`;

  // Escape key handler (only closes the topmost open dialog)
  useEffect(() => {
    if (!isOpen || !closeOnEscape) return;

    openEscapeDialogStack.push(generatedId);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        openEscapeDialogStack[openEscapeDialogStack.length - 1] === generatedId
      ) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const index = openEscapeDialogStack.lastIndexOf(generatedId);
      if (index !== -1) {
        openEscapeDialogStack.splice(index, 1);
      }
    };
  }, [isOpen, closeOnEscape, onClose, generatedId]);

  // Reference-counted body scroll lock (safe for nested/stacked dialogs)
  useEffect(() => {
    if (!isOpen || !lockScroll) return;

    acquireBodyScrollLock();
    return () => {
      releaseBodyScrollLock();
    };
  }, [isOpen, lockScroll]);

  if (!isOpen) return null;

  const resolvedMaxWidth = maxWidthClass || DIALOG_SIZE_CLASSES[size] || DIALOG_SIZE_CLASSES.lg;

  return createPortal(
    <DialogContext.Provider value={{ onClose, titleId, descriptionId }}>
      <div
        className={twMerge(
          'fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:py-8 sm:px-6',
          containerClassName,
        )}
        style={{ touchAction: 'pan-y' }}
      >
        {closeOnBackdropClick ? (
          <button
            type="button"
            aria-label="Close dialog overlay"
            className="fixed inset-0 bg-black/40 outline-none cursor-default"
            onClick={onClose}
            tabIndex={-1}
          />
        ) : (
          <div className="fixed inset-0 bg-black/40 pointer-events-none" aria-hidden="true" />
        )}
        <div
          role={role}
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabel ? undefined : titleId}
          aria-describedby={descriptionId}
          className={twMerge(
            'relative z-10 w-full rounded-2xl border border-border bg-surface p-4 sm:p-6 shadow-xl transition-all',
            resolvedMaxWidth,
            className,
          )}
          style={{ touchAction: 'pan-y' }}
        >
          {children}
        </div>
      </div>
    </DialogContext.Provider>,
    document.body,
  );
}

export type DialogHeaderProps = {
  children?: ReactNode;
  className?: string;
  showCloseButton?: boolean;
  onClose?: () => void;
};

function DialogHeader({
  children,
  className = '',
  showCloseButton = false,
  onClose,
}: DialogHeaderProps) {
  const context = useDialogContext();
  const handleClose = onClose || context?.onClose;

  return (
    <div className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0 flex-1">{children}</div>
      {showCloseButton && handleClose && <DialogCloseButton onClick={handleClose} />}
    </div>
  );
}

export type DialogTitleProps = {
  children: ReactNode;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'h4';
  id?: string;
};

function DialogTitle({ children, className = '', as: Component = 'h2', id }: DialogTitleProps) {
  const context = useDialogContext();
  const titleId = id || context?.titleId;

  return (
    <Component id={titleId} className={`font-heading text-lg font-semibold text-text ${className}`}>
      {children}
    </Component>
  );
}

export type DialogDescriptionProps = {
  children: ReactNode;
  className?: string;
  id?: string;
};

function DialogDescription({ children, className = '', id }: DialogDescriptionProps) {
  const context = useDialogContext();
  const descriptionId = id || context?.descriptionId;

  return (
    <div id={descriptionId} className={`mt-0.5 text-xs text-muted ${className}`}>
      {children}
    </div>
  );
}

export type DialogCloseButtonProps = {
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
};

function DialogCloseButton({
  onClick,
  className = '',
  ariaLabel = 'Close dialog',
}: DialogCloseButtonProps) {
  const context = useDialogContext();
  const handleClick = onClick || context?.onClose;

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:text-text focus:outline-none focus:ring-2 focus:ring-primary/30 ${className}`}
      onClick={handleClick}
    >
      <X aria-hidden="true" className="h-4 w-4" />
    </button>
  );
}

export type DialogBodyProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  className?: string;
  scrollable?: boolean;
};

function DialogBody({ children, className = '', scrollable = false, ...props }: DialogBodyProps) {
  const scrollClasses = scrollable ? 'max-h-[calc(85vh-8rem)] overflow-y-auto pr-1' : '';

  return (
    <div className={twMerge('mt-4', scrollClasses, className)} {...props}>
      {children}
    </div>
  );
}

export type DialogFooterProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  className?: string;
  bordered?: boolean;
};

function DialogFooter({ children, className = '', bordered = true, ...props }: DialogFooterProps) {
  const borderClasses = bordered ? 'border-t border-border pt-4' : '';

  return (
    <div
      className={twMerge(
        'mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end sm:gap-3 [&>button]:w-full sm:[&>button]:w-auto [&>a]:w-full sm:[&>a]:w-auto',
        borderClasses,
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

Dialog.Header = DialogHeader;
Dialog.Title = DialogTitle;
Dialog.Description = DialogDescription;
Dialog.CloseButton = DialogCloseButton;
Dialog.Body = DialogBody;
Dialog.Footer = DialogFooter;
