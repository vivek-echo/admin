import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { MenuService, MenuTreeNode } from '../../../services/menu.service';
import { MenuTabsBar } from '../../../shared/menu-tabs-bar/menu-tabs-bar';

@Component({
  selector: 'app-dynamic-menu-page',
  imports: [RouterLink, MenuTabsBar],
  templateUrl: './dynamic-menu-page.html',
})
export class DynamicMenuPage {
  protected readonly menuService = inject(MenuService);
  private readonly router = inject(Router);

  protected readonly selectedTabOverride = signal<MenuTreeNode | null>(null);
  protected readonly actionNotice = signal<string | null>(null);

  protected readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => {
        this.selectedTabOverride.set(null);
        this.actionNotice.set(null);
        return event.urlAfterRedirects;
      }),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly context = computed(() =>
    this.menuService.resolveRouteContext(this.currentUrl()),
  );

  protected readonly currentTab = computed(
    () => this.selectedTabOverride() ?? this.context().activeTab,
  );

  protected readonly pageTitle = computed(
    () => this.context().matchedNode?.menuName || 'Dynamic Page',
  );

  protected readonly pageIcon = computed(() =>
    this.menuService.normalizeIconClass(
      this.context().matchedNode?.menuIcon,
      'mdi mdi-application-outline',
    ),
  );

  protected readonly activeTakeActions = computed(() => {
    const tab = this.currentTab();
    const baseActions = this.context().takeActions;
    if (!tab || tab.takeActions.length === 0) {
      return baseActions;
    }
    const seen = new Set<number>(baseActions.map((a) => a.id));
    return [...baseActions, ...tab.takeActions.filter((a) => !seen.has(a.id))];
  });

  protected readonly canConfigureMenu = computed(() =>
    this.menuService.hasRouteAccess('/application/menu/view'),
  );

  protected onTabSelected(tab: MenuTreeNode): void {
    this.selectedTabOverride.set(tab);
    this.actionNotice.set(null);
  }

  protected onActionTriggered(action: MenuTreeNode): void {
    this.actionNotice.set(
      `Action "${action.menuName}" triggered (${action.menuRouting || 'take-action'}).`,
    );
  }

  protected iconClass(icon?: string | null, fallback = 'mdi mdi-circle-small'): string {
    return this.menuService.normalizeIconClass(icon, fallback);
  }
}
