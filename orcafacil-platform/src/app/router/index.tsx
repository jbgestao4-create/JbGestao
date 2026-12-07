import { useLayoutEffect } from 'react'
import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router-dom'
import { RouteErrorBoundary } from './RouteErrorBoundary'
import { CookieConsentBanner } from '@modules/legal/components/CookieConsentBanner'
import { CookiePreferencesModal } from '@modules/legal/components/CookiePreferencesModal'
import { ProtectedRoute } from './ProtectedRoute'
import { RequireModule } from './RequireModule'
import { RequireDashboardModule } from './RequireDashboardModule'
import { RequireOwner } from './RequireOwner'
import { RequireFeedbackOwner } from './RequireFeedbackOwner'
import {
  CustomerFormPage,
  CustomersHomePage,
  CustomersListPage,
  DashboardPage,
  ForgotPasswordPage,
  ResetPasswordPage,
  InventoryFormPage,
  InventoryHomePage,
  InventoryListPage,
  InventoryMovementsPage,
  LoginPage,
  ModulesPage,
  OrganizationSettingsPage,
  ProfilePage,
  QuoteFormPage,
  QuotesListPage,

  SaleFormPage,
  SalesHomePage,
  PdvTerminalPage,
  ReportsPage,
  SalesInvoicesPage,
  SalesListPage,
  SupplierFormPage,
  SuppliersHomePage,
  SuppliersListPage,
  ServicesListPage,
  ServiceFormPage,
  ServiceOrdersListPage,
  ServiceOrderFormPage,
  CustomerQuotesPortalPage,
  CashManagementPage,
  CompanyManagementPage,
  SuggestionsAdminPage,
  MigrationHubPage,
  AgendaPage,
  AnnouncementsAdminPage,
  DeveloperSettingsPage,
  SystemSettingsAdminPage,
  SystemNotificationsAdminPage,
  SystemUpdatesAdminPage,
  PrivacyPolicyPage,
  TermsOfUsePage,
  PrivacyPolicyLegalPage,
  CookiePolicyPage,
  DpaPage,
  PresentationPage,
  RegisterCompanyPublicPage,
  SiteAccessAnalyticsPage,
  PixPaymentCheckoutPage,
  PlanTermsAdminPage,
  AuditLogsPage,
  MarketplacePage,
  MarketplaceAdminPage,
  MarketplaceCheckoutPage,
  MarketplaceCustomerOrdersPage,
} from './lazy-pages'

function RootRoute() {
  const location = useLocation()

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [location.pathname, location.search])

  return (
    <>
      <Outlet />
      <CookieConsentBanner />
      <CookiePreferencesModal />
    </>
  )
}

export const router = createBrowserRouter([
  {
    element: <RootRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      // Tela principal pública de apresentação e landing page oficial
      {
        path: '/',
        element: <PresentationPage />,
      },
      {
        path: '/apresentacao',
        element: <PresentationPage />,
      },
  {
    path: '/planos',
    element: <PresentationPage />,
  },
  {
    path: '/modulos',
    element: <PresentationPage />,
  },
  {
    path: '/site',
    element: <PresentationPage />,
  },
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/legal/termos-de-uso',
    element: <TermsOfUsePage />,
  },
  {
    path: '/legal/privacidade',
    element: <PrivacyPolicyLegalPage />,
  },
  {
    path: '/legal/cookies',
    element: <CookiePolicyPage />,
  },
  {
    path: '/legal/dpa',
    element: <DpaPage />,
  },
  {
    path: '/privacy',
    element: <Navigate to="/legal/privacidade" replace />,
  },
  {
    path: '/politica-de-privacidade',
    element: <PrivacyPolicyPage />,
  },
  {
    path: '/terms',
    element: <Navigate to="/legal/termos-de-uso" replace />,
  },
  {
    path: '/cadastrar-empresa',
    element: <RegisterCompanyPublicPage />,
  },
  {
    path: '/register',
    element: <RegisterCompanyPublicPage />,
  },
  {
    path: '/forgot-password',
    element: <ForgotPasswordPage />,
  },
  {
    path: '/reset-password',
    element: <ResetPasswordPage />,
  },

  // Portal Seguro de Orçamentos do Cliente (Acesso por Token único e validação de CPF)
  {
    path: '/portal/orcamentos/:token',
    element: <CustomerQuotesPortalPage />,
  },

  // Loja Virtual Pública do Marketplace Integrado ao Direct Gest
  {
    path: '/marketplace',
    element: <MarketplacePage />,
  },
  {
    path: '/marketplace/checkout',
    element: <MarketplaceCheckoutPage />,
  },
  {
    path: '/marketplace/orders',
    element: <MarketplaceCustomerOrdersPage />,
  },
  {
    path: '/marketplace/minhas-compras',
    element: <MarketplaceCustomerOrdersPage />,
  },
  {
    path: '/marketplace/orcamentos',
    element: <MarketplaceCustomerOrdersPage />,
  },

  // Gestão de Empresas Cadastradas (Exclusivo para Proprietário)
  {
    path: '/admin/companies',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <CompanyManagementPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/settings/companies',
    element: <Navigate to="/admin/companies" replace />,
  },
  {
    path: '/admin/announcements',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <AnnouncementsAdminPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/terms',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <PlanTermsAdminPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/acceptance-audit',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <PlanTermsAdminPage initialTab="acceptance-audit" />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/audit-logs',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <AuditLogsPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/developer-settings/terms',
    element: <Navigate to="/admin/companies?tab=terms" replace />,
  },
  {
    path: '/admin/developer-settings',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <DeveloperSettingsPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/site-access',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <SiteAccessAnalyticsPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/developer-settings',
    element: <Navigate to="/admin/developer-settings" replace />,
  },
  {
    path: '/admin/system-settings',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <SystemSettingsAdminPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/system-settings',
    element: <Navigate to="/admin/system-settings" replace />,
  },
  {
    path: '/admin/system-notifications',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <SystemNotificationsAdminPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/system-notifications',
    element: <Navigate to="/admin/system-notifications" replace />,
  },
  {
    path: '/admin/system-updates',
    element: (
      <ProtectedRoute>
        <RequireOwner>
          <SystemUpdatesAdminPage />
        </RequireOwner>
      </ProtectedRoute>
    ),
  },
  {
    path: '/system-updates',
    element: <Navigate to="/admin/system-updates" replace />,
  },
  {
    path: '/admin/contracts',
    element: <Navigate to="/admin/companies?tab=contracts" replace />,
  },
  {
    path: '/contracts',
    element: <Navigate to="/admin/companies?tab=contracts" replace />,
  },
  {
    path: '/suggestions',
    element: (
      <ProtectedRoute>
        <RequireFeedbackOwner>
          <SuggestionsAdminPage />
        </RequireFeedbackOwner>
      </ProtectedRoute>
    ),
  },

  // Rotas autenticadas protegidas
  {
    path: '/dashboard',
    element: (
      <ProtectedRoute>
        <DashboardPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/modules',
    element: (
      <ProtectedRoute>
        <ModulesPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/profile',
    element: (
      <ProtectedRoute>
        <ProfilePage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/settings/organization',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-07">
          <OrganizationSettingsPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/settings/customization',
    element: <Navigate to="/settings/organization?tab=customization" replace />,
  },
  {
    path: '/settings/theme',
    element: <Navigate to="/settings/organization?tab=customization" replace />,
  },
  {
    path: '/settings/privacy',
    element: <Navigate to="/settings/organization?tab=privacy" replace />,
  },
  {
    path: '/checkout',
    element: (
      <ProtectedRoute>
        <PixPaymentCheckoutPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/pagamento-pix',
    element: <Navigate to="/checkout" replace />,
  },

  // Rotas do módulo Direct Gest — Sistema de Gestão (protegidas por autenticação e concessão de módulo)
  {
    path: '/sales/pdv',
    element: <Navigate to="/orcafacil/sales/pdv" replace />,
  },
  {
    path: '/pdv',
    element: <Navigate to="/orcafacil/sales/pdv" replace />,
  },
  {
    path: '/orcafacil/sales/pdv',
    element: (
      <ProtectedRoute hideLayout>
        <RequireDashboardModule moduleCode="MOD-01" subFeatureCode="MOD-01_PDV">
          <RequireModule moduleCode="orcafacil">
            <PdvTerminalPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/sales',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-01">
          <RequireModule moduleCode="orcafacil">
            <SalesHomePage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/sales/new',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-01" subFeatureCode="MOD-01_QUICK_SALE">
          <RequireModule moduleCode="orcafacil">
            <SaleFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/sales/search',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-01" subFeatureCode="MOD-01_SEARCH">
          <RequireModule moduleCode="orcafacil">
            <SalesListPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/sales/invoices',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-01" subFeatureCode="MOD-01_INVOICES">
          <RequireModule moduleCode="orcafacil">
            <SalesInvoicesPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/reports',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-08">
          <RequireModule moduleCode="orcafacil">
            <ReportsPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/reports',
    element: <Navigate to="/orcafacil/reports" replace />,
  },
  {
    path: '/orcafacil/suppliers',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-06">
          <RequireModule moduleCode="orcafacil">
            <SuppliersHomePage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/suppliers/search',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-06" subFeatureCode="MOD-06_SEARCH">
          <RequireModule moduleCode="orcafacil">
            <SuppliersListPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/suppliers/new',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-06" subFeatureCode="MOD-06_CREATE">
          <RequireModule moduleCode="orcafacil">
            <SupplierFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/suppliers/:supplierId/edit',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-06">
          <RequireModule moduleCode="orcafacil">
            <SupplierFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/inventory',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-02">
          <RequireModule moduleCode="orcafacil">
            <InventoryHomePage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/inventory/search',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-02" subFeatureCode="MOD-02_SEARCH">
          <RequireModule moduleCode="orcafacil">
            <InventoryListPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/inventory/new',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-02" subFeatureCode="MOD-02_CREATE">
          <RequireModule moduleCode="orcafacil">
            <InventoryFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/inventory/:inventoryItemId/edit',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-02">
          <RequireModule moduleCode="orcafacil">
            <InventoryFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/inventory/movements',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-02" subFeatureCode="MOD-02_MOVEMENTS">
          <RequireModule moduleCode="orcafacil">
            <InventoryMovementsPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/inventory/:inventoryItemId/movements',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-02" subFeatureCode="MOD-02_MOVEMENTS">
          <RequireModule moduleCode="orcafacil">
            <InventoryMovementsPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/marketplace',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-13" subFeatureCode="MOD-13_ORDERS">
          <RequireModule moduleCode="orcafacil">
            <MarketplaceAdminPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/quotes',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-04">
          <RequireModule moduleCode="orcafacil">
            <QuotesListPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/quotes/new',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-04" subFeatureCode="MOD-04_CREATE">
          <RequireModule moduleCode="orcafacil">
            <QuoteFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/quotes/:quoteId/edit',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-04">
          <RequireModule moduleCode="orcafacil">
            <QuoteFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/customers',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-03">
          <RequireModule moduleCode="orcafacil">
            <CustomersHomePage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/customers/search',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-03" subFeatureCode="MOD-03_SEARCH">
          <RequireModule moduleCode="orcafacil">
            <CustomersListPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/customers/new',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-03" subFeatureCode="MOD-03_CREATE">
          <RequireModule moduleCode="orcafacil">
            <CustomerFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/customers/:customerId/edit',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-03">
          <RequireModule moduleCode="orcafacil">
            <CustomerFormPage />
          </RequireModule>
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },

  // Módulo de Cadastro e Gestão de Serviços (MOD-09)
  {
    path: '/services',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-09">
          <ServicesListPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/services',
    element: <Navigate to="/services" replace />,
  },
  {
    path: '/services/new',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-09" subFeatureCode="MOD-09_CREATE">
          <ServiceFormPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/services/:id/edit',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-09">
          <ServiceFormPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },

  // Módulo de Ordem de Serviço (MOD-10)
  {
    path: '/service-orders',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-10">
          <ServiceOrdersListPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/service-orders',
    element: <Navigate to="/service-orders" replace />,
  },
  {
    path: '/service-orders/new',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-10" subFeatureCode="MOD-10_CREATE">
          <ServiceOrderFormPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/service-orders/:id/edit',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-10">
          <ServiceOrderFormPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },

  // Módulo de Gerenciamento de Caixa (MOD-05)
  {
    path: '/cash',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-05">
          <CashManagementPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },
  {
    path: '/orcafacil/cash',
    element: <Navigate to="/cash" replace />,
  },

  // Módulo de Migração de Dados (MOD-11)
  {
    path: '/migration',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-11">
          <MigrationHubPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },

  // Módulo de Agenda & Compromissos (MOD-12)
  {
    path: '/agenda',
    element: (
      <ProtectedRoute>
        <RequireDashboardModule moduleCode="MOD-12">
          <AgendaPage />
        </RequireDashboardModule>
      </ProtectedRoute>
    ),
  },

  // Link personalizado da loja pública (ex.: directgest.vercel.app/nome-da-loja)
  {
    path: '/:storeSlug',
    element: <MarketplacePage />,
  },

  // Redirecionamento padrão para rotas não encontradas
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
    ],
  },
])
