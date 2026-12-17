import { useActiveOrg } from '@monorepo/ba-platform';
import { UserOrganizationPermissions } from '@monorepo/ba-platform/permissions';
import { Navbar } from '@monorepo/react/betterangels-admin';
import { Alert, AppDrawer } from '@monorepo/react/components';
import { mergeCss } from '@monorepo/react/shared';
import { ReactElement } from 'react';
import { Outlet } from 'react-router';
import { AppSidebar } from './AppSidebar';

type IProps = {
  className?: string;
};

export function AppLayout(props: IProps): ReactElement {
  const { className = '' } = props;
  const { activeOrg, organizations, setActiveOrgId, hasPermission } =
    useActiveOrg();

  const parentCss = ['flex', 'flex-row', 'h-screen', className];

  // The active org lands one commit after the org list; wait rather than flash
  // the unauthorized message for a permitted user.
  if (!activeOrg && organizations.length > 0) return <></>;

  const hasPortalAccess = hasPermission(
    UserOrganizationPermissions.AccessOrgPortal,
  );
  const portalAccessOrg = organizations.find((org) =>
    org.permissions.includes(UserOrganizationPermissions.AccessOrgPortal),
  );

  return (
    <div className={mergeCss(parentCss)}>
      <AppSidebar />
      <div className="flex flex-col flex-1">
        <Navbar />

        <div className="flex-1 bg-white overflow-auto px-5 sm:px-20 py-8">
          {hasPortalAccess ? (
            <Outlet />
          ) : portalAccessOrg ? (
            <div className="flex flex-col items-center justify-center h-full text-neutral-55 gap-3">
              <p>
                This organization does not have access to the management portal.
              </p>
              <button
                type="button"
                className="text-primary-60 font-semibold underline cursor-pointer"
                onClick={() => setActiveOrgId(portalAccessOrg.id)}
              >
                Switch to {portalAccessOrg.name}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-neutral-55">
              <p>
                You do not have access to the organization management portal.
              </p>
            </div>
          )}
        </div>
      </div>
      <AppDrawer />
      <Alert />
    </div>
  );
}
