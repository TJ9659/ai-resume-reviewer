import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../../core/services/auth';
import { MainLayout } from './main-layout';

describe('MainLayout', () => {
  let component: MainLayout;
  let fixture: ComponentFixture<MainLayout>;
  let element: HTMLElement;

  const burger = () => element.querySelector<HTMLButtonElement>('[aria-controls="mobile-menu"]')!;
  const mobileMenu = () => element.querySelector('#mobile-menu');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MainLayout],
      providers: [provideRouter([]), provideHttpClient()],
    }).compileComponents();

    fixture = TestBed.createComponent(MainLayout);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens and closes the mobile menu with the burger', async () => {
    expect(mobileMenu()).toBeNull();
    expect(burger().getAttribute('aria-expanded')).toBe('false');

    burger().click();
    await fixture.whenStable();
    expect(mobileMenu()).not.toBeNull();
    expect(burger().getAttribute('aria-expanded')).toBe('true');

    burger().click();
    await fixture.whenStable();
    expect(mobileMenu()).toBeNull();
  });

  it('closes the mobile menu on Escape', async () => {
    burger().click();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(mobileMenu()).toBeNull();
  });

  it('shows account links when logged in', async () => {
    TestBed.inject(AuthService).currentUser.set({ id: '1', email: 'a@test.dev' });
    burger().click();
    await fixture.whenStable();

    expect(mobileMenu()?.textContent).toContain('My resumes');
    expect(mobileMenu()?.textContent).toContain('Sign out');
    expect(mobileMenu()?.textContent).not.toContain('Sign in');
  });
});
