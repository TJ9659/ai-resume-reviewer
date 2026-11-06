import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DashboardTabs } from './dashboard-tabs';

describe('DashboardTabs', () => {
  let component: DashboardTabs;
  let fixture: ComponentFixture<DashboardTabs>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardTabs],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardTabs);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
