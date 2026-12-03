import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { MenuService } from '../../services/menu.service';

@Component({
  selector: 'app-unauthorized',
  imports: [RouterLink],
  templateUrl: './unauthorized.html',
})
export class Unauthorized {
  protected readonly authService = inject(AuthService);
  private readonly menuService = inject(MenuService);
  private readonly route = inject(ActivatedRoute);

  protected readonly attemptedRoute = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('from'))),
    { initialValue: this.route.snapshot.queryParamMap.get('from') },
  );

  protected readonly firstPermittedRoute = computed(() =>
    this.menuService.getFirstPermittedRoute(),
  );

  protected readonly roleLabel = computed(() => {
    const user = this.authService.user();
    if (user?.roleName) {
      return user.roleName;
    }
    if (user?.role) {
      return `Role #${user.role}`;
    }
    return 'Assigned Role';
  });
}
