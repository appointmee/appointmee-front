import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DsButtonComponent } from '../../shared/ui/button/button.component';
import { DsBadgeComponent } from '../../shared/ui/misc/misc.component';
import { ResultadoPago } from '../resultado-pago/resultado-pago';

@Component({
  selector: 'app-pago-resultado',
  imports: [RouterLink, DsButtonComponent, DsBadgeComponent],
  templateUrl: '../resultado-pago/resultado-pago.html',
  styleUrl: '../resultado-pago/resultado-pago.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagoResultado extends ResultadoPago {}