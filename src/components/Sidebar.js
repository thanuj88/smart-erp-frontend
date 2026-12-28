import React from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLayout } from '../contexts/LayoutContext';
import { usePosSaleGuard } from '../contexts/PosSaleGuardContext';
import { useTranslation } from 'react-i18next';
import { PERMISSIONS } from '../services';

const Sidebar = () => {
  const { hasPermission, hasModule, hasFeature, term, isSuperAdmin, canManagePlatform, isTeller, canViewDashboard, isAdmin } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();
  const { sidebarCollapsed, mobileMenuOpen, closeMobileMenu } = useLayout();
  const { requestNavigation } = usePosSaleGuard();

  const isActive = (path) => location.pathname === path;

  const NavItem = ({ to, icon, label }) => (
    <RouterLink
      to={to}
      className={`nav-link ${isActive(to) ? 'active' : ''}`}
      title={label}
      aria-label={label}
      onClick={(e) => {
        closeMobileMenu();
        if (!requestNavigation(to)) e.preventDefault();
      }}
    >
      <i className={`bi ${icon}`}></i>
      <span>{label}</span>
    </RouterLink>
  );

  const showInventory =
    hasPermission(PERMISSIONS.INVENTORY_MANAGE) ||
    hasPermission(PERMISSIONS.INVENTORY_VIEW);
  const showCategories = hasPermission(PERMISSIONS.INVENTORY_MANAGE);
  const showReports = hasPermission(PERMISSIONS.REPORTS_VIEW);
  const showExpenses = isTeller || showReports || isAdmin;
  const showUsers =
    hasPermission(PERMISSIONS.USERS_MANAGE) || hasPermission(PERMISSIONS.USERS_VIEW);
  const showActivityLog = hasPermission(PERMISSIONS.USERS_MANAGE);
  const showCustomers =
    hasPermission(PERMISSIONS.REPORTS_VIEW) ||
    hasPermission(PERMISSIONS.USERS_VIEW) ||
    hasPermission(PERMISSIONS.USERS_MANAGE);
  const showSettings = hasPermission(PERMISSIONS.SETTINGS_MANAGE);
  const showPos = (hasPermission(PERMISSIONS.SALES_CREATE) || isTeller) && (hasModule('retailPos') || hasModule('sessions'));
  const inventoryOn = hasModule('inventory');
  const bookingsOn = hasModule('bookings');
  const promotionsOn = hasModule('promotions') && hasFeature('promotions');
  const installmentsOn = hasModule('installments');
  const installmentSalesOn = installmentsOn && hasFeature('installments');
  const expensesOn = hasFeature('expenses');
  const activityLogOn = hasFeature('activityLog');
  const eventBookingsOn = hasFeature('eventBookings');
  // Installment directory (pending, overdue, plans): tellers work it daily, so sales:create is included.
  const showInstallmentPayments = showPos || showCustomers;

  const SidebarSection = ({ title, children }) => {
    const items = React.Children.toArray(children).filter(Boolean);
    if (items.length === 0) return null;
    return (
      <>
        <div className="sidebar-section-label">{title}</div>
        {items}
      </>
    );
  };

  if (isSuperAdmin) {
    return (
      <aside className={`sidebar${sidebarCollapsed ? ' collapsed' : ''}${mobileMenuOpen ? ' mobile-open' : ''}`}>
        <nav className="sidebar-nav">
          <div className="sidebar-section-label">Platform</div>
          {canManagePlatform && (
            <NavItem to="/platform/roles" icon="bi-shield-lock" label="Roles & Capabilities" />
          )}
        </nav>
      </aside>
    );
  }

  return (
    <aside className={`sidebar${sidebarCollapsed ? ' collapsed' : ''}${mobileMenuOpen ? ' mobile-open' : ''}`}>
      <nav className="sidebar-nav">
        {bookingsOn && (showPos || showCategories || isAdmin) && (
          <SidebarSection title={t('sidebarFrontDesk')}>
            <NavItem to="/check-in" icon="bi-person-check" label={t('checkInBoard')} />
            {eventBookingsOn && (
              <NavItem to="/bookings" icon="bi-calendar-week" label={t('bookings')} />
            )}
          </SidebarSection>
        )}

        {!isAdmin && canViewDashboard && (
          <SidebarSection title={t('sidebarPrimary') || 'Primary'}>
            <NavItem to="/" icon="bi-grid" label={t('dashboard')} />
          </SidebarSection>
        )}

        <SidebarSection title={t('sidebarCatalog') || 'Catalog'}>
          {inventoryOn && showInventory && (
            <NavItem to="/inventory" icon="bi-box-seam" label={t('items') || 'Items'} />
          )}
          {inventoryOn && showCategories && (
            <NavItem to="/categories" icon="bi-tags" label={t('categories')} />
          )}
          {bookingsOn && showCategories && (
            <NavItem to="/resources" icon="bi-grid-3x3-gap" label={term('resources')} />
          )}
          {bookingsOn && showCategories && (
            <NavItem to="/packages" icon="bi-clock" label={t('packages')} />
          )}
          {promotionsOn && showCategories && (
            <NavItem to="/promotions" icon="bi-megaphone" label={t('promotions')} />
          )}
        </SidebarSection>

        <SidebarSection title={t('sidebarReporting') || 'Reporting'}>
          {showReports && (
            <>
              <NavItem to="/sales-report" icon="bi-graph-up" label={t('salesReport')} />
              <NavItem to="/discounts" icon="bi-percent" label={t('discountsReport')} />
              <NavItem to="/refunds" icon="bi-arrow-counterclockwise" label={t('refundsReport')} />
            </>
          )}
          {showExpenses && expensesOn && (
            <NavItem to="/expenses" icon="bi-wallet2" label={t('expenses')} />
          )}
        </SidebarSection>

        {installmentsOn && (
        <SidebarSection title={t('sidebarInstallments') || 'Installments'}>
          {showInstallmentPayments && (
            <NavItem to="/installment-payments" icon="bi-credit-card" label={t('installmentPayments')} />
          )}
          {isAdmin && installmentSalesOn && (
            <NavItem to="/installment-plans" icon="bi-percent" label={t('interestRateSettings')} />
          )}
        </SidebarSection>
        )}

        <SidebarSection title={t('sidebarAdministration') || 'Administration'}>
          {showCustomers && <NavItem to="/customers" icon="bi-person-vcard" label={term('customers')} />}
          {showUsers && <NavItem to="/users" icon="bi-people" label={t('users')} />}
          {showActivityLog && activityLogOn && <NavItem to="/activity-log" icon="bi-journal-text" label={t('activityLog')} />}
          {showSettings && <NavItem to="/settings" icon="bi-gear" label={t('settings')} />}
        </SidebarSection>
      </nav>
    </aside>
  );
};

export default Sidebar;
