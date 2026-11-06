import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { GuidedFix } from './guided-fix';

describe('GuidedFix', () => {
  let component: GuidedFix;
  let fixture: ComponentFixture<GuidedFix>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GuidedFix],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(GuidedFix);
    fixture.componentRef.setInput('id', 'abc');
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
