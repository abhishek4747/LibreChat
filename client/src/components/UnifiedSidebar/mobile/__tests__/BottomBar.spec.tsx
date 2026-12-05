import React from 'react';
import { RecoilRoot } from 'recoil';
import { render, screen, cleanup } from '@testing-library/react';
import type { NavLink } from '~/common';

const activePanel = { active: 'conversations' };

jest.mock('~/Providers', () => ({
  useActivePanel: () => ({ active: activePanel.active, setActive: jest.fn() }),
  resolveActivePanel: (active: string) => active,
  DEFAULT_PANEL: 'conversations',
}));

jest.mock('~/components/Nav/SearchBar', () => ({
  __esModule: true,
  default: () => <div data-testid="search-bar" />,
}));

import BottomBar from '../BottomBar';
import store from '~/store';

const links = [] as NavLink[];

const renderBar = (searchEnabled = true) =>
  render(
    <RecoilRoot
      initializeState={({ set }) =>
        set(store.search, (prev) => ({ ...prev, enabled: searchEnabled }))
      }
    >
      <BottomBar links={links} />
    </RecoilRoot>,
  );

async function expectChatTools() {
  expect(await screen.findByRole('button', { name: 'Keyboard Shortcuts' })).toBeInTheDocument();
  for (const name of ['Archived chats', 'My files', 'AI Settings']) {
    expect(screen.getByRole('button', { name })).toBeInTheDocument();
  }
  expect(screen.queryByTestId('nav-user')).not.toBeInTheDocument();
}

describe('mobile bottom bar', () => {
  afterEach(() => {
    activePanel.active = 'conversations';
    cleanup();
  });

  /** New chat moved to the header strip: repeated under every panel it was a
   *  second, larger copy of a destination the panel has nothing to do with. */
  it('carries search and the chat tools', async () => {
    renderBar();

    expect(screen.getByTestId('search-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('nav-new-chat-fab')).not.toBeInTheDocument();
    await expectChatTools();
  });

  /** Chat tools stay available even where message search has no role. */
  it('keeps chat tools on a panel that has nothing to search', async () => {
    activePanel.active = 'prompts';
    renderBar();

    expect(screen.queryByTestId('search-bar')).not.toBeInTheDocument();
    await expectChatTools();
  });

  it('keeps chat tools where the deployment has search off', async () => {
    renderBar(false);

    expect(screen.queryByTestId('search-bar')).not.toBeInTheDocument();
    await expectChatTools();
  });
});
