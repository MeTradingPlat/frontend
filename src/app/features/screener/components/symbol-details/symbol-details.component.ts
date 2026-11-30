import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ScreenerService } from '../../services/screener.service';
import { CandleStreamService } from '../../services/candle-stream.service';
import { SymbolDetails } from '../../models/screener.models';
import { SignalFilterMatch } from '../../models/candle.models';
import { CommonModule } from '@angular/common';
import { MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule } from '@ngx-translate/core';
import { SymbolChartComponent } from '../symbol-chart/symbol-chart.component';
import { MarketLabelPipe } from '../../pipes/market-label.pipe';
import { MarketDatetimePipe } from '../../../../shared/pipes/market-datetime.pipe';
import { Subscription, interval, startWith, switchMap, catchError, of } from 'rxjs';

// Mismo orden de temporalidades que el backend (ver _TIMEFRAME_MINUTES en
// signal-processing-service/app/scanner/timeframe.py) -- solo se usa aca para
// elegir cual chip mostrar como default (la mas fina) cuando una senal
// disparo en varias temporalidades a la vez.
const TIMEFRAME_MINUTES: Record<string, number> = {
  M1: 1, M2: 2, M3: 3, M5: 5, M10: 10, M15: 15, M30: 30, M45: 45,
  H1: 60, H2: 120, H3: 180, H4: 240, H12: 720,
  D1: 1440, D2: 2880, D3: 4320, W1: 10080,
  MO1: 43200, MO3: 129600, MO6: 259200, Y1: 525600
};

function dedupeByTimeframe(matches: SignalFilterMatch[]): SignalFilterMatch[] {
  const byTf = new Map<string, SignalFilterMatch>();
  for (const m of matches) if (!byTf.has(m.timeframe)) byTf.set(m.timeframe, m);
  return [...byTf.values()].sort((a, b) => (TIMEFRAME_MINUTES[a.timeframe] ?? 0) - (TIMEFRAME_MINUTES[b.timeframe] ?? 0));
}

// Los fundamentales del backend se actualizan en vivo por push de DxLink
// (FundamentalsConnectionPool) -- este polling es lo que hace que la UI
// tambien se sienta en tiempo real, sin necesitar un canal de push propio.
const POLL_INTERVAL_MS = 5000;

@Component({
  selector: 'app-symbol-details',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatProgressSpinnerModule,
    MatDividerModule,
    MatTabsModule,
    MatTooltipModule,
    TranslateModule,
    SymbolChartComponent,
    MarketLabelPipe,
    MarketDatetimePipe
  ],
  templateUrl: './symbol-details.component.html',
  styleUrls: ['./symbol-details.component.scss']
})
export class SymbolDetailsComponent implements OnInit, OnDestroy {
  private screenerService = inject(ScreenerService);
  private candleStream = inject(CandleStreamService);
  private dialogRef = inject(MatDialogRef<SymbolDetailsComponent>);
  data = inject(MAT_DIALOG_DATA);

  symbolDetails = signal<SymbolDetails | null>(null);
  isLoading = signal<boolean>(true);
  error = signal<string | null>(null);
  maintenance = signal<boolean>(false);
  readonly currentPrice = signal<number | null>(null);

  readonly allMatches: SignalFilterMatch[] = this.data.signalMatches ?? [];
  readonly timeframeOptions: SignalFilterMatch[] = dedupeByTimeframe(this.allMatches);
  // Arranca en la temporalidad mas fina donde se disparo la senal (primera del
  // array ordenado por granularidad), con el marcador de vela activo desde el
  // inicio. Sin esto, el marcador no aparecia hasta que el usuario hacia clic
  // manualmente en un chip de timeframe -- confirmado: el usuario abria el
  // dialogo y no veia ninguna barra marcada.
  readonly activeTimeframe = signal<string>(this.timeframeOptions[0]?.timeframe ?? 'M1');
  readonly activeMatch = signal<SignalFilterMatch | undefined>(this.timeframeOptions[0] ?? undefined);

  private pollSubscription?: Subscription;
  private priceSubscription?: Subscription;

  ngOnInit(): void {
    this.priceSubscription = this.candleStream
      .subscribe(this.data.symbol, 'M1')
      .subscribe((msg) => {
        if (msg.type === 'history' && msg.bars.length > 0) {
          this.currentPrice.set(msg.bars[msg.bars.length - 1].close);
        } else if (msg.type === 'bar') {
          this.currentPrice.set(msg.bar.close);
        }
      });

    this.pollSubscription = interval(POLL_INTERVAL_MS).pipe(
      startWith(0),
      switchMap(() => this.screenerService.getSymbolDetails(this.data.symbol).pipe(
        catchError((err) => {
          console.error('Error loading symbol details:', err);
          this.maintenance.set(err?.codigoError === 'MAINTENANCE');
          if (!this.maintenance()) {
            this.error.set('No se pudo cargar la información fundamental del símbolo.');
          }
          return of(null);
        })
      ))
    ).subscribe((details) => {
      if (details) {
        this.symbolDetails.set(details);
        this.error.set(null);
        this.maintenance.set(false);
      }
      this.isLoading.set(false);
    });
  }

  ngOnDestroy(): void {
    this.pollSubscription?.unsubscribe();
    this.priceSubscription?.unsubscribe();
  }

  close(): void {
    this.dialogRef.close();
  }

  selectTimeframe(match: SignalFilterMatch): void {
    this.activeMatch.set(match);
    this.activeTimeframe.set(match.timeframe);
  }

  onChipKeydown(event: KeyboardEvent, match: SignalFilterMatch): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.selectTimeframe(match);
    }
  }

  change(): { label: string; up: boolean } | null {
    const current = this.currentPrice();
    const buyPrice = this.data.buyPrice;
    if (current === null || buyPrice === undefined || buyPrice === 0) {
      return null;
    }
    const pct = ((current - buyPrice) / buyPrice) * 100;
    const up = pct >= 0;
    return {
      label: `${up ? '+' : ''}${pct.toFixed(2)}%`,
      up,
    };
  }

  // Reflejo inverso: cuando el timeframe cambia DESDE el selector propio del
  // grafico (no desde un chip de aca arriba), busca si hay un filtro de la
  // senal en esa misma temporalidad y lo activa -- para que el reloj/precio
  // mostrados sigan correspondiendo a lo que el grafico esta mostrando. Si
  // el usuario navega a una temporalidad que la senal no toco (ej. H1), no
  // hay nada que reflejar -- se deja el ultimo match valido tal cual, en vez
  // de mostrar informacion inventada. activeTimeframe SI se actualiza
  // siempre (aunque no haya match) para no pelear con [initialTimeframe]:
  // como ya coincide con lo que el grafico acaba de setear por su cuenta, el
  // guard de ngOnChanges del grafico (initialTimeframe !== selectedTimeframe)
  // no dispara un resubscribe circular.
  onChartTimeframeChange(timeframe: string): void {
    this.activeTimeframe.set(timeframe);
    const match = this.timeframeOptions.find(opt => opt.timeframe === timeframe);
    if (match) this.activeMatch.set(match);
  }

  // El marcador va sobre la vela TECNICA que disparo la senal
  // (velaTimestamp: apertura de la ultima vela cerrada que evaluo el
  // escaner), no sobre el instante de publicacion (registros_log.timestamp).
  // El escaner solo confirma con la vela ya cerrada, asi que la publicacion
  // cae siempre en la barra SIGUIENTE a la que genero la senal (reportado en
  // vivo: senal del minuto 32 publicada a las 33:00 y marcada en la barra
  // del minuto 33). generatedAt queda solo como respaldo para notificaciones
  // viejas sin metadatos.
  // La referencia es siempre la temporalidad MAS FINA del match (primera en
  // timeframeOptions, ordenado por granularidad): el grafico ubica la marca
  // en la barra del timeframe visible que contiene ese instante, asi la
  // linea de precio cae dentro del high/low de la barra en cualquier
  // temporalidad. Seguir al chip activo marcaba la barra M5 que disparo su
  // propio filtro, que no contenia el precio de la senal (cierre de M1).
  markerTime(): number | undefined {
    const vela = this.timeframeOptions[0]?.velaTimestamp;
    if (vela) return this.toEpochSeconds(vela);
    const generatedAt = this.data.generatedAt;
    return generatedAt ? this.toEpochSeconds(generatedAt) : undefined;
  }

  // El backend manda estos timestamps en UTC pero sin sufijo de zona
  // horaria (Python le quita el tzinfo antes de serializar) -- un ISO sin
  // 'Z' ni offset lo interpreta JS como hora LOCAL del navegador, no UTC.
  // Sin este ajuste, una vela de las 13:30 UTC se leia como 13:30 hora
  // Colombia (18:30 UTC real), cayendo fuera del rango de velas cargadas y
  // abortando el marcador silenciosamente por el guard de seguridad.
  private toEpochSeconds(isoWithoutZone: string): number {
    const utcIso = isoWithoutZone.endsWith('Z') ? isoWithoutZone : isoWithoutZone + 'Z';
    return Math.floor(new Date(utcIso).getTime() / 1000);
  }

  formatNumber(value: number | undefined): string {
    if (value === undefined || value === null) return 'N/A';
    if (value >= 1e12) return (value / 1e12).toFixed(2) + 'T';
    if (value >= 1e9) return (value / 1e9).toFixed(2) + 'B';
    if (value >= 1e6) return (value / 1e6).toFixed(2) + 'M';
    return value.toLocaleString();
  }
}
