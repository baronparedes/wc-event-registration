import { useState } from 'react';

import { AppWindow } from 'lucide-react';

interface ConnectedAppIconProps {
  iconUrl?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', { box: string; icon: string }> = {
  xs: { box: 'h-5 w-5 rounded-md', icon: 'h-3.5 w-3.5' },
  sm: { box: 'h-6 w-6 rounded-md', icon: 'h-3.5 w-3.5' },
  md: { box: 'h-8 w-8 rounded-lg', icon: 'h-4 w-4' },
  lg: { box: 'h-12 w-12 rounded-xl', icon: 'h-6 w-6' },
};

export function ConnectedAppIcon({ iconUrl, name, size = 'md' }: ConnectedAppIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const trimmed = iconUrl?.trim() ?? '';
  const isValidUrl = /^https?:\/\//i.test(trimmed);
  const showImage = isValidUrl && failedUrl !== trimmed;
  const styles = SIZE_CLASSES[size];

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden ${styles.box}${
        showImage ? '' : ' border border-border bg-surface-subtle text-primary'
      }`}
    >
      {showImage ? (
        <img
          src={trimmed}
          alt={`${name} logo`}
          className="h-full w-full object-cover"
          onError={() => setFailedUrl(trimmed)}
        />
      ) : (
        <AppWindow className={styles.icon} aria-hidden="true" />
      )}
    </div>
  );
}
