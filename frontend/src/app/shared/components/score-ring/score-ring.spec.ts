import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ScoreRing } from './score-ring';

describe('ScoreRing', () => {
  let component: ScoreRing;
  let fixture: ComponentFixture<ScoreRing>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScoreRing],
    }).compileComponents();

    fixture = TestBed.createComponent(ScoreRing);
    fixture.componentRef.setInput('score', 78);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('labels the ring with the final score for screen readers', () => {
    fixture.componentRef.setInput('label', 'Mostly there');
    fixture.detectChanges();
    const ring = fixture.nativeElement.querySelector('[role="img"]') as HTMLElement;
    expect(ring.getAttribute('aria-label')).toBe('Score 78 out of 100, Mostly there');
  });
});
