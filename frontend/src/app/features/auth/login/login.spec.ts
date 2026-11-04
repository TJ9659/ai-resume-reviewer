import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_URL } from '../../../core/config/api';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not call the API with an invalid form', () => {
    component.submit();

    http.expectNone(`${API_URL}/auth/login`);
  });

  it('offers a new confirmation email when the email is not confirmed', async () => {
    component.form.setValue({ email: 'a@test.dev', password: 'longenough1' });
    component.submit();

    http
      .expectOne(`${API_URL}/auth/login`)
      .flush(
        { message: 'Please confirm your email before signing in', code: 'EMAIL_NOT_VERIFIED' },
        { status: 403, statusText: 'Forbidden' },
      );
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Please confirm your email before signing in');
    expect(text).toContain('Resend confirmation email');
  });
});
