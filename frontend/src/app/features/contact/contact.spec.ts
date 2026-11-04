import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Contact } from './contact';

describe('Contact', () => {
  let fixture: ComponentFixture<Contact>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Contact],
    }).compileComponents();

    fixture = TestBed.createComponent(Contact);
    await fixture.whenStable();
  });

  it('links the email address and shows no phone number', () => {
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('a[href="mailto:resumetric.portfolio@gmail.com"]')).not.toBeNull();
    expect(element.querySelector('a[href^="tel:"]')).toBeNull();
  });
});
