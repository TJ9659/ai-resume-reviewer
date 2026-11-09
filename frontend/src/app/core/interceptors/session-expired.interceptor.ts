import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth';

const IGNORED_PATHS = ['/auth/me', '/auth/login', '/auth/logout'];

export const sessionExpiredInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      let ignored = false;
      for (const path of IGNORED_PATHS) {
        if (req.url.endsWith(path)) ignored = true;
      }

      if (error.status === 401 && !ignored && auth.isLoggedIn()) {
        auth.clearUser();
        router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
      }

      return throwError(() => error);
    }),
  );
};
