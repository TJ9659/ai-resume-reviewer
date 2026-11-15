import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-verify-email',
  imports: [RouterLink],
  templateUrl: './verify-email.html',
})
export class VerifyEmail implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly status = signal<'verifying' | 'confirmed' | 'failed'>('verifying');

  ngOnInit() {
    const token = this.route.snapshot.queryParamMap.get('token');

    if (!token) {
      this.status.set('failed');
      return;
    }

    this.auth.verifyEmail(token).subscribe({
      next: () => {
        this.auth.clearUser();
        this.status.set('confirmed');
      },
      error: () => this.status.set('failed'),
    });
  }
}
