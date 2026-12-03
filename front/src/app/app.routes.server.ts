import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: 'application/menu/edit/:id',
    renderMode: RenderMode.Client,
  },
  {
    path: 'application/role/edit/:id',
    renderMode: RenderMode.Client,
  },
  {
    path: 'application/permission/assign/:roleId',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
