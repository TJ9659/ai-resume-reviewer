import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Privacy } from './privacy';

describe('Privacy', () => {
  let fixture: ComponentFixture<Privacy>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Privacy],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Privacy);
    await fixture.whenStable();
  });

  it('shows every section and links to contact', () => {
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('h1')?.textContent).toContain('Privacy Policy');
    expect(element.querySelectorAll('h2').length).toBe(
      fixture.componentInstance['sections'].length + 2,
    );
    expect(element.querySelector('a[href="/contact"]')).not.toBeNull();
  });
});
