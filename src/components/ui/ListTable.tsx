import { createContext, useContext } from 'react';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

type ListTableDensity = 'default' | 'dense';
type ListTableHeaderVariant = 'default' | 'muted' | 'plain';
type ListTableBodyDivider = 'default' | 'none';
type ListTableRowHover = 'default' | 'muted' | 'none';

type ListTableProps = ComponentPropsWithoutRef<'table'> & {
  density?: ListTableDensity;
};
type ListTableSectionProps = {
  children: ReactNode;
  className?: string;
};
type ListTableBodyProps = ListTableSectionProps & {
  divider?: ListTableBodyDivider;
};
type ListTableRowProps = ComponentPropsWithoutRef<'tr'> & {
  hover?: ListTableRowHover;
};
type ListTableCellProps = ComponentPropsWithoutRef<'td'> & {
  density?: ListTableDensity;
};
type ListTableHeaderRowProps = ComponentPropsWithoutRef<'tr'> & {
  variant?: ListTableHeaderVariant;
};
type ListTableHeaderCellProps = ComponentPropsWithoutRef<'th'> & {
  density?: ListTableDensity;
};

const tableDensityContext = createContext<ListTableDensity>('default');

function joinClasses(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(' ');
}

/**
 * Shared list table primitives for admin list pages.
 *
 * Theme table look and feel here, then reuse these primitives in list screens.
 */
export function ListTable({ className, density = 'default', ...props }: ListTableProps) {
  return (
    <tableDensityContext.Provider value={density}>
      <div className="overflow-x-auto print:overflow-visible">
        <table className={joinClasses('w-full text-sm', className)} {...props} />
      </div>
    </tableDensityContext.Provider>
  );
}

export function ListTableHead({ children, className }: ListTableSectionProps) {
  return <thead className={joinClasses(className)}>{children}</thead>;
}

export function ListTableHeaderRow({
  className,
  variant = 'default',
  ...props
}: ListTableHeaderRowProps) {
  const headerStyles: Record<ListTableHeaderVariant, string> = {
    default:
      'border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted',
    muted:
      'border-b border-border bg-muted/30 text-left text-sm font-medium normal-case tracking-normal text-muted',
    plain:
      'border-b border-border text-left text-sm font-semibold normal-case tracking-normal text-text',
  };

  return <tr className={joinClasses(headerStyles[variant], className)} {...props} />;
}

export function ListTableBody({ children, className, divider = 'default' }: ListTableBodyProps) {
  const dividerStyles: Record<ListTableBodyDivider, string> = {
    default: 'divide-y divide-border',
    none: '',
  };

  return <tbody className={joinClasses(dividerStyles[divider], className)}>{children}</tbody>;
}

export function ListTableRow({ className, hover = 'default', ...props }: ListTableRowProps) {
  const hoverStyles: Record<ListTableRowHover, string> = {
    default:
      'bg-surface even:bg-surface-subtle print:bg-transparent print:even:bg-transparent transition-all hover:bg-surface-hover hover:shadow-xs',
    muted:
      'bg-surface even:bg-surface-subtle/70 print:bg-transparent print:even:bg-transparent transition hover:bg-surface-hover/90',
    none: '',
  };

  return (
    <tr
      className={joinClasses(
        hoverStyles[hover],
        'print:[break-inside:avoid] print:[page-break-inside:avoid]',
        className,
      )}
      {...props}
    />
  );
}

export function ListTableHeaderCell({ className, density, ...props }: ListTableHeaderCellProps) {
  const tableDensity = useContext(tableDensityContext);
  const resolvedDensity = density ?? tableDensity;
  const densityStyles: Record<ListTableDensity, string> = {
    default: 'px-4 py-3 print:py-2',
    dense: 'px-4 py-2.5 print:py-2',
  };

  return <th className={joinClasses(densityStyles[resolvedDensity], className)} {...props} />;
}

export function ListTableCell({ className, density, ...props }: ListTableCellProps) {
  const tableDensity = useContext(tableDensityContext);
  const resolvedDensity = density ?? tableDensity;
  const densityStyles: Record<ListTableDensity, string> = {
    default: 'px-4 py-4 print:py-2 print:[break-inside:avoid] print:[page-break-inside:avoid]',
    dense: 'px-4 py-3 print:py-2 print:[break-inside:avoid] print:[page-break-inside:avoid]',
  };

  return <td className={joinClasses(densityStyles[resolvedDensity], className)} {...props} />;
}

export type SortableTableHeaderCellProps = Omit<ComponentPropsWithoutRef<'th'>, 'children'> & {
  active?: boolean;
  direction?: 'asc' | 'desc';
  onSort?: () => void;
  align?: 'left' | 'center' | 'right';
  density?: ListTableDensity;
  children: ReactNode;
  buttonClassName?: string;
};

export function SortableTableHeaderCell({
  children,
  className,
  buttonClassName,
  active = false,
  direction = 'asc',
  onSort,
  align = 'left',
  density,
  ...props
}: SortableTableHeaderCellProps) {
  const alignClassMap = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
  } as const;
  const buttonJustifyClassMap = {
    left: 'justify-start',
    center: 'justify-center',
    right: 'justify-end',
  } as const;
  const alignClass = alignClassMap[align];
  const buttonJustifyClass = buttonJustifyClassMap[align];

  let sortIcon = (
    <ArrowUpDown
      className="h-3.5 w-3.5 text-muted/40 group-hover:text-muted transition-colors"
      aria-hidden="true"
    />
  );
  if (active) {
    sortIcon =
      direction === 'asc' ? (
        <ArrowUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      ) : (
        <ArrowDown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      );
  }

  return (
    <ListTableHeaderCell
      className={joinClasses(alignClass, className)}
      density={density}
      {...props}
    >
      <button
        type="button"
        onClick={onSort}
        className={joinClasses(
          'group inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-muted hover:text-text transition-colors focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:rounded-sm focus:outline-none',
          buttonJustifyClass,
          buttonClassName,
        )}
      >
        <span>{children}</span>
        {sortIcon}
      </button>
    </ListTableHeaderCell>
  );
}
