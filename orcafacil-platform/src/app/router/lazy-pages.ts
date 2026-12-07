import { lazy } from 'react'

export const LoginPage = lazy(() =>
  import('@modules/auth/pages/LoginPage').then((module) => ({ default: module.LoginPage })),
)
export const PresentationPage = lazy(() =>
  import('@modules/auth/pages/PresentationPage').then((module) => ({
    default: module.PresentationPage,
  })),
)
export const RegisterCompanyPublicPage = lazy(() =>
  import('@modules/auth/pages/RegisterCompanyPublicPage').then((module) => ({
    default: module.RegisterCompanyPublicPage,
  })),
)
export const ForgotPasswordPage = lazy(() =>
  import('@modules/auth/pages/ForgotPasswordPage').then((module) => ({
    default: module.ForgotPasswordPage,
  })),
)
export const ResetPasswordPage = lazy(() =>
  import('@modules/auth/pages/ResetPasswordPage').then((module) => ({
    default: module.ResetPasswordPage,
  })),
)
export const ProfilePage = lazy(() =>
  import('@modules/auth/pages/ProfilePage').then((module) => ({ default: module.ProfilePage })),
)
export const DashboardPage = lazy(() =>
  import('@modules/dashboard/pages/DashboardPage').then((module) => ({
    default: module.DashboardPage,
  })),
)
export const ModulesPage = lazy(() =>
  import('@modules/access-control/pages/ModulesPage').then((module) => ({
    default: module.ModulesPage,
  })),
)
export const OrganizationSettingsPage = lazy(() =>
  import('@modules/organizations/pages/OrganizationSettingsPage').then((module) => ({
    default: module.OrganizationSettingsPage,
  })),
)
export const QuotesListPage = lazy(() =>
  import('@modules/orcafacil/pages/QuotesListPage').then((module) => ({
    default: module.QuotesListPage,
  })),
)
export const QuoteFormPage = lazy(() =>
  import('@modules/orcafacil/pages/QuoteFormPage').then((module) => ({
    default: module.QuoteFormPage,
  })),
)
export const CustomerQuotesPortalPage = lazy(() =>
  import('@modules/orcafacil/pages/CustomerQuotesPortalPage').then((module) => ({
    default: module.CustomerQuotesPortalPage,
  })),
)
export const MarketplacePage = lazy(() =>
  import('@modules/marketplace/pages/MarketplacePage').then((module) => ({
    default: module.MarketplacePage,
  })),
)
export const MarketplaceAdminPage = lazy(() =>
  import('@modules/marketplace/pages/MarketplaceAdminPage').then((module) => ({
    default: module.MarketplaceAdminPage,
  })),
)
export const MarketplaceCheckoutPage = lazy(() =>
  import('@modules/marketplace/pages/MarketplaceCheckoutPage').then((module) => ({
    default: module.MarketplaceCheckoutPage,
  })),
)
export const MarketplaceCustomerOrdersPage = lazy(() =>
  import('@modules/marketplace/pages/MarketplaceCustomerOrdersPage').then((module) => ({
    default: module.MarketplaceCustomerOrdersPage,
  })),
)
export const CustomersHomePage = lazy(() =>
  import('@modules/customers/pages/CustomersHomePage').then((module) => ({
    default: module.CustomersHomePage,
  })),
)
export const CustomersListPage = lazy(() =>
  import('@modules/customers/pages/CustomersListPage').then((module) => ({
    default: module.CustomersListPage,
  })),
)
export const CustomerFormPage = lazy(() =>
  import('@modules/customers/pages/CustomerFormPage').then((module) => ({
    default: module.CustomerFormPage,
  })),
)
export const SuppliersHomePage = lazy(() =>
  import('@modules/suppliers/pages/SuppliersHomePage').then((module) => ({
    default: module.SuppliersHomePage,
  })),
)
export const SuppliersListPage = lazy(() =>
  import('@modules/suppliers/pages/SuppliersListPage').then((module) => ({
    default: module.SuppliersListPage,
  })),
)
export const SupplierFormPage = lazy(() =>
  import('@modules/suppliers/pages/SupplierFormPage').then((module) => ({
    default: module.SupplierFormPage,
  })),
)
export const InventoryHomePage = lazy(() =>
  import('@modules/inventory/pages/InventoryHomePage').then((module) => ({
    default: module.InventoryHomePage,
  })),
)
export const InventoryListPage = lazy(() =>
  import('@modules/inventory/pages/InventoryListPage').then((module) => ({
    default: module.InventoryListPage,
  })),
)
export const InventoryFormPage = lazy(() =>
  import('@modules/inventory/pages/InventoryFormPage').then((module) => ({
    default: module.InventoryFormPage,
  })),
)
export const InventoryMovementsPage = lazy(() =>
  import('@modules/inventory/pages/InventoryMovementsPage').then((module) => ({
    default: module.InventoryMovementsPage,
  })),
)
export const SalesHomePage = lazy(() =>
  import('@modules/sales/pages/SalesHomePage').then((module) => ({
    default: module.SalesHomePage,
  })),
)
export const SaleFormPage = lazy(() =>
  import('@modules/sales/pages/SaleFormPage').then((module) => ({
    default: module.SaleFormPage,
  })),
)
export const SalesListPage = lazy(() =>
  import('@modules/sales/pages/SalesListPage').then((module) => ({
    default: module.SalesListPage,
  })),
)
export const SalesInvoicesPage = lazy(() =>
  import('@modules/sales/pages/SalesInvoicesPage').then((module) => ({
    default: module.SalesInvoicesPage,
  })),
)
export const PdvTerminalPage = lazy(() =>
  import('@modules/sales/pages/PdvTerminalPage').then((module) => ({
    default: module.PdvTerminalPage,
  })),
)
export const ReportsPage = lazy(() =>
  import('@modules/reports/pages/ReportsPage').then((module) => ({
    default: module.ReportsPage,
  })),
)
export const ServicesListPage = lazy(() =>
  import('@modules/services/pages/ServicesListPage').then((module) => ({
    default: module.ServicesListPage,
  })),
)
export const ServiceFormPage = lazy(() =>
  import('@modules/services/pages/ServiceFormPage').then((module) => ({
    default: module.ServiceFormPage,
  })),
)
export const ServiceOrdersListPage = lazy(() =>
  import('@modules/service-orders/pages/ServiceOrdersListPage').then((module) => ({
    default: module.ServiceOrdersListPage,
  })),
)
export const ServiceOrderFormPage = lazy(() =>
  import('@modules/service-orders/pages/ServiceOrderFormPage').then((module) => ({
    default: module.ServiceOrderFormPage,
  })),
)

export const CashManagementPage = lazy(() =>
  import('@modules/cash/pages/CashManagementPage').then((module) => ({
    default: module.CashManagementPage,
  })),
)

export const CompanyManagementPage = lazy(() =>
  import('@modules/companies/pages/CompanyManagementPage').then((module) => ({
    default: module.CompanyManagementPage,
  })),
)

export const SuggestionsAdminPage = lazy(() =>
  import('@modules/suggestions/pages/SuggestionsAdminPage').then((module) => ({
    default: module.SuggestionsAdminPage,
  })),
)

export const MigrationHubPage = lazy(() =>
  import('@modules/import-export/pages/MigrationHubPage').then((module) => ({
    default: module.MigrationHubPage,
  })),
)

export const AgendaPage = lazy(() =>
  import('@modules/agendapro/pages/AgendaPage').then((module) => ({
    default: module.AgendaPage,
  })),
)

export const AnnouncementsAdminPage = lazy(() =>
  import('@modules/companies/pages/AnnouncementsAdminPage').then((module) => ({
    default: module.AnnouncementsAdminPage,
  })),
)

export const DeveloperSettingsPage = lazy(() =>
  import('@modules/companies/pages/DeveloperSettingsPage').then((module) => ({
    default: module.DeveloperSettingsPage,
  })),
)

export const SystemSettingsAdminPage = lazy(() =>
  import('@modules/companies/pages/SystemSettingsAdminPage').then((module) => ({
    default: module.SystemSettingsAdminPage,
  })),
)

export const SystemNotificationsAdminPage = lazy(() =>
  import('@modules/companies/pages/SystemNotificationsAdminPage').then((module) => ({
    default: module.SystemNotificationsAdminPage,
  })),
)

export const SystemUpdatesAdminPage = lazy(() =>
  import('@modules/companies/pages/SystemUpdatesAdminPage').then((module) => ({
    default: module.SystemUpdatesAdminPage,
  })),
)

export const PrivacyPolicyPage = lazy(() =>
  import('@modules/auth/pages/PrivacyPolicyPage').then((module) => ({
    default: module.PrivacyPolicyPage,
  })),
)

export const TermsOfUsePage = lazy(() =>
  import('@modules/legal/pages/TermsOfUsePage').then((module) => ({
    default: module.TermsOfUsePage,
  })),
)

export const PrivacyPolicyLegalPage = lazy(() =>
  import('@modules/legal/pages/PrivacyPolicyLegalPage').then((module) => ({
    default: module.PrivacyPolicyLegalPage,
  })),
)

export const CookiePolicyPage = lazy(() =>
  import('@modules/legal/pages/CookiePolicyPage').then((module) => ({
    default: module.CookiePolicyPage,
  })),
)

export const DpaPage = lazy(() =>
  import('@modules/legal/pages/DpaPage').then((module) => ({
    default: module.DpaPage,
  })),
)

export const SiteAccessAnalyticsPage = lazy(() =>
  import('@modules/companies/pages/SiteAccessAnalyticsPage').then((module) => ({
    default: module.SiteAccessAnalyticsPage,
  })),
)

export const PixPaymentCheckoutPage = lazy(() =>
  import('@modules/companies/pages/PixPaymentCheckoutPage').then((module) => ({
    default: module.PixPaymentCheckoutPage,
  })),
)

export const PlanTermsAdminPage = lazy(() =>
  import('@modules/companies/pages/PlanTermsAdminPage').then((module) => ({
    default: module.PlanTermsAdminPage,
  })),
)

export const ContractAcceptanceAuditAdminPage = lazy(() =>
  import('@modules/companies/pages/ContractAcceptanceAuditAdminPage').then((module) => ({
    default: module.ContractAcceptanceAuditAdminPage,
  })),
)

export const AuditLogsPage = lazy(() =>
  import('@modules/companies/pages/AuditLogsPage').then((module) => ({
    default: module.AuditLogsPage,
  })),
)




