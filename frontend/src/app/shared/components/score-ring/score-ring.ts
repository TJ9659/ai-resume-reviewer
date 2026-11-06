import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';

const RADIUS = 112;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const DURATION_MS = 1200;

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

@Component({
  selector: 'app-score-ring',
  templateUrl: './score-ring.html',
  styleUrl: './score-ring.css',
  host: { class: 'block' },
})
export class ScoreRing {
  readonly score = input.required<number>();
  readonly theme = input<'light' | 'dark'>('light');
  readonly caption = input('out of 100');
  readonly label = input('');

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);

  readonly radius = RADIUS;
  readonly circumference = CIRCUMFERENCE;
  readonly shown = signal(0);
  readonly dashOffset = computed(() => CIRCUMFERENCE * (1 - this.shown() / 100));
  readonly ariaLabel = computed(
    () => `Score ${this.score()} out of 100${this.label() ? `, ${this.label()}` : ''}`,
  );

  constructor() {
    afterNextRender(() => {
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion || typeof IntersectionObserver === 'undefined') {
        this.shown.set(this.score());
        return;
      }

      let frame = 0;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          observer.disconnect();
          frame = this.countUp();
        },
        { threshold: 0.4 },
      );
      observer.observe(this.host.nativeElement);

      this.destroyRef.onDestroy(() => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      });
    });
  }

  private countUp() {
    const target = this.score();
    const start = performance.now();
    let frame = 0;

    const step = (now: number) => {
      const progress = Math.min((now - start) / DURATION_MS, 1);
      this.shown.set(Math.round(easeOutCubic(progress) * target));
      if (progress < 1) frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return frame;
  }
}
