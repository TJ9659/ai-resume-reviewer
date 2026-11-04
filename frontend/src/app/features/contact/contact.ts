import { Component } from '@angular/core';
import { LucideMail } from '@lucide/angular';

@Component({
  selector: 'app-contact',
  imports: [LucideMail],
  templateUrl: './contact.html',
})
export class Contact {
  protected readonly email = 'resumetric.portfolio@gmail.com';
}
