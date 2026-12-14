import { Component, inject } from '@angular/core';
import { LucideX } from '@lucide/angular';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-toast-container',
  imports: [LucideX],
  template: `
    <div class="toast-region" aria-live="polite" aria-label="Notifications">
      @for (toast of toastService.messages(); track toast.id) {
        <div class="toast" [class.success]="toast.kind === 'success'" [class.error]="toast.kind === 'error'" [class.info]="toast.kind === 'info'" role="status">
          <span>{{ toast.text }}</span>
          <button type="button" aria-label="Dismiss notification" (click)="toastService.dismiss(toast.id)">
            <svg lucideX aria-hidden="true"></svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toast-region { position: fixed; right: 20px; bottom: 20px; z-index: 100; display: grid; width: min(360px, calc(100vw - 40px)); gap: 8px; }
    .toast { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 12px 12px 14px; border:1px solid #dfe4ec; border-radius:9px; background:#fff; box-shadow:0 12px 32px #172f5b20; color:#344157; font-size:12px; }
    .toast.success { border-left:4px solid #45a071; }
    .toast.error { border-left:4px solid #c5534c; }
    .toast.info { border-left:4px solid #527acf; }
    button { display:grid; width:28px;height:28px;place-items:center;padding:0;border:0;border-radius:6px;background:transparent;color:#8792a4;cursor:pointer; }
    button:hover { background:#f2f4f8; }
    svg { width:15px;height:15px; }
  `,
})
export class ToastContainer {
  readonly toastService = inject(ToastService);
}
