import React from 'react';
import { RecoilRoot } from 'recoil';
import { EModelEndpoint } from 'librechat-data-provider';
import { render, screen, fireEvent } from '@testing-library/react';
import type { TConversation } from 'librechat-data-provider';
import store from '~/store';

const mockObserveToolAuthorization = jest.fn();
const mockInitialShowAgentList = jest.fn();
const mockSetCurrentAgentId = jest.fn();
const mockSetShowAgentList = jest.fn();
const mockSetActivePanel = jest.fn();
let mockShowAgentList = false;

jest.mock('~/Providers/AgentPanelContext', () => ({
  AgentPanelProvider: ({
    children,
    observeToolAuthorization,
    initialShowAgentList,
  }: {
    children: React.ReactNode;
    observeToolAuthorization: boolean;
    initialShowAgentList: boolean;
  }) => {
    mockObserveToolAuthorization(observeToolAuthorization);
    mockInitialShowAgentList(initialShowAgentList);
    return children;
  },
  useAgentPanelContext: () => ({
    activePanel: 'builder',
    setActivePanel: mockSetActivePanel,
    setCurrentAgentId: mockSetCurrentAgentId,
    showAgentList: mockShowAgentList,
    setShowAgentList: mockSetShowAgentList,
  }),
}));
jest.mock('./AgentPanel', () => () => <div data-testid="agent-form" />);
jest.mock(
  './AgentList',
  () =>
    ({ onOpen, onCreate }: { onOpen: (id: string) => void; onCreate: () => void }) => (
      <div data-testid="agent-list">
        <button onClick={() => onOpen('agent_7')} data-testid="open" />
        <button onClick={() => onCreate()} data-testid="create" />
      </div>
    ),
);
jest.mock('./Version/VersionPanel', () => () => null);

import AgentPanelSwitch from './AgentPanelSwitch';

function renderWithConversation(conversation?: TConversation) {
  return render(
    <RecoilRoot
      initializeState={({ set }) => {
        if (conversation != null) {
          set(store.conversationByIndex(0), conversation);
        }
      }}
    >
      <AgentPanelSwitch />
    </RecoilRoot>,
  );
}

describe('AgentPanelSwitch authorization observers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockShowAgentList = false;
  });

  it('holds observers until the conversation is hydrated', () => {
    renderWithConversation();
    expect(mockObserveToolAuthorization).toHaveBeenLastCalledWith(false);
  });

  it('enables observers for a hydrated persistent agent', () => {
    renderWithConversation({
      conversationId: 'new',
      endpoint: EModelEndpoint.agents,
      agent_id: 'agent_1',
    } as TConversation);
    expect(mockObserveToolAuthorization).toHaveBeenLastCalledWith(true);
  });

  it('keeps observers disabled for a hydrated ephemeral agent', () => {
    renderWithConversation({
      conversationId: 'new',
      endpoint: EModelEndpoint.agents,
      agent_id: 'ephemeral',
    } as TConversation);
    expect(mockObserveToolAuthorization).toHaveBeenLastCalledWith(false);
  });
});

describe('AgentPanelSwitch opening view', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockShowAgentList = false;
  });

  it('opens on the list of agents when the chat has no agent', () => {
    renderWithConversation({
      conversationId: 'new',
      endpoint: EModelEndpoint.agents,
      agent_id: 'ephemeral',
    } as TConversation);
    expect(mockInitialShowAgentList).toHaveBeenLastCalledWith(true);
  });

  it('opens on the agent a chat already has', () => {
    renderWithConversation({
      conversationId: 'new',
      endpoint: EModelEndpoint.agents,
      agent_id: 'agent_1',
    } as TConversation);
    expect(mockInitialShowAgentList).toHaveBeenLastCalledWith(false);
    expect(mockSetShowAgentList).toHaveBeenCalledWith(false);
    expect(mockSetCurrentAgentId).toHaveBeenCalledWith('agent_1');
  });

  it('draws the list instead of the form while the list is shown', () => {
    mockShowAgentList = true;
    renderWithConversation();
    expect(screen.getByTestId('agent-list')).toBeInTheDocument();
    expect(screen.queryByTestId('agent-form')).not.toBeInTheDocument();
  });

  it('opens an agent from the list, or an empty form to create one', () => {
    mockShowAgentList = true;
    renderWithConversation();
    fireEvent.click(screen.getByTestId('open'));
    expect(mockSetCurrentAgentId).toHaveBeenLastCalledWith('agent_7');
    expect(mockSetShowAgentList).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByTestId('create'));
    expect(mockSetCurrentAgentId).toHaveBeenLastCalledWith(undefined);
    expect(mockSetShowAgentList).toHaveBeenLastCalledWith(false);
  });
});
