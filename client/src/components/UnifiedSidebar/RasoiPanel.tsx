import { memo } from 'react';
import { useGetStartupConfig } from '~/data-provider';
import { useLocalize } from '~/hooks';

/** The platform owns authentication, quotas and source-app history access. */
const RasoiPanel = memo(function RasoiPanel() {
  const { data: config } = useGetStartupConfig();
  const localize = useLocalize();
  const path = config?.interface?.rasoiPanel;
  // A protocol-relative URL is not a same-origin path.
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    return null;
  }
  return (
    <iframe
      src={path}
      title={localize('com_ui_rasoi_allowance')}
      className="h-72 w-full shrink-0 border-0"
      loading="lazy"
      referrerPolicy="same-origin"
    />
  );
});

export default RasoiPanel;
