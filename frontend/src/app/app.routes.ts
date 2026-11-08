import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';
import { guestGuard } from './core/guards/guest-guard';
import { AuthLayout } from './layout/auth-layout/auth-layout';
import { MainLayout } from './layout/main-layout/main-layout';

export const routes: Routes = [
  // Public / Main routes with Main Layout (Homepage)
  {
    path: '',
    component: MainLayout,
    children: [
      {
        path: '',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: 'sample-report',
        canActivate: [guestGuard],
        loadComponent: () => 
          import('./features/sample-report/sample-report').then((m) => m.SampleReport),
      },
      {
        path: 'terms',
        loadComponent: () => import('./features/terms/terms').then((m) => m.Terms),
      },
      {
        path: 'privacy',
        loadComponent: () => import('./features/privacy/privacy').then((m) => m.Privacy),
      },
      {
        path: 'contact',
        loadComponent: () => import('./features/contact/contact').then((m) => m.Contact),
      },
      // Protected routes
      {
        path: 'dashboard',
        canActivate: [authGuard],
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'templates',
        canActivate: [authGuard],
        loadComponent: () => import('./features/templates/templates').then((m) => m.Templates),
      },
      {
        path: 'resumes/:id/edit',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/resume-builder/resume-builder').then((m) => m.ResumeBuilder),
      },
      {
        path: 'reviews/new',
        canActivate: [authGuard],
        loadComponent: () => import('./features/ai-review/ai-review').then((m) => m.AiReview),
      },
      {
        path: 'reviews/:id/fix',
        canActivate: [authGuard],
        loadComponent: () => import('./features/guided-fix/guided-fix').then((m) => m.GuidedFix),
      },
      {
        path: 'reviews/:id',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/review-report/review-report').then((m) => m.ReviewReport),
      },
    ],
  },
  // Public routes with Auth Layout e.g. (Login / Register)
  {
    path: '',
    component: AuthLayout,
    children: [
      {
        path: 'login',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
      },
      {
        path: 'register',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
      },
      {
        path: 'verify-email',
        loadComponent: () =>
          import('./features/auth/verify-email/verify-email').then((m) => m.VerifyEmail),
      },
    ],
  },

  // Fallback wildcard route
  { path: '**', redirectTo: '' },
];
