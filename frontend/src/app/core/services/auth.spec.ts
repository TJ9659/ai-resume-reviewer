import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_URL } from '../config/api';
import { AuthService } from './auth';

describe('Auth', () => {
  let service: AuthService;
  let http: HttpTestingController;

  const user = { id: '1', email: 'a@test.dev' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('marks the user as logged in after login', () => {
    service.login(user.email, 'longenough1').subscribe();
    http.expectOne(`${API_URL}/auth/login`).flush({ user });

    expect(service.isLoggedIn()).toBe(true);
    expect(service.currentUser()).toEqual(user);
  });

  it('stays logged out when the session check fails', () => {
    service.loadCurrentUser().subscribe();
    http
      .expectOne(`${API_URL}/auth/me`)
      .flush({ message: 'Not signed in' }, { status: 401, statusText: 'Unauthorized' });

    expect(service.isLoggedIn()).toBe(false);
  });

  it('clears the user on logout, even if the request fails', () => {
    service.currentUser.set(user);

    service.logout();
    http.expectOne(`${API_URL}/auth/logout`).flush(null, { status: 500, statusText: 'Error' });

    expect(service.isLoggedIn()).toBe(false);
  });
});
