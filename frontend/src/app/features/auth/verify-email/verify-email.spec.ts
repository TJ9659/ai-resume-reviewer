import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { API_URL } from '../../../core/config/api';
import { VerifyEmail } from './verify-email';

describe('VerifyEmail', () => {
  const setup = async (query: Record<string, string>) => {
    await TestBed.configureTestingModule({
      imports: [VerifyEmail],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(VerifyEmail);
    await fixture.whenStable();

    return { fixture, http: TestBed.inject(HttpTestingController) };
  };

  it('confirms the email using the token from the link', async () => {
    const { fixture, http } = await setup({ token: 'abc123' });

    const request = http.expectOne(`${API_URL}/auth/verify-email`);
    expect(request.request.body).toEqual({ token: 'abc123' });
    request.flush({ message: 'Email confirmed' });
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Email confirmed.');
  });

  it('shows an error when the link has no token', async () => {
    const { fixture, http } = await setup({});

    http.expectNone(`${API_URL}/auth/verify-email`);
    expect(fixture.nativeElement.textContent).toContain('This link didn’t work.');
  });
});
