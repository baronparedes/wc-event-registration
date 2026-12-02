import {
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  cloneElement,
  isValidElement,
} from 'react';

import { twMerge } from 'tailwind-merge';

export type ButtonVariant =
  | 'default'
  | 'secondary'
  | 'accent'
  | 'outline'
  | 'primaryOutline'
  | 'ghost'
  | 'link'
  | 'destructive';
type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  fullWidthMobile?: boolean;
  asChild?: boolean;
  children: ReactNode;
};

function cx(...classes: Array<string | false | null | undefined>) {
  return twMerge(classes.filter(Boolean).join(' '));
}

const variantClassName: Record<ButtonVariant, string> = {
  default:
    'bg-primary text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60',
  secondary:
    'bg-secondary text-white hover:bg-secondary/90 disabled:cursor-not-allowed disabled:opacity-60',
  accent:
    'bg-accent text-text dark:text-slate-900 hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60',
  outline: 'border border-border bg-background text-text hover:bg-background disabled:opacity-60',
  primaryOutline:
    'border border-primary bg-background text-primary shadow-xs hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-60',
  ghost:
    'bg-transparent text-text shadow-none hover:bg-primary/10 hover:shadow-none hover:scale-100 disabled:cursor-not-allowed disabled:opacity-60',
  link: 'bg-transparent p-0 text-primary shadow-none hover:text-primary/80 hover:underline hover:shadow-none hover:scale-100 disabled:cursor-not-allowed disabled:opacity-60',
  destructive:
    'bg-red-600 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60',
};

const sizeClassName: Record<ButtonSize, string> = {
  xs: 'min-h-8 px-3.5 py-2 text-xs',
  sm: 'min-h-10 px-3.5 py-2 text-sm',
  md: 'min-h-11 px-4 py-2.5 text-sm',
  lg: 'min-h-12 px-5 py-3 text-base',
  xl: 'min-h-14 px-6 py-4 text-xl',
  '2xl': 'min-h-16 px-7 py-4.5 text-xl',
  '3xl': 'min-h-18 px-8 py-5 text-2xl',
};

/** Shared button primitive for consistent variants, sizes, and disabled behavior. */
export function Button(props: ButtonProps) {
  const {
    variant = 'default',
    size = 'md',
    fullWidth = false,
    fullWidthMobile = false,
    asChild = false,
    className,
    type = 'button',
    children,
    ...buttonProps
  } = props;

  let widthClass: string | false = false;
  if (fullWidth) {
    widthClass = 'w-full';
  } else if (fullWidthMobile) {
    widthClass = 'w-full sm:w-auto';
  }

  const classes = cx(
    'inline-flex items-center justify-center gap-2 rounded-md font-medium leading-snug transition-all hover:shadow-md hover:scale-[1.02] active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
    variantClassName[variant],
    sizeClassName[size],
    widthClass,
    className,
  );

  if (asChild && isValidElement(children)) {
    const child = children as ReactElement<HTMLAttributes<HTMLElement>>;
    return cloneElement(child, {
      className: cx(child.props.className, classes),
    });
  }

  return (
    <button className={classes} type={type} {...buttonProps}>
      {children}
    </button>
  );
}
