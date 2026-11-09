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
        title: 'ResuMetric · AI resume reviewer',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: 'sample-report',
        title: 'Free resume score · ResuMetric',
        canActivate: [guestGuard],
        loadComponent: () => 
          import('./features/sample-report/sample-report').then((m) => m.SampleReport),
      },
      {
        path: 'terms',
        title: 'Terms · ResuMetric',
        loadComponent: () => import('./features/terms/terms').then((m) => m.Terms),
      },
      {
        path: 'privacy',
        title: 'Privacy · ResuMetric',
        loadComponent: () => import('./features/privacy/privacy').then((m) => m.Privacy),
      },
      {
        path: 'contact',
        title: 'Contact · ResuMetric',
        loadComponent: () => import('./features/contact/contact').then((m) => m.Contact),
      },
      // Protected routes
      {
        path: 'dashboard',
        title: 'Dashboard · ResuMetric',
        canActivate: [authGuard],
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'templates',
        title: 'Templates · ResuMetric',
        canActivate: [authGuard],
        loadComponent: () => import('./features/templates/templates').then((m) => m.Templates),
      },
      {
        path: 'resumes/:id/edit',
        title: 'Resume builder · ResuMetric',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/resume-builder/resume-builder').then((m) => m.ResumeBuilder),
      },
      {
        path: 'reviews/new',
        title: 'New review · ResuMetric',
        canActivate: [authGuard],
        loadComponent: () => import('./features/ai-review/ai-review').then((m) => m.AiReview),
      },
      {
        path: 'reviews/:id/fix',
        title: 'Fix step by step · ResuMetric',
        canActivate: [authGuard],
        loadComponent: () => import('./features/guided-fix/guided-fix').then((m) => m.GuidedFix),
      },
      {
        path: 'reviews/:id',
        title: 'Review report · ResuMetric',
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
        title: 'Sign in · ResuMetric',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
      },
      {
        path: 'register',
        title: 'Create account · ResuMetric',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
      },
      {
        path: 'verify-email',
        title: 'Confirm email · ResuMetric',
        loadComponent: () =>
          import('./features/auth/verify-email/verify-email').then((m) => m.VerifyEmail),
      },
    ],
  },

  // Fallback wildcard route
  { path: '**', redirectTo: '' },
];
