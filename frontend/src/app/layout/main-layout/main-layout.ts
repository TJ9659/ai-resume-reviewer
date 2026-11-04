import { Component, inject, signal } from '@angular/core';
import { RouterOutlet, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth';
import { LucideMenu, LucideX, LucideFileDigit } from '@lucide/angular';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, LucideMenu, LucideX, LucideFileDigit],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
  host: {
    '(document:keydown.escape)': 'closeMenu()',
  },
})
export class MainLayout {
  private readonly auth = inject(AuthService);

  readonly isLoggedIn = this.auth.isLoggedIn;
  readonly menuOpen = signal(false);

  footerLinks = [
    { label: 'Privacy', route: '/privacy' },
    { label: 'Terms', route: '/terms' },
    { label: 'Contact', route: '/contact' },
  ];


  toggleMenu() {
    this.menuOpen.update((open) => !open);
  }

  closeMenu() {
    this.menuOpen.set(false);
  }

  logout() {
    this.closeMenu();
    this.auth.logout();
  }
}
