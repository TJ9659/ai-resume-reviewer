import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { API_URL } from '../config/api';

export interface AuthUser {
  id: string;
  email: string;
}

interface UserResponse {
  user: AuthUser;
}

interface MessageResponse {
  message: string;
}

export const getErrorMessage = (error: HttpErrorResponse): string =>
  error.status === 0
    ? 'We can’t reach the server. Please try again.'
    : (error.error?.message ?? 'Something went wrong. Please try again.');

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly authUrl = `${API_URL}/auth`;

  readonly currentUser = signal<AuthUser | null>(null);
  readonly isLoggedIn = computed(() => this.currentUser() !== null);

  loadCurrentUser(): Observable<void> {
    return this.http.get<UserResponse>(`${this.authUrl}/me`).pipe(
      tap(({ user }) => this.currentUser.set(user)),
      map(() => undefined),
      catchError(() => of(undefined)),
    );
  }

  register(email: string, password: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${this.authUrl}/register`, { email, password });
  }

  resendVerification(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${this.authUrl}/resend-verification`, { email });
  }

  verifyEmail(token: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${this.authUrl}/verify-email`, { token });
  }

  login(email: string, password: string): Observable<AuthUser> {
    return this.http.post<UserResponse>(`${this.authUrl}/login`, { email, password }).pipe(
      map(({ user }) => user),
      tap((user) => this.currentUser.set(user)),
    );
  }

  logout() {
    const signOut = () => {
      this.currentUser.set(null);
      this.router.navigate(['/login']);
    };

    this.http.post(`${this.authUrl}/logout`, {}).subscribe({ next: signOut, error: signOut });
  }

  clearUser() {
    this.currentUser.set(null);
  }

  deleteAccount(): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.authUrl}/me`).pipe(
      tap(() => this.currentUser.set(null)),
    );
  }
}
