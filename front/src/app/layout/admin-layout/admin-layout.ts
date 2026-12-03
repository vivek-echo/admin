import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Navbar } from '../navbar/navbar';
import { Sidebar } from '../sidebar/sidebar';
import { Footer } from '../footer/footer';
import { LayoutService } from '../layout.service';

@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, Navbar, Sidebar, Footer],
  templateUrl: './admin-layout.html',
})
export class AdminLayout {
  protected readonly layoutService = inject(LayoutService);
}
