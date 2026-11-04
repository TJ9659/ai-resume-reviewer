import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Terms } from './terms';

describe('Terms', () => {
  let fixture: ComponentFixture<Terms>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Terms],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Terms);
    await fixture.whenStable();
  });

  it('shows every section', () => {
    const headings = fixture.nativeElement.querySelectorAll('h2');

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Terms of Use');
    expect(headings.length).toBe(fixture.componentInstance['sections'].length + 1);
  });
});
