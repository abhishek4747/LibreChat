import { memo, useRef } from 'react';
import * as Ariakit from '@ariakit/react';
import { ContextGauge as Gauge } from '@librechat/chat/components';
import { ArrowRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button, Progress, Skeleton, TooltipAnchor } from '@librechat/client';
import useDirection, { inlineSide } from '~/hooks/Nav/useDirection';
import { useGetStartupConfig } from '~/data-provider';
import { useLocalize } from '~/hooks';
import { cn } from '~/utils';

/**
 * rasoi: how much of this week's allowance is left.
 *
 * rasoi.io keeps one weekly allowance per person, spent by everything they ask
 * for in Just you and in every family — there is no family allowance, so there
 * is no source to choose (6 December 2026). `interface.rasoiUsage` names the
 * same-origin prefix of its JSON (`/api/ai`). The rail shows a ring, the way
 * the composer shows context, and the card behind it is the reading and two
 * links. Unset, nothing renders.
 */

type Context = {
  configured: boolean;
  pages?: { usage?: string; projects?: string; requests?: string };
};
type Usage = {
  percent: number;
  used: number;
  reserved: number;
  limit: number;
  resets_at: string;
  timezone: string;
  credits_per_usd?: number;
};

/**
 * The ledger counts micro-USD; how many credits a dollar is belongs to the
 * runtime, which says so on every usage answer (`credits_per_usd`). This is
 * only for an answer from before it did. The ratio itself is never shown.
 */
const CREDITS_PER_USD = 1000;
const REFRESH_MS = 60_000;

function isSamePath(path?: string): path is string {
  return !!path && path.startsWith('/') && !path.startsWith('//') && !path.includes('\\');
}

async function call<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data && typeof data.detail === 'string' ? data.detail : '';
    throw new Error(detail || `HTTP ${response.status}`);
  }
  return data as T;
}

function useRasoiUsage(base: string | null) {
  const context = useQuery<Context>({
    queryKey: ['rasoiUsage', 'context', base],
    queryFn: () => call<Context>(`${base}/context`),
    enabled: base != null,
    staleTime: REFRESH_MS,
    retry: 1,
  });
  const usage = useQuery<Usage>({
    queryKey: ['rasoiUsage', 'usage', base],
    queryFn: () => call<Usage>(`${base}/usage`),
    enabled: base != null && context.data?.configured === true,
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  });
  return { context, usage };
}

function tone(percent: number) {
  if (percent > 90) {
    return { variant: 'error' as const, text: 'text-text-destructive' };
  }
  if (percent > 75) {
    return { variant: 'warning' as const, text: 'text-text-warning' };
  }
  return { variant: 'default' as const, text: 'text-text-secondary' };
}

function formatCredits(value: number, perUsd?: number, locale?: string) {
  return Math.ceil((value * (perUsd || CREDITS_PER_USD)) / 1_000_000).toLocaleString(locale);
}

const rowClass =
  'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-start text-sm transition-colors';

function Reading({ usage }: { usage: ReturnType<typeof useRasoiUsage>['usage'] }) {
  const localize = useLocalize();
  if (usage.isLoading) {
    return (
      <div className="grid gap-2 px-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-2 w-full rounded-full" />
        <Skeleton className="h-3 w-32" />
      </div>
    );
  }
  if (usage.isError || !usage.data) {
    return (
      <p className="text-text-destructive px-2 text-xs" role="alert">
        {usage.error instanceof Error && usage.error.message
          ? usage.error.message
          : localize('com_rasoi_usage_error')}
      </p>
    );
  }
  const data = usage.data;
  const percent = Math.max(0, Math.min(100, Math.round(data.percent)));
  const { variant, text } = tone(percent);
  const resets = new Date(data.resets_at).toLocaleString(undefined, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: data.timezone,
  });
  return (
    <section
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-2"
      data-testid="rasoi-usage-reading"
    >
      <h3 className="text-text-primary text-sm font-medium">
        {localize('com_rasoi_usage_weekly')}
      </h3>
      <span className={cn('justify-self-end text-xs font-medium whitespace-nowrap', text)}>
        {localize('com_ui_balance_used', { 0: String(percent) })}
      </span>
      <Progress
        value={percent}
        variant={variant}
        aria-label={localize('com_ui_balance_used_label')}
        className="col-span-2 h-1.5"
      />
      <span className="text-text-secondary min-w-0 truncate text-xs" title={data.timezone}>
        {localize('com_rasoi_usage_resets', { 0: resets })}
      </span>
      <span className="text-text-secondary justify-self-end text-xs whitespace-nowrap">
        {localize('com_rasoi_usage_credits', {
          0: formatCredits(data.used, data.credits_per_usd),
          1: formatCredits(data.limit, data.credits_per_usd),
        })}
      </span>
      {data.reserved > 0 && (
        <span className="text-text-tertiary col-span-2 text-xs">
          {localize('com_rasoi_usage_pending', {
            0: formatCredits(data.reserved, data.credits_per_usd),
          })}
        </span>
      )}
    </section>
  );
}

function Card({ query }: { query: ReturnType<typeof useRasoiUsage> }) {
  const localize = useLocalize();
  const { context, usage } = query;

  if (context.isLoading) {
    return (
      <div className="grid gap-2 p-1">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-2 w-full rounded-full" />
      </div>
    );
  }
  if (context.isError || !context.data) {
    return (
      <p className="text-text-destructive p-1 text-xs" role="alert">
        {localize('com_rasoi_usage_error')}
      </p>
    );
  }
  const data = context.data;
  const usagePath = data.pages?.usage;
  const usagePage = isSamePath(usagePath) ? usagePath : null;
  // Every request the person made, in every space. `projects` is where an
  // older rasoi.io names it.
  const requestsPath = data.pages?.requests ?? data.pages?.projects;
  const requestsPage = isSamePath(requestsPath) ? requestsPath : null;

  return (
    <div className="flex flex-col gap-2" data-testid="rasoi-usage-card">
      {data.configured ? (
        <Reading usage={usage} />
      ) : (
        <p className="text-text-secondary px-2 text-xs">{localize('com_rasoi_usage_off')}</p>
      )}
      {(usagePage || requestsPage) && (
        <>
          <div className="border-border-light border-t" role="separator" />
          <div className="flex flex-col">
            {usagePage && (
              <a
                href={usagePage}
                target="_top"
                className={cn(rowClass, 'text-text-primary hover:bg-surface-hover justify-between')}
              >
                {localize('com_rasoi_usage_manage')}
                <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </a>
            )}
            {requestsPage && (
              <a
                href={requestsPage}
                target="_top"
                className={cn(rowClass, 'text-text-primary hover:bg-surface-hover justify-between')}
              >
                {localize('com_rasoi_usage_requests')}
                <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function RasoiUsage({ collapsed = false }: { collapsed?: boolean }) {
  const localize = useLocalize();
  const direction = useDirection();
  const { data: config } = useGetStartupConfig();
  const path = config?.interface?.rasoiUsage;
  const base = isSamePath(path) ? path.replace(/\/+$/, '') : null;
  const query = useRasoiUsage(base);
  const popover = Ariakit.usePopoverStore({
    placement: collapsed ? `${inlineSide(direction, 'end')}-end` : 'top-start',
  });
  const triggerRef = useRef<HTMLButtonElement>(null);

  if (base == null) {
    return null;
  }

  const percent = query.usage.data
    ? Math.max(0, Math.min(100, Math.round(query.usage.data.percent)))
    : 0;
  const known = query.usage.data != null;
  const label = known
    ? localize('com_rasoi_usage_label', { 0: String(percent) })
    : localize('com_rasoi_usage');

  const button = (
    <Ariakit.PopoverDisclosure
      ref={triggerRef}
      store={popover}
      data-testid="nav-rasoi-usage"
      aria-label={label}
      render={
        <Button
          variant="nav"
          size={collapsed ? 'icon' : 'default'}
          className={collapsed ? 'h-9 w-9' : 'w-full justify-start'}
        />
      }
    >
      <span className="flex size-5 shrink-0 items-center justify-center">
        <Gauge percent={percent} indeterminate={!known} />
      </span>
      {!collapsed && (
        <span className="flex flex-1 justify-between gap-2">
          <span>{localize('com_rasoi_usage')}</span>
          {known && <span className="text-text-secondary">{percent}%</span>}
        </span>
      )}
    </Ariakit.PopoverDisclosure>
  );

  return (
    <>
      {collapsed ? (
        <TooltipAnchor side={inlineSide(direction, 'end')} description={label} render={button} />
      ) : (
        button
      )}
      <Ariakit.Popover
        store={popover}
        gutter={8}
        portal
        unmountOnHide
        finalFocus={triggerRef}
        aria-label={localize('com_rasoi_usage')}
        className={cn(
          'border-border-medium bg-surface-secondary text-text-primary rounded-theme-menu-panel z-[200] max-h-[calc(100dvh-1rem)] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain border p-2 shadow-lg focus:outline-hidden',
          'scale-95 opacity-0 transition duration-150 ease-out motion-reduce:transition-none',
          'data-[enter]:scale-100 data-[enter]:opacity-100',
          'data-[leave]:scale-95 data-[leave]:opacity-0',
        )}
      >
        <Card query={query} />
      </Ariakit.Popover>
    </>
  );
}

export default memo(RasoiUsage);
