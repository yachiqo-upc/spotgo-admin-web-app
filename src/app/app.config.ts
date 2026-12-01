import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, TitleStrategy, withInMemoryScrolling } from '@angular/router';

import { routes } from './app.routes';
import { LocalizedTitleStrategy } from './core/i18n/localized-title.strategy';
import { mockApiInterceptor } from './core/api/mock-api.interceptor';
import { authInterceptor } from './core/auth/auth.interceptor';
import { registerAccountMocks } from './core/accounts/accounts.mock';
import { registerAuthMocks } from './core/auth/auth.mock';
import { registerBillingMocks } from './core/billing/billing.mock';
import { registerTenantMocks } from './core/tenants/tenants.mock';

// Seed the REST contract routes before the first request is issued. No-op when
// mocks are disabled, so flipping `environment.useMockApi` is enough to talk
// to the real backend.
registerAuthMocks();
registerTenantMocks();
// Must come after the auth mocks: `/accounts/me` has to resolve before `/accounts/{id}`.
registerAccountMocks();
// Read-only B2B billing (Part 5). Its `/subscriptions/plans/...` routes are more specific
// than `/subscriptions`, and none of them overlap with the routes above.
registerBillingMocks();

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    // Order matters: `authInterceptor` attaches (and renews) the bearer token
    // before `mockApiInterceptor` answers the request from the seeded data.
    provideHttpClient(withInterceptors([authInterceptor, mockApiInterceptor])),
    provideAnimationsAsync(),
    { provide: TitleStrategy, useClass: LocalizedTitleStrategy },
  ],
};
