import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_URL } from '../../../core/config/api';
import { Register } from './register';

describe('Register', () => {
  let component: Register;
  let fixture: ComponentFixture<Register>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Register);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('rejects a short password without calling the API', () => {
    component.form.setValue({ email: 'a@test.dev', password: 'short' });
    component.submit();

    http.expectNone(`${API_URL}/auth/register`);
  });

  it('shows the check your email screen after registering', async () => {
    component.form.setValue({ email: 'a@test.dev', password: 'longenough1' });
    component.submit();

    http.expectOne(`${API_URL}/auth/register`).flush({ message: 'Check your email' });
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Check your email.');
  });
});
