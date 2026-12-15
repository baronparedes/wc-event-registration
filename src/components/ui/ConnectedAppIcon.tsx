import { useState } from 'react';

import { AppWindow } from 'lucide-react';

interface ConnectedAppIconProps {
  iconUrl?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; icon: string }> = {
  sm: { box: 'h-8 w-8 rounded-lg', icon: 'h-4 w-4' },
  md: { box: 'h-10 w-10 rounded-xl', icon: 'h-5 w-5' },
  lg: { box: 'h-14 w-14 rounded-2xl', icon: 'h-7 w-7' },
};

export function ConnectedAppIcon({ iconUrl, name, size = 'md' }: ConnectedAppIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const trimmed = iconUrl?.trim() ?? '';
  const isValidUrl = /^https?:\/\//i.test(trimmed);
  const showImage = isValidUrl && failedUrl !== trimmed;
  const styles = SIZE_CLASSES[size];

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden border border-border bg-surface-subtle text-primary ${styles.box}`}
    >
      {showImage ? (
        <img
          src={trimmed}
          alt={`${name} logo`}
          className="h-full w-full object-contain p-1"
          onError={() => setFailedUrl(trimmed)}
        />
      ) : (
        <AppWindow className={styles.icon} aria-hidden="true" />
      )}
    </div>
  );
}
