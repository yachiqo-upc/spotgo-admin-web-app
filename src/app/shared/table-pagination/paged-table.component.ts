import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';

import { TABLE_PAGE_SIZE, TableFooterComponent } from './table-footer.component';

@Component({
  selector: 'app-paged-table',
  imports: [TableFooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-frame table-frame--paginated">
      <div class="table-frame"><ng-content /></div>
      <app-table-footer
        [visibleCount]="visibleRows().length"
        [totalCount]="rows().length"
        [pageIndex]="pageIndex()"
        (pageChange)="pageIndex.set($event)"
      />
    </div>
  `,
})
export class PagedTableComponent<Row> {
  readonly rows = input.required<readonly Row[]>();
  protected readonly pageIndex = linkedSignal({ source: this.rows, computation: () => 0 });

  readonly visibleRows = computed(() => {
    const start = this.pageIndex() * TABLE_PAGE_SIZE;
    return this.rows().slice(start, start + TABLE_PAGE_SIZE);
  });
}
