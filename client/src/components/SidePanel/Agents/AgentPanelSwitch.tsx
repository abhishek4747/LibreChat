import { useEffect } from 'react';
import { useRecoilValue } from 'recoil';
import { AgentPanelProvider, useAgentPanelContext } from '~/Providers/AgentPanelContext';
import { Panel, isEphemeralAgent } from '~/common';
import VersionPanel from './Version/VersionPanel';
import AgentPanel from './AgentPanel';
import AgentList from './AgentList';
import store from '~/store';

export default function AgentPanelSwitch() {
  const conversation = useRecoilValue(store.conversationByIndex(0));
  const agentId = conversation?.agent_id ?? null;
  return (
    <AgentPanelProvider
      observeToolAuthorization={conversation != null && !isEphemeralAgent(agentId)}
      initialShowAgentList={!agentId || isEphemeralAgent(agentId)}
    >
      <AgentPanelSwitchWithContext agentId={agentId} />
    </AgentPanelProvider>
  );
}

function AgentPanelSwitchWithContext({ agentId }: { agentId?: string | null }) {
  const { activePanel, setActivePanel, setCurrentAgentId, showAgentList, setShowAgentList } =
    useAgentPanelContext();

  useEffect(() => {
    const agent_id = agentId ?? '';
    if (!isEphemeralAgent(agent_id)) {
      setCurrentAgentId(agent_id);
      /* A chat with an agent in it opens the builder on that agent. */
      setShowAgentList(false);
    }
  }, [setCurrentAgentId, setShowAgentList, agentId]);

  if (showAgentList) {
    return (
      <AgentList
        onOpen={(id) => {
          setActivePanel(Panel.builder);
          setCurrentAgentId(id);
          setShowAgentList(false);
        }}
        onCreate={() => {
          setActivePanel(Panel.builder);
          setCurrentAgentId(undefined);
          setShowAgentList(false);
        }}
      />
    );
  }
  if (activePanel === Panel.version) {
    return <VersionPanel />;
  }
  return <AgentPanel />;
}
