import { memo, useCallback, useContext } from 'react';
import { useSetRecoilState } from 'recoil';
import { useQuery } from '@tanstack/react-query';
import { Constants } from 'librechat-data-provider';
import { ThemeContext, isDark } from '@librechat/client';
import type { CSSProperties } from 'react';
import ConversationStarters from './ConversationStarters';
import { useLocalize, useSubmitMessage } from '~/hooks';
import { useGetStartupConfig } from '~/data-provider';
import { useChatContext } from '~/Providers';
import { mainTextareaId } from '~/common';
import store from '~/store';

/**
 * rasoi: the deployment's suggested first messages, under the composer on the
 * welcome screen (`interface.rasoiStarters`, ROADMAP PLAT16 in rasoi-labs).
 *
 * rasoi.io answers from the person's own apps in the chat's space (the
 * context's `selected`, sent as `X-Space`; Just you since 6 December 2026), one per app, so the list says
 * which app each comes from with its monogram in the app's accent. `ask` sends
 * the text; `fill` puts it in the composer with its `___` selected, to type over.
 * If the request fails, the model spec's own `conversation_starters` are shown
 * instead; unset, nothing renders.
 */

export type RasoiStarter = {
  text: string;
  mode: 'ask' | 'fill';
  app: string;
  name: string;
  monogram: string;
  accent: string;
  accent_dark: string;
};

type Context = { selected?: string };

/** The gap a `fill` suggestion leaves for the person to finish. */
export const GAP = '___';
const HEX = /^#[0-9a-fA-F]{6}$/;
const STALE_MS = 60_000;

export function isSamePath(path?: string): path is string {
  return !!path && path.startsWith('/') && !path.startsWith('//') && !path.includes('\\');
}

async function getJson<T>(url: string, space?: string): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (space) {
    headers['X-Space'] = space;
  }
  const response = await fetch(url, { headers, credentials: 'same-origin' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

/** Selects the first gap in the composer once the text has landed in it, so typing
 *  replaces it. The composer fills on its next render; a few frames is plenty. */
export function selectGap(id = mainTextareaId, tries = 10) {
  const textarea = document.getElementById(id) as HTMLTextAreaElement | null;
  const at = textarea?.value.indexOf(GAP) ?? -1;
  if (textarea && at >= 0) {
    textarea.focus();
    textarea.setSelectionRange(at, at + GAP.length);
    return;
  }
  if (tries > 0) {
    requestAnimationFrame(() => selectGap(id, tries - 1));
  }
}

export function StarterList({
  starters,
  onSelect,
}: {
  starters: RasoiStarter[];
  onSelect: (starter: RasoiStarter) => void;
}) {
  const localize = useLocalize();
  const { theme } = useContext(ThemeContext);
  const dark = isDark(theme);
  if (starters.length === 0) {
    return null;
  }
  return (
    <ul
      aria-label={localize('com_rasoi_starters_label')}
      className="mx-auto mt-3 mb-6 flex w-full max-w-3xl flex-col gap-0.5 px-4 xl:max-w-4xl"
    >
      {starters.slice(0, Constants.MAX_CONVO_STARTERS).map((starter) => {
        // The app's own accent, light or dark, as rasoi.io sends it: a runtime value,
        // so inline, and only a #rrggbb ever reaches a style.
        const accent = dark ? starter.accent_dark : starter.accent;
        const style = (HEX.test(accent) ? { '--rasoi-accent': accent } : {}) as CSSProperties;
        return (
          <li key={`${starter.app}:${starter.text}`}>
            <button
              type="button"
              data-testid={`rasoi-starter-${starter.app}`}
              title={starter.name}
              onClick={() => onSelect(starter)}
              className="hover:bg-surface-hover focus-visible:ring-text-primary flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-start text-sm transition-colors focus-visible:ring-2 focus-visible:outline-hidden"
            >
              <span
                aria-hidden="true"
                style={style}
                className="bg-surface-tertiary text-1xs flex size-6 shrink-0 items-center justify-center rounded-md font-serif text-(--rasoi-accent,currentColor)"
              >
                {starter.monogram}
              </span>
              <span className="sr-only">{starter.name}: </span>
              <span className="text-text-primary line-clamp-2 min-w-0 flex-1">{starter.text}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function RasoiStarters() {
  const { data: startupConfig } = useGetStartupConfig();
  const { conversation } = useChatContext();
  const { submitMessage } = useSubmitMessage();
  const path = startupConfig?.interface?.rasoiStarters;
  const usage = startupConfig?.interface?.rasoiUsage;
  const url = isSamePath(path) ? path : null;
  const usageBase = isSamePath(usage) ? usage : null;
  const setPending = useSetRecoilState(
    store.pendingComposerTextByConvoId(conversation?.conversationId ?? Constants.NEW_CONVO),
  );

  // The same query the usage card makes, so its choice of space is shared and a
  // change there moves these with it.
  const context = useQuery<Context>({
    queryKey: ['rasoiUsage', 'context', usageBase],
    queryFn: () => getJson<Context>(`${usageBase}/context`),
    enabled: url != null && usageBase != null,
    staleTime: STALE_MS,
    retry: 1,
  });
  const space = context.data?.selected;
  const waitingForSpace = usageBase != null && context.isLoading;
  const starters = useQuery<{ starters: RasoiStarter[] }>({
    queryKey: ['rasoiStarters', url, space],
    queryFn: () => getJson(url as string, space),
    enabled: url != null && !waitingForSpace,
    staleTime: STALE_MS,
    retry: 1,
  });

  const onSelect = useCallback(
    (starter: RasoiStarter) => {
      if (starter.mode === 'fill') {
        setPending(starter.text);
        requestAnimationFrame(() => selectGap());
        return;
      }
      submitMessage({ text: starter.text });
    },
    [setPending, submitMessage],
  );

  if (url == null) {
    return null;
  }
  if (starters.isError) {
    return <ConversationStarters />;
  }
  return <StarterList starters={starters.data?.starters ?? []} onSelect={onSelect} />;
}

export default memo(RasoiStarters);
