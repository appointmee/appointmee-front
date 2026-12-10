import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DsButtonComponent } from '../../shared/ui/button/button.component';
import { ResultadoPago } from '../resultado-pago/resultado-pago';

@Component({
  selector: 'app-pago-resultado',
  imports: [RouterLink, DsButtonComponent],
  templateUrl: '../resultado-pago/resultado-pago.html',
  styleUrl: '../resultado-pago/resultado-pago.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * PagoResultado: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class PagoResultado extends ResultadoPago {}