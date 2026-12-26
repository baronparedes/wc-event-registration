import React, { createContext, useContext, useMemo } from 'react';

import { twMerge } from 'tailwind-merge';

export interface UnderlineTabOption<T extends string | number = string> {
  value: T;
  label: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

interface UnderlineTabsContextValue {
  value?: string | number;
  onChange?: (val: string | number) => void;
  disabled?: boolean;
}

const UnderlineTabsContext = createContext<UnderlineTabsContextValue | null>(null);

function useUnderlineTabsContext(componentName: string): UnderlineTabsContextValue {
  const context = useContext(UnderlineTabsContext);
  if (!context) {
    throw new Error(`<${componentName} /> must be used within an <UnderlineTabs />.`);
  }
  return context;
}

export interface UnderlineTabsProps<T extends string | number = string> {
  value?: T;
  onChange?: (value: T) => void;
  options?: UnderlineTabOption<T>[];
  children?: React.ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  listClassName?: string;
}

export interface UnderlineTabsItemProps<T extends string | number = string> {
  value: T;
  children?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function UnderlineTabsItem<T extends string | number = string>({
  value,
  children,
  badge,
  icon,
  disabled = false,
  ariaLabel,
  className = '',
}: UnderlineTabsItemProps<T>) {
  const context = useUnderlineTabsContext('UnderlineTabs.Item');
  const isSelected = context.value === value;
  const isDisabled = disabled || context.disabled;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isSelected}
      aria-label={ariaLabel}
      tabIndex={isSelected ? 0 : -1}
      disabled={isDisabled}
      onClick={() => {
        if (!isDisabled && context.onChange) {
          context.onChange(value);
        }
      }}
      className={twMerge(
        'flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium transition-colors focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-primary/50',
        isSelected
          ? 'border-primary font-semibold text-primary'
          : 'border-transparent text-muted hover:border-border hover:text-text',
        isDisabled && 'pointer-events-none cursor-not-allowed opacity-40',
        className,
      )}
    >
      {icon && <span className="inline-flex shrink-0 items-center justify-center">{icon}</span>}
      {children && <span>{children}</span>}
      {badge !== undefined && badge !== null && (
        <span
          className={twMerge(
            'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold',
            isSelected ? 'bg-primary text-white' : 'bg-muted/20 text-muted',
          )}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

export function UnderlineTabs<T extends string | number = string>({
  value,
  onChange,
  options,
  children,
  disabled = false,
  ariaLabel,
  className = '',
  listClassName = '',
}: UnderlineTabsProps<T>) {
  const contextValue = useMemo<UnderlineTabsContextValue>(
    () => ({
      value,
      onChange: onChange ? (val) => onChange(val as T) : undefined,
      disabled,
    }),
    [value, onChange, disabled],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.getAttribute('role') !== 'tab') {
      return;
    }

    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])'),
    );
    const currentIndex = tabs.indexOf(target as HTMLButtonElement);
    if (currentIndex === -1) {
      return;
    }

    let nextIndex: number;

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % tabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (nextTab) {
      nextTab.focus();
      nextTab.click();
    }
  };

  return (
    <UnderlineTabsContext.Provider value={contextValue}>
      <div className={twMerge('border-b border-border', className)}>
        <div
          className="overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          style={{ touchAction: 'pan-x' }}
        >
          <div
            role="tablist"
            aria-label={ariaLabel}
            onKeyDown={handleKeyDown}
            className={twMerge('-mb-px flex min-w-max gap-6', listClassName)}
          >
            {options
              ? options.map((opt) => (
                  <UnderlineTabsItem
                    key={String(opt.value)}
                    value={opt.value}
                    badge={opt.badge}
                    icon={opt.icon}
                    disabled={opt.disabled}
                    ariaLabel={opt.ariaLabel}
                    className={opt.className}
                  >
                    {opt.label}
                  </UnderlineTabsItem>
                ))
              : children}
          </div>
        </div>
      </div>
    </UnderlineTabsContext.Provider>
  );
}

UnderlineTabs.Item = UnderlineTabsItem;
