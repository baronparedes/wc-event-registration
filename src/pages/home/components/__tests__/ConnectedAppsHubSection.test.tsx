import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConnectedAppsHubSection } from '../ConnectedAppsHubSection';

describe('ConnectedAppsHubSection', () => {
  it('returns null when no apps have a launch_url', () => {
    const { container } = render(
      <ConnectedAppsHubSection
        apps={[
          {
            slug: 'no-url',
            name: 'No URL App',
            description: '',
            icon_url: null,
            launch_url: null,
            roles: [],
            expires_at: null,
          },
        ]}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders launchable apps with ?sso=welcome-hub links', () => {
    render(
      <ConnectedAppsHubSection
        apps={[
          {
            slug: 'portal',
            name: 'Volunteer Portal',
            description: 'Quick portal access',
            icon_url: 'https://app.example.com/logo.png',
            launch_url: 'https://app.example.com',
            roles: ['operator'],
            expires_at: null,
          },
        ]}
      />,
    );

    expect(screen.getByText('Apps')).toBeInTheDocument();
    expect(screen.getByText('1 app')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Volunteer Portal/i });
    expect(link).toHaveAttribute('href', 'https://app.example.com/?sso=welcome-hub');
  });

  it('renders plural count and omits description when empty', () => {
    render(
      <ConnectedAppsHubSection
        apps={[
          {
            slug: 'portal-a',
            name: 'Portal A',
            description: 'First app',
            icon_url: null,
            launch_url: 'https://a.example.com',
            roles: [],
            expires_at: null,
          },
          {
            slug: 'portal-b',
            name: 'Portal B',
            description: '',
            icon_url: null,
            launch_url: 'https://b.example.com',
            roles: [],
            expires_at: null,
          },
        ]}
      />,
    );

    expect(screen.getByText('2 apps')).toBeInTheDocument();
    expect(screen.getByText('Portal B')).toBeInTheDocument();
  });
});
