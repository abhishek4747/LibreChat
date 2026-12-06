import React from 'react';
import { RecoilRoot } from 'recoil';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';

let mockInterface: { rasoiStarters?: string; rasoiUsage?: string } = {};
const mockSubmit = jest.fn();
const mockSetPending = jest.fn();

jest.mock('~/data-provider', () => ({
  useGetStartupConfig: () => ({ data: { interface: mockInterface } }),
}));

jest.mock('~/hooks', () => ({
  useLocalize: () => (key: string) => key,
  useSubmitMessage: () => ({ submitMessage: mockSubmit }),
}));

jest.mock('~/Providers', () => ({
  useChatContext: () => ({ conversation: { conversationId: 'new' } }),
}));

jest.mock('../ConversationStarters', () => () => <div data-testid="spec-starters" />);

jest.mock('recoil', () => {
  const actual = jest.requireActual('recoil');
  return { ...actual, useSetRecoilState: () => mockSetPending };
});

import RasoiStarters, { selectGap, StarterList } from '../RasoiStarters';
import type { RasoiStarter } from '../RasoiStarters';

const STARTERS: RasoiStarter[] = [
  {
    text: 'Which medicines expire in the next 30 days?',
    mode: 'ask',
    app: 'medicines',
    name: 'Medicines',
    monogram: '+',
    accent: '#0f6e56',
    accent_dark: '#5dcaa5',
  },
  {
    text: 'Add ___ to the shopping list',
    mode: 'fill',
    app: 'kitchen',
    name: 'Kitchen',
    monogram: 'K',
    accent: '#3b6d11',
    accent_dark: '#97c459',
  },
];

function renderIt() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RecoilRoot>
        <RasoiStarters />
      </RecoilRoot>
    </QueryClientProvider>,
  );
}

function respond(routes: Record<string, unknown>, status = 200) {
  const calls: { url: string; space?: string }[] = [];
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, space: headers['X-Space'] });
    const body = routes[url];
    return {
      ok: status < 400 && body !== undefined,
      status: body === undefined ? 404 : status,
      json: async () => body,
    } as Response;
  }) as unknown as typeof fetch;
  return calls;
}

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
  mockInterface = {};
});

test('renders nothing when the deployment names no suggestions', () => {
  const calls = respond({});
  const { container } = renderIt();
  expect(container).toBeEmptyDOMElement();
  expect(calls).toHaveLength(0);
});

test('asks in the space the usage card chose and lists one row per app', async () => {
  mockInterface = { rasoiStarters: '/api/ai/starters', rasoiUsage: '/api/ai' };
  const calls = respond({
    '/api/ai/context': { selected: 'fam-1' },
    '/api/ai/starters': { starters: STARTERS },
  });
  renderIt();
  expect(await screen.findByTestId('rasoi-starter-medicines')).toHaveTextContent(
    'Which medicines expire in the next 30 days?',
  );
  expect(screen.getByRole('list', { name: 'com_rasoi_starters_label' })).toBeInTheDocument();
  const asked = calls.find((c) => c.url === '/api/ai/starters');
  expect(asked?.space).toBe('fam-1');
});

test('ask sends the text; fill hands it to the composer instead', async () => {
  mockInterface = { rasoiStarters: '/api/ai/starters' };
  respond({ '/api/ai/starters': { starters: STARTERS } });
  renderIt();
  fireEvent.click(await screen.findByTestId('rasoi-starter-medicines'));
  expect(mockSubmit).toHaveBeenCalledWith({ text: STARTERS[0].text });
  fireEvent.click(screen.getByTestId('rasoi-starter-kitchen'));
  expect(mockSetPending).toHaveBeenCalledWith('Add ___ to the shopping list');
  expect(mockSubmit).toHaveBeenCalledTimes(1);
});

test("falls back to the spec's own starters when rasoi.io doesn't answer", async () => {
  mockInterface = { rasoiStarters: '/api/ai/starters' };
  respond({}, 500);
  renderIt();
  // One retry first, as for the usage card, about a second apart.
  expect(
    await screen.findByTestId('spec-starters', undefined, { timeout: 4000 }),
  ).toBeInTheDocument();
});

test('refuses a path that would leave the origin', async () => {
  mockInterface = { rasoiStarters: '//evil.example/starters' };
  const calls = respond({});
  const { container } = renderIt();
  await waitFor(() => expect(container).toBeEmptyDOMElement());
  expect(calls).toHaveLength(0);
});

test('an accent that is not a hex colour is dropped, not written into a style', () => {
  render(
    <StarterList
      starters={[{ ...STARTERS[0], accent: 'red;background:url(x)', accent_dark: 'x' }]}
      onSelect={jest.fn()}
    />,
  );
  const tile = screen.getByText('+');
  expect(tile.getAttribute('style') ?? '').not.toContain('url');
  expect(tile.getAttribute('style') ?? '').not.toContain('--rasoi-accent');
});

test('selectGap selects the gap so typing replaces it', () => {
  const textarea = document.createElement('textarea');
  textarea.id = 'prompt-textarea';
  textarea.value = 'Add ___ to the shopping list';
  document.body.appendChild(textarea);
  selectGap('prompt-textarea', 0);
  expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([4, 7]);
  textarea.remove();
});
