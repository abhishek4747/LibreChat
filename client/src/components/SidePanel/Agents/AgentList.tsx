import { Bot, Plus } from 'lucide-react';
import { Button, Spinner, withAppBasePath } from '@librechat/client';
import type { Agent } from 'librechat-data-provider';
import { useLocalize, useAgentDefaultPermissionLevel } from '~/hooks';
import { useListAgentsQuery } from '~/data-provider';

/**
 * What the agent builder opens on: the agents this person can edit, and a button
 * to make another. It used to open straight onto an empty "Create New Agent" form,
 * with the agents themselves behind the form's own dropdown.
 */
export default function AgentList({
  onOpen,
  onCreate,
}: {
  onOpen: (agentId: string) => void;
  onCreate: () => void;
}) {
  const localize = useLocalize();
  const permissionLevel = useAgentDefaultPermissionLevel();
  const { data: agents, isLoading } = useListAgentsQuery(
    { requiredPermission: permissionLevel },
    { select: (res) => res.data },
  );

  return (
    <div className="flex flex-1 flex-col gap-3 ps-3 pe-1 pt-2 pb-3">
      <Button
        type="button"
        variant="submit"
        className="w-full justify-center"
        onClick={onCreate}
        data-testid="agent-list-create"
      >
        <Plus className="me-1 h-4 w-4" aria-hidden="true" />
        {localize('com_ui_create_new_agent')}
      </Button>
      {isLoading && (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      )}
      {!isLoading && (agents?.length ?? 0) === 0 && (
        <p className="text-text-secondary px-1 py-6 text-center text-sm">
          {localize('com_agents_builder_empty')}
        </p>
      )}
      {!isLoading && (agents?.length ?? 0) > 0 && (
        <ul className="flex flex-col gap-1" aria-label={localize('com_ui_agents')}>
          {agents?.map((agent) => (
            <li key={agent.id}>
              <AgentRow agent={agent} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AgentRow({ agent, onOpen }: { agent: Agent; onOpen: (agentId: string) => void }) {
  const avatar = agent.avatar?.filepath;
  return (
    <button
      type="button"
      onClick={() => onOpen(agent.id)}
      className="hover:bg-surface-hover focus-visible:ring-ring-primary flex w-full items-center gap-3 rounded-lg px-2 py-2 text-start focus-visible:ring-2 focus-visible:outline-none"
    >
      {avatar ? (
        <img
          src={withAppBasePath(avatar)}
          alt=""
          className="h-8 w-8 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="bg-surface-tertiary text-text-secondary flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
          <Bot className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="text-text-primary block truncate text-sm font-medium">
          {agent.name || agent.id}
        </span>
        {agent.description && (
          <span className="text-text-secondary block truncate text-xs">{agent.description}</span>
        )}
      </span>
    </button>
  );
}
