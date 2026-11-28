import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { MatTabsModule } from '@angular/material/tabs';

/** Section tab of the billing area. */
interface BillingTab {
  readonly label: string;
  readonly link: string;
}

/**
 * Frame of the B2B billing area (US22, query mode): page header plus a tab bar
 * whose entries are child routes, so every section keeps its own URL.
 */
@Component({
  selector: 'app-billing-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatTabsModule],
  templateUrl: './billing-shell.component.html',
  styleUrl: './billing-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BillingShellComponent {
  readonly tabs: readonly BillingTab[] = [
    { label: 'Subscriptions', link: '/billing/subscriptions' },
    { label: 'Plans & quote', link: '/billing/plans' },
    { label: 'Documents', link: '/billing/documents' },
    { label: 'Outstanding balances', link: '/billing/balances' },
  ];
}
