import { fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import { FormMarkdownField } from '../FormMarkdownField';

function Wrapper({
  required = false,
  defaultValue = 'Initial text',
  errorMessage,
}: {
  required?: boolean;
  defaultValue?: string;
  errorMessage?: string;
}) {
  const { control, setError } = useForm<{ notes: string }>({
    defaultValues: { notes: defaultValue },
  });

  return (
    <>
      <FormMarkdownField
        control={control}
        name="notes"
        label="Notes Field"
        placeholder="Type here..."
        required={required}
      />
      {errorMessage && (
        <button
          type="button"
          onClick={() => setError('notes', { type: 'manual', message: errorMessage })}
        >
          Trigger Error
        </button>
      )}
    </>
  );
}

describe('FormMarkdownField', () => {
  it('renders label, required indicator, and controlled textarea', () => {
    render(<Wrapper required />);

    expect(screen.getByText('Notes Field')).toBeInTheDocument();
    expect(screen.getByText('*')).toBeInTheDocument();

    const textarea = screen.getByRole('textbox', { name: /Notes Field/i }) as HTMLTextAreaElement;
    expect(textarea).toHaveValue('Initial text');

    fireEvent.change(textarea, { target: { value: 'Updated text' } });
    expect(textarea).toHaveValue('Updated text');
  });

  it('renders without required indicator when not required', () => {
    render(<Wrapper required={false} />);

    expect(screen.getByText('Notes Field')).toBeInTheDocument();
    expect(screen.queryByText(/^\*$/)).not.toBeInTheDocument();
  });

  it('applies wrap, linePrefix, and insert toolbar formatting actions', () => {
    render(<Wrapper defaultValue="Hello world" />);

    const textarea = screen.getByRole('textbox', { name: /Notes Field/i }) as HTMLTextAreaElement;

    // Wrap selected text in bold
    textarea.setSelectionRange(6, 11);
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(textarea.value).toBe('Hello **world**');

    // Line prefix on a new line when cursor is after non-newline content
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    fireEvent.click(screen.getByRole('button', { name: 'Heading' }));
    expect(textarea.value).toBe('Hello **world**\n## Heading');

    // Insert horizontal rule
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    fireEvent.click(screen.getByRole('button', { name: 'Insert Horizontal Line' }));
    expect(textarea.value).toContain('\n\n---\n\n');
  });

  it('wraps with placeholder when nothing is selected and switches between Write and Preview', () => {
    render(<Wrapper defaultValue="" />);

    // Preview empty state
    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));
    expect(screen.getByText('Nothing to preview yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bold' })).toBeDisabled();

    // Switch back to Write and insert bold placeholder
    fireEvent.click(screen.getByRole('button', { name: /Write/i }));
    const textarea = screen.getByRole('textbox', { name: /Notes Field/i }) as HTMLTextAreaElement;
    textarea.setSelectionRange(0, 0);
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(textarea.value).toBe('**bold text**');

    // Preview rendered markdown
    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));
    expect(screen.getByText('bold text').tagName).toBe('STRONG');
  });

  it('displays validation error state when field has an error', () => {
    render(<Wrapper errorMessage="Notes are required" />);

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Error' }));
    expect(screen.getByText('Notes are required')).toBeInTheDocument();
  });
});
