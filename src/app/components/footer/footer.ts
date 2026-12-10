import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { authService } from '../../services/auth-service';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './footer.html',
  styleUrl: './footer.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * Footer: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class Footer {
  protected readonly auth = inject(authService);
  protected readonly currentYear = new Date().getFullYear();
}
