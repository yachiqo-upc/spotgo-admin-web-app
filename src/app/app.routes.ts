import { Routes } from '@angular/router';

import { authGuard, guestGuard } from './core/auth/auth.guard';
import { ShellComponent } from './core/layout/shell.component';

/**
 * Route map of the administration web app.
 *
 * `/sign-in` is public (guarded by `guestGuard`); every other page lives under
 * the shell and requires a SuperAdmin session (`authGuard`). Feature modules
 * are lazy loaded so that each delivered part stays an isolated bundle:
 *   /tenants  (Part 3)   /accounts + /audit (Part 4)   /billing/* (Part 5)
 */
export const routes: Routes = [
  {
    path: 'sign-in',
    canActivate: [guestGuard],
    title: 'SpotGo Administration · Sign in',
    loadComponent: () =>
      import('./features/auth/sign-in.component').then((m) => m.SignInComponent),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      {
        path: 'overview',
        title: 'SpotGo Administration · Overview',
        loadComponent: () =>
          import('./features/overview/overview.component').then((m) => m.OverviewComponent),
      },
      {
        path: 'tenants',
        title: 'SpotGo Administration · Tenants',
        loadComponent: () =>
          import('./features/tenants/tenant-list.component').then((m) => m.TenantListComponent),
      },
      {
        path: 'tenants/onboard',
        title: 'SpotGo Administration · Register client',
        loadComponent: () =>
          import('./features/tenants/tenant-onboard.component').then(
            (m) => m.TenantOnboardComponent,
          ),
      },
      {
        path: 'tenants/:tenantId/edit',
        title: 'SpotGo Administration · Edit tenant',
        loadComponent: () =>
          import('./features/tenants/tenant-edit.component').then((m) => m.TenantEditComponent),
      },
      {
        path: 'tenants/:tenantId',
        title: 'SpotGo Administration · Tenant',
        loadComponent: () =>
          import('./features/tenants/tenant-detail.component').then(
            (m) => m.TenantDetailComponent,
          ),
      },
      {
        path: 'accounts',
        title: 'SpotGo Administration · Accounts',
        loadComponent: () =>
          import('./features/accounts/account-list.component').then((m) => m.AccountListComponent),
      },
      {
        path: 'accounts/provision',
        title: 'SpotGo Administration · Provision Parking Admin',
        loadComponent: () =>
          import('./features/accounts/account-provision.component').then(
            (m) => m.AccountProvisionComponent,
          ),
      },
      {
        path: 'accounts/:accountId',
        title: 'SpotGo Administration · Account',
        loadComponent: () =>
          import('./features/accounts/account-detail.component').then(
            (m) => m.AccountDetailComponent,
          ),
      },
      {
        path: 'audit',
        title: 'SpotGo Administration · Audit log',
        loadComponent: () =>
          import('./features/audit/audit-list.component').then((m) => m.AuditListComponent),
      },
      {
        path: 'billing',
        loadComponent: () =>
          import('./features/billing/billing-shell.component').then((m) => m.BillingShellComponent),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'subscriptions' },
          {
            path: 'subscriptions',
            title: 'SpotGo Administration · Subscriptions',
            loadComponent: () =>
              import('./features/billing/subscription-list.component').then(
                (m) => m.SubscriptionListComponent,
              ),
          },
          {
            path: 'plans',
            title: 'SpotGo Administration · Plans & quote',
            loadComponent: () =>
              import('./features/billing/plans-quote.component').then((m) => m.PlansQuoteComponent),
          },
          {
            path: 'documents',
            title: 'SpotGo Administration · Billing documents',
            loadComponent: () =>
              import('./features/billing/document-list.component').then(
                (m) => m.DocumentListComponent,
              ),
          },
          {
            path: 'balances',
            title: 'SpotGo Administration · Outstanding balances',
            loadComponent: () =>
              import('./features/billing/balance-list.component').then(
                (m) => m.BalanceListComponent,
              ),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: 'overview' },
];
