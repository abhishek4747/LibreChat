import { memo, useRef, useState } from 'react';
import { useSetAtom } from 'jotai';
import { useSetRecoilState } from 'recoil';
import { Archive, Files, Keyboard } from 'lucide-react';
import { Button, GearIcon, TooltipAnchor } from '@librechat/client';
import { ArchivedChatsModal } from '~/components/Nav/SettingsTabs/General/ArchivedChatsModal';
import { filesDialogTriggerAtom, showFilesDialogAtom } from '~/store/filesDialog';
import useDirection, { inlineSide } from '~/hooks/Nav/useDirection';
import { settingsOpenAtom } from './Settings';
import RasoiUsage from './RasoiUsage';
import { useLocalize } from '~/hooks';
import store from '~/store';

/** Rasoi's account controls live in the platform shell; chat tools live here. */
function AccountSettings({ collapsed = false }: { collapsed?: boolean }) {
  const localize = useLocalize();
  const tooltipSide = inlineSide(useDirection(), 'end');
  const setShowSettings = useSetAtom(settingsOpenAtom);
  const setShowFiles = useSetAtom(showFilesDialogAtom);
  const setFilesDialogTrigger = useSetAtom(filesDialogTriggerAtom);
  const setShowShortcutsDialog = useSetRecoilState(store.showShortcutsDialog);
  const [showArchived, setShowArchived] = useState(false);
  const archiveRef = useRef<HTMLButtonElement>(null);
  const filesRef = useRef<HTMLButtonElement>(null);

  const actions = [
    {
      id: 'shortcuts',
      label: localize('com_shortcut_keyboard_shortcuts'),
      icon: Keyboard,
      onClick: () => setShowShortcutsDialog(true),
    },
    {
      id: 'archived-chats',
      label: localize('com_nav_archived_chats'),
      icon: Archive,
      ref: archiveRef,
      onClick: () => setShowArchived(true),
    },
    {
      id: 'files',
      label: localize('com_nav_my_files'),
      icon: Files,
      ref: filesRef,
      onClick: () => {
        setFilesDialogTrigger(filesRef);
        setShowFiles(true);
      },
    },
    {
      id: 'settings',
      label: localize('com_nav_settings'),
      icon: GearIcon,
      onClick: () => setShowSettings(true),
    },
  ];

  return (
    <>
      <nav aria-label={localize('com_nav_settings')} className="flex flex-col gap-1">
        {/* rasoi: the allowance (and, later, a key of one's own) behind this chat. */}
        <RasoiUsage collapsed={collapsed} />
        {actions.map((action) => {
          const button = (
            <Button
              key={action.id}
              ref={action.ref}
              variant="nav"
              size={collapsed ? 'icon' : 'default'}
              aria-label={action.label}
              data-testid={`nav-${action.id}`}
              className={collapsed ? 'h-9 w-9' : 'w-full justify-start'}
              onClick={action.onClick}
            >
              <action.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {!collapsed && <span>{action.label}</span>}
            </Button>
          );
          return collapsed ? (
            <TooltipAnchor
              key={action.id}
              side={tooltipSide}
              description={action.label}
              render={button}
            />
          ) : (
            button
          );
        })}
      </nav>
      {showArchived && (
        <ArchivedChatsModal
          open={showArchived}
          onOpenChange={setShowArchived}
          triggerRef={archiveRef}
        />
      )}
    </>
  );
}

export default memo(AccountSettings);
