import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SampleReport } from './sample-report';

describe('SampleReport', () => {
  let component: SampleReport;
  let fixture: ComponentFixture<SampleReport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SampleReport],
    }).compileComponents();

    fixture = TestBed.createComponent(SampleReport);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
