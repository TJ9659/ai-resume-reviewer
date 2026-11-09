import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { LucideFileDigit } from '@lucide/angular';

@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, RouterLink, LucideFileDigit],
  templateUrl: './auth-layout.html',
  styleUrl: './auth-layout.css',
})
export class AuthLayout {}
