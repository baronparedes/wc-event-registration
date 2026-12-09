import { useId, useRef, useState } from 'react';

import {
  Bold,
  Code,
  Eye,
  Heading,
  Italic,
  Link,
  List,
  ListOrdered,
  Minus,
  Pencil,
  Quote,
  Strikethrough,
} from 'lucide-react';
import { Controller } from 'react-hook-form';
import type { Control, FieldValues, Path } from 'react-hook-form';

import { MarkdownRenderer } from './MarkdownRenderer';

interface FormMarkdownFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  placeholder?: string;
  required?: boolean;
}

type FormatAction =
  | { kind: 'wrap'; prefix: string; suffix: string; placeholder: string }
  | { kind: 'linePrefix'; prefix: string; placeholder: string }
  | { kind: 'insert'; text: string };

interface ToolbarAction {
  id: string;
  label: string;
  icon: typeof Bold;
  format: FormatAction;
}

const TOOLBAR_ACTIONS: ToolbarAction[] = [
  {
    id: 'heading',
    label: 'Heading',
    icon: Heading,
    format: { kind: 'linePrefix', prefix: '## ', placeholder: 'Heading' },
  },
  {
    id: 'bold',
    label: 'Bold',
    icon: Bold,
    format: { kind: 'wrap', prefix: '**', suffix: '**', placeholder: 'bold text' },
  },
  {
    id: 'italic',
    label: 'Italic',
    icon: Italic,
    format: { kind: 'wrap', prefix: '_', suffix: '_', placeholder: 'italic text' },
  },
  {
    id: 'strikethrough',
    label: 'Strikethrough',
    icon: Strikethrough,
    format: { kind: 'wrap', prefix: '~~', suffix: '~~', placeholder: 'strikethrough' },
  },
  {
    id: 'quote',
    label: 'Quote',
    icon: Quote,
    format: { kind: 'linePrefix', prefix: '> ', placeholder: 'Quote' },
  },
  {
    id: 'code',
    label: 'Code Block',
    icon: Code,
    format: { kind: 'wrap', prefix: '```\n', suffix: '\n```', placeholder: 'code' },
  },
  {
    id: 'unordered-list',
    label: 'Bullet List',
    icon: List,
    format: { kind: 'linePrefix', prefix: '- ', placeholder: 'List item' },
  },
  {
    id: 'ordered-list',
    label: 'Numbered List',
    icon: ListOrdered,
    format: { kind: 'linePrefix', prefix: '1. ', placeholder: 'List item' },
  },
  {
    id: 'link',
    label: 'Create Link',
    icon: Link,
    format: { kind: 'wrap', prefix: '[', suffix: '](https://)', placeholder: 'link text' },
  },
  {
    id: 'horizontal-rule',
    label: 'Insert Horizontal Line',
    icon: Minus,
    format: { kind: 'insert', text: '\n\n---\n\n' },
  },
];

function applyMarkdownFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: FormatAction,
): { nextValue: string; nextSelectionStart: number; nextSelectionEnd: number } {
  const before = value.slice(0, selectionStart);
  const selected = value.slice(selectionStart, selectionEnd);
  const after = value.slice(selectionEnd);

  if (format.kind === 'insert') {
    const nextValue = `${before}${format.text}${after}`;
    const cursor = selectionStart + format.text.length;
    return { nextValue, nextSelectionStart: cursor, nextSelectionEnd: cursor };
  }

  if (format.kind === 'wrap') {
    const inner = selected || format.placeholder;
    const nextValue = `${before}${format.prefix}${inner}${format.suffix}${after}`;
    const start = selectionStart + format.prefix.length;
    return {
      nextValue,
      nextSelectionStart: start,
      nextSelectionEnd: start + inner.length,
    };
  }

  const lines = (selected || format.placeholder).split('\n');
  const prefixed = lines.map((line) => `${format.prefix}${line}`).join('\n');
  const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
  const leading = needsLeadingNewline ? '\n' : '';
  const nextValue = `${before}${leading}${prefixed}${after}`;
  const start = selectionStart + leading.length + format.prefix.length;
  return {
    nextValue,
    nextSelectionStart: start,
    nextSelectionEnd: selectionStart + leading.length + prefixed.length,
  };
}

export function FormMarkdownField<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  required,
}: FormMarkdownFieldProps<T>) {
  const id = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [mode, setMode] = useState<'write' | 'preview'>('write');

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
        {required && <span className="text-danger ml-1">*</span>}
      </label>
      <Controller
        control={control}
        name={name}
        render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => {
          const textValue = typeof value === 'string' ? value : '';

          const handleFormat = (action: ToolbarAction) => {
            const textarea = textareaRef.current;
            const start = textarea?.selectionStart ?? textValue.length;
            const end = textarea?.selectionEnd ?? textValue.length;
            const { nextValue, nextSelectionStart, nextSelectionEnd } = applyMarkdownFormat(
              textValue,
              start,
              end,
              action.format,
            );
            onChange(nextValue);

            if (textarea) {
              requestAnimationFrame(() => {
                textarea.focus();
                textarea.setSelectionRange(nextSelectionStart, nextSelectionEnd);
              });
            }
          };

          return (
            <div>
              <div
                className={`overflow-hidden rounded-xl border bg-background transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${
                  error ? 'border-danger' : 'border-border'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-2 py-1.5">
                  <div
                    className="flex flex-wrap items-center gap-0.5"
                    role="toolbar"
                    aria-label={`${label} formatting toolbar`}
                  >
                    {TOOLBAR_ACTIONS.map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          title={action.label}
                          aria-label={action.label}
                          disabled={mode === 'preview'}
                          onClick={() => handleFormat(action)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>

                  <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
                    <button
                      type="button"
                      onClick={() => setMode('write')}
                      aria-pressed={mode === 'write'}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                        mode === 'write' ? 'bg-primary text-white' : 'text-muted hover:text-text'
                      }`}
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      Write
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('preview')}
                      aria-pressed={mode === 'preview'}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                        mode === 'preview' ? 'bg-primary text-white' : 'text-muted hover:text-text'
                      }`}
                    >
                      <Eye className="h-3 w-3" aria-hidden="true" />
                      Preview
                    </button>
                  </div>
                </div>

                {mode === 'write' ? (
                  <textarea
                    ref={textareaRef}
                    id={id}
                    value={textValue}
                    onChange={(event) => onChange(event.target.value)}
                    onBlur={onBlur}
                    placeholder={placeholder || 'Enter markdown text...'}
                    rows={8}
                    className="block w-full resize-y bg-background px-3.5 py-3 text-sm text-text placeholder:text-muted/70 focus:outline-none"
                  />
                ) : (
                  <div className="min-h-[12.5rem] bg-background px-3.5 py-3">
                    {textValue.trim().length > 0 ? (
                      <MarkdownRenderer content={textValue} />
                    ) : (
                      <p className="text-sm italic text-muted">Nothing to preview yet.</p>
                    )}
                  </div>
                )}
              </div>
              {error && <p className="mt-1 text-sm text-danger">{error.message}</p>}
            </div>
          );
        }}
      />
    </div>
  );
}
