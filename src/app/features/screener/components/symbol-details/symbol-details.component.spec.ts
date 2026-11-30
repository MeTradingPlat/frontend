import { provideHttpClient } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideTranslateService } from '@ngx-translate/core';
import { SymbolDetailsComponent } from './symbol-details.component';
import { ScreenerService } from '../../services/screener.service';
import { SignalFilterMatch } from '../../models/candle.models';

describe('SymbolDetailsComponent.markerTime', () => {
  const toUtcSeconds = (isoUtc: string): number =>
    Math.floor(new Date(isoUtc).getTime() / 1000);

  async function createComponent(data: {
    symbol: string;
    generatedAt?: string;
    signalMatches?: SignalFilterMatch[];
  }): Promise<SymbolDetailsComponent> {
    await TestBed.configureTestingModule({
      imports: [SymbolDetailsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideTranslateService(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close() {} } },
        { provide: ScreenerService, useValue: {} },
      ],
    }).compileComponents();

    return TestBed.createComponent(SymbolDetailsComponent).componentInstance;
  }

  it('prefers active match velaTimestamp over generatedAt', async () => {
    const m1: SignalFilterMatch = {
      filtro: 'VOLUME_SPIKE',
      timeframe: 'M1',
      velaTimestamp: '2026-11-30T13:32:00',
    };
    const component = await createComponent({
      symbol: 'AAPL',
      generatedAt: '2026-11-30T13:33:05',
      signalMatches: [m1],
    });

    expect(component.markerTime()).toBe(toUtcSeconds('2026-11-30T13:32:00Z'));
  });

  it('uses M15 velaTimestamp after selectTimeframe(m15)', async () => {
    const m1: SignalFilterMatch = {
      filtro: 'VOLUME_SPIKE',
      timeframe: 'M1',
      velaTimestamp: '2026-11-30T13:32:00',
    };
    const m15: SignalFilterMatch = {
      filtro: 'RSI_CROSS',
      timeframe: 'M15',
      velaTimestamp: '2026-11-30T13:15:00',
    };
    const component = await createComponent({
      symbol: 'AAPL',
      generatedAt: '2026-11-30T13:33:05',
      signalMatches: [m1, m15],
    });

    component.selectTimeframe(m15);

    expect(component.markerTime()).toBe(toUtcSeconds('2026-11-30T13:15:00Z'));
  });

  it('falls back to generatedAt when there are no matches', async () => {
    const component = await createComponent({
      symbol: 'AAPL',
      generatedAt: '2026-11-30T13:33:05',
      signalMatches: [],
    });

    expect(component.markerTime()).toBe(toUtcSeconds('2026-11-30T13:33:05Z'));
  });

  it('returns undefined when neither match nor generatedAt is present', async () => {
    const component = await createComponent({
      symbol: 'AAPL',
    });

    expect(component.markerTime()).toBeUndefined();
  });
});
