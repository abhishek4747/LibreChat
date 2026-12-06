import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';

let mockInterface: { rasoiUsage?: string } = { rasoiUsage: '/api/ai' };

jest.mock('~/data-provider', () => ({
  useGetStartupConfig: () => ({ data: { interface: mockInterface } }),
}));

jest.mock('~/hooks', () => ({
  useLocalize: () => (key: string, vars?: Record<string, string>) =>
    vars ? `${key}:${Object.values(vars).join(',')}` : key,
}));

jest.mock('@librechat/client', () => {
  const { forwardRef } = jest.requireActual<typeof import('react')>('react');
  const Button = forwardRef<HTMLButtonElement, { children?: never } & Record<string, unknown>>(
    ({ children, ...props }, ref) => (
      <button ref={ref} {...props}>
        {children}
      </button>
    ),
  );
  Button.displayName = 'Button';
  return {
    Button,
    Progress: ({ value }: { value: number }) => <div role="progressbar" aria-valuenow={value} />,
    Skeleton: () => <div data-testid="skeleton" />,
    TooltipAnchor: ({ render: trigger }: { render: unknown }) => trigger,
    cn: (...c: unknown[]) => c.filter(Boolean).join(' '),
  };
});

jest.mock('@librechat/chat/components', () => ({
  ContextGauge: ({ percent, indeterminate }: { percent: number; indeterminate: boolean }) => (
    <span data-testid="gauge" data-percent={percent} data-indeterminate={String(indeterminate)} />
  ),
}));

import RasoiUsage from '../RasoiUsage';

const CONTEXT = {
  spaces: [{ id: 'me', name: 'Just you', kind: 'personal' }],
  selected: 'me',
  configured: true,
  pages: { projects: '/chat/requests', requests: '/chat/requests' },
};
const USAGE = {
  percent: 42,
  used: 2_100_000,
  reserved: 0,
  limit: 5_000_000, // any figure: the runtime's limit is read, never assumed
  resets_at: '2026-12-07T00:00:00+05:30',
  timezone: 'Asia/Kolkata',
};

let calls: { url: string; init: RequestInit }[] = [];
let usageBody: Record<string, unknown> = USAGE;

function respond(url: string, init: RequestInit = {}) {
  calls.push({ url, init });
  const body = url.endsWith('/context') ? CONTEXT : usageBody;
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
}

const renderUsage = (collapsed = true) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RasoiUsage collapsed={collapsed} />
    </QueryClientProvider>,
  );

describe('RasoiUsage', () => {
  beforeEach(() => {
    calls = [];
    usageBody = USAGE;
    mockInterface = { rasoiUsage: '/api/ai' };
    global.fetch = jest.fn(respond) as unknown as typeof fetch;
  });
  afterEach(cleanup);

  it('draws nothing when the deployment names no usage prefix, or one off this origin', () => {
    for (const rasoiUsage of [undefined, '//evil.example/api', 'https://evil.example']) {
      mockInterface = { rasoiUsage };
      const { container } = renderUsage();
      expect(container).toBeEmptyDOMElement();
      cleanup();
    }
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("fills the ring from the person's one allowance, naming no space", async () => {
    renderUsage();
    await waitFor(() => expect(screen.getByTestId('gauge')).toHaveAttribute('data-percent', '42'));
    expect(screen.getByTestId('nav-rasoi-usage')).toHaveAttribute(
      'aria-label',
      'com_rasoi_usage_label:42',
    );
    const usage = calls.find((c) => c.url === '/api/ai/usage');
    expect(usage?.init.headers).not.toHaveProperty('X-Space');
  });

  it('opens a card with the reading and the links, and no source to choose', async () => {
    renderUsage();
    await waitFor(() => expect(screen.getByTestId('gauge')).toHaveAttribute('data-percent', '42'));
    fireEvent.click(screen.getByTestId('nav-rasoi-usage'));

    expect(await screen.findByTestId('rasoi-usage-card')).toBeInTheDocument();
    expect(screen.getByText('com_rasoi_usage_credits:2,100,5,000')).toBeInTheDocument();
    expect(screen.queryByText('com_rasoi_usage_source')).not.toBeInTheDocument();
    expect(screen.queryByTestId('rasoi-usage-source-me')).not.toBeInTheDocument();
    expect(screen.queryByTestId('rasoi-usage-own-key')).not.toBeInTheDocument();
    expect(calls.some((c) => c.init.method && c.init.method !== 'GET')).toBe(false);
  });

  it('counts credits at the ratio the runtime gives, never a fixed one', async () => {
    usageBody = { ...USAGE, credits_per_usd: 2000 };
    renderUsage();
    await waitFor(() => expect(screen.getByTestId('gauge')).toHaveAttribute('data-percent', '42'));
    fireEvent.click(screen.getByTestId('nav-rasoi-usage'));
    expect(await screen.findByText('com_rasoi_usage_credits:4,200,10,000')).toBeInTheDocument();
    expect(screen.getByText('com_rasoi_usage_left:5,800')).toBeInTheDocument();
    // All my requests is every space's, so it carries no family.
    expect(screen.getByText('com_rasoi_usage_requests').closest('a')).toHaveAttribute(
      'href',
      '/chat/requests',
    );
  });

  it('holds the whole reading itself, to a fraction of a credit, and links no second sheet', async () => {
    usageBody = {
      ...USAGE,
      percent: 2.1,
      used: 2_120,
      reserved: 300,
      limit: 100_000,
      available: 97_580,
      credits_per_usd: 1000,
    };
    renderUsage();
    await waitFor(() => expect(screen.getByTestId('gauge')).toHaveAttribute('data-percent', '2'));
    fireEvent.click(screen.getByTestId('nav-rasoi-usage'));

    expect(await screen.findByText('com_rasoi_usage_credits:2.12,100')).toBeInTheDocument();
    expect(screen.getByText('com_ui_balance_used:2.1')).toBeInTheDocument();
    expect(screen.getByText('com_rasoi_usage_left:97.6')).toBeInTheDocument();
    expect(screen.queryByText(/com_rasoi_usage_pending/)).not.toBeInTheDocument();
    expect(screen.getByText('com_rasoi_usage_scope')).toBeInTheDocument();
    expect(screen.getByText(/^com_rasoi_usage_resets:.*7/)).toHaveAttribute(
      'title',
      'Asia/Kolkata',
    );
    expect(screen.queryByText('com_rasoi_usage_manage')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('labels itself as a row in the drawer', async () => {
    renderUsage(false);
    await waitFor(() => expect(screen.getByText('42%')).toBeInTheDocument());
    expect(screen.getByText('com_rasoi_usage')).toBeInTheDocument();
  });
});
