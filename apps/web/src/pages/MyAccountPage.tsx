import { useSearchParams } from 'react-router-dom';
import { EzTabs, ezTabId, ezTabPanelId } from '../components/ds';
import { ApiTokensTab } from '../components/my-account/ApiTokensTab';
import { ProfileTab } from '../components/my-account/ProfileTab';
import { SecurityTab } from '../components/my-account/SecurityTab';
import { TwoFactorSection } from '../components/TwoFactorSection';

type Tab = 'profile' | 'security' | 'tokens';
const TAB_IDS: readonly Tab[] = ['profile', 'security', 'tokens'];
const ACCOUNT_TABS_ID = 'my-account';

/**
 * Mirrors the Tiflux reference UI (accessed 2026-09-30): "Minha conta"
 * opens a tabbed page — a "Perfil" tab for profile fields (name,
 * email, ...) and a "Segurança" tab holding the change-password form.
 * Only name/email are implemented here; photo/phone/language etc. from
 * the reference are out of scope for now.
 *
 * "Tokens de API" is Aponta-specific (no Tiflux equivalent): lets ANY
 * role mint a personal Bearer token (scoped to their own current
 * role/organization, enforced server-side) to drive the REST API from
 * outside the browser — e.g. the apps/mcp MCP server for LLM clients.
 */
export function MyAccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const tab: Tab = TAB_IDS.find((id) => id === requested) ?? 'profile';

  const tabs = [
    { id: 'profile', label: 'Perfil' },
    { id: 'security', label: 'Segurança' },
    { id: 'tokens', label: 'Tokens de API' },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <h1 className="text-2xl font-bold text-gray-900">Minha Conta</h1>

      <EzTabs
        tabs={tabs}
        activeTab={tab}
        idPrefix={ACCOUNT_TABS_ID}
        onChange={(id) =>
          setSearchParams({ tab: String(id) }, { replace: true })
        }
      />

      <div
        role="tabpanel"
        id={ezTabPanelId(ACCOUNT_TABS_ID, tab)}
        aria-labelledby={ezTabId(ACCOUNT_TABS_ID, tab)}
        className="pt-2"
      >
        {tab === 'profile' && <ProfileTab />}
        {tab === 'security' && (
          <div className="space-y-6">
            <SecurityTab />
            <TwoFactorSection />
          </div>
        )}
        {tab === 'tokens' && <ApiTokensTab />}
      </div>
    </div>
  );
}

export default MyAccountPage;
