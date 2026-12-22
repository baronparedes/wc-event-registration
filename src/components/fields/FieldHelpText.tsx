import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { twMerge } from 'tailwind-merge';

interface FieldHelpTextProps {
  content: string | null | undefined;
  className?: string;
}

/**
 * Renders dynamic field help text with preserved line breaks and compact Markdown support
 * (numbered/bulleted lists, bold, links, and paragraphs).
 */
export function FieldHelpText({ content, className }: FieldHelpTextProps) {
  if (!content || !content.trim()) return null;

  return (
    <div className={twMerge('space-y-1.5 text-xs leading-relaxed text-muted', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={defaultUrlTransform}
        components={{
          p: ({ children, ...props }) => (
            <p className="whitespace-pre-line leading-relaxed text-muted" {...props}>
              {children}
            </p>
          ),
          strong: ({ children, ...props }) => (
            <strong className="font-semibold text-text" {...props}>
              {children}
            </strong>
          ),
          ol: ({ children, ...props }) => (
            <ol className="list-decimal space-y-1 pl-5 text-muted" {...props}>
              {children}
            </ol>
          ),
          ul: ({ children, ...props }) => (
            <ul className="list-disc space-y-1 pl-5 text-muted" {...props}>
              {children}
            </ul>
          ),
          li: ({ children, ...props }) => (
            <li className="leading-relaxed pl-0.5" {...props}>
              {children}
            </li>
          ),
          a: ({ href, children, ...props }) => {
            const isExternal = href?.startsWith('http') || href?.startsWith('//');
            return (
              <a
                href={href}
                className="text-primary underline-offset-2 hover:underline"
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                {...props}
              >
                {children}
              </a>
            );
          },
          h1: ({ children, ...props }) => (
            <p className="font-semibold text-text" {...props}>
              {children}
            </p>
          ),
          h2: ({ children, ...props }) => (
            <p className="font-semibold text-text" {...props}>
              {children}
            </p>
          ),
          h3: ({ children, ...props }) => (
            <p className="font-semibold text-text" {...props}>
              {children}
            </p>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
