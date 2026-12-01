import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { MatIconModule } from '@angular/material/icon';

/** Section tab of the billing area. */
interface BillingTab {
  readonly label: string;
  readonly link: string;
  readonly icon: string;
}

/**
 * Frame of the B2B billing area (US22, query mode): page header plus a tab bar
 * whose entries are child routes, so every section keeps its own URL.
 */
@Component({
  selector: 'app-billing-shell',
  standalone: true,
  imports: [TranslatePipe, RouterOutlet, RouterLink, RouterLinkActive, MatIconModule],
  templateUrl: './billing-shell.component.html',
  styleUrl: './billing-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BillingShellComponent {
  readonly tabs: readonly BillingTab[] = [
    { label: 'Subscriptions', link: '/billing/subscriptions', icon: 'autorenew' },
    { label: 'Plans & quote', link: '/billing/plans', icon: 'calculate' },
    { label: 'Documents', link: '/billing/documents', icon: 'receipt_long' },
    { label: 'Outstanding balances', link: '/billing/balances', icon: 'account_balance_wallet' },
  ];
}
