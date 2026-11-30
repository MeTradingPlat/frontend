import { provideHttpClient } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideTranslateService } from '@ngx-translate/core';
import { SymbolDetailsComponent } from './symbol-details.component';
import { ScreenerService } from '../../services/screener.service';
import { SignalFilterMatch } from '../../models/candle.models';

describe('SymbolDetailsComponent', () => {
  const toUtcSeconds = (isoUtc: string): number =>
    Math.floor(new Date(isoUtc).getTime() / 1000);

  async function createComponent(data: {
    symbol: string;
    generatedAt?: string;
    buyPrice?: number;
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

  describe('markerTime', () => {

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

  describe('matchPrice', () => {
    it('returns match precio when present', async () => {
      const m: SignalFilterMatch = {
        filtro: 'VOLUME_SPIKE',
        timeframe: 'M5',
        velaTimestamp: '2026-11-30T17:25:00',
        precio: 142.35,
      };
      const component = await createComponent({
        symbol: 'AAPL',
        buyPrice: 142.5,
        signalMatches: [m],
      });

      expect(component.matchPrice(m)).toBe(142.35);
    });

    it('falls back to data.buyPrice when match precio is missing', async () => {
      const m: SignalFilterMatch = {
        filtro: 'VOLUME_SPIKE',
        timeframe: 'M5',
        velaTimestamp: '2026-11-30T17:25:00',
      };
      const component = await createComponent({
        symbol: 'AAPL',
        buyPrice: 142.5,
        signalMatches: [m],
      });

      expect(component.matchPrice(m)).toBe(142.5);
    });
  });

  describe('velaRangeLabel', () => {
    it('formats intraday M5 candle open-close range in New York time', async () => {
      const m: SignalFilterMatch = {
        filtro: 'VOLUME_SPIKE',
        timeframe: 'M5',
        velaTimestamp: '2026-11-30T17:25:00',
      };
      const component = await createComponent({
        symbol: 'AAPL',
        signalMatches: [m],
      });

      expect(component.velaRangeLabel(m)).toBe('12:25–12:30 ET');
    });

    it('formats calendar D1 candle as UTC session date', async () => {
      const m: SignalFilterMatch = {
        filtro: 'DAILY_BREAKOUT',
        timeframe: 'D1',
        velaTimestamp: '2026-11-30T00:00:00',
      };
      const component = await createComponent({
        symbol: 'AAPL',
        signalMatches: [m],
      });

      expect(component.velaRangeLabel(m)).toBe('30/11/2026');
    });

    it('formats calendar W1 candle in UTC without shifting to previous day in New York time', async () => {
      const m: SignalFilterMatch = {
        filtro: 'WEEKLY_BREAKOUT',
        timeframe: 'W1',
        velaTimestamp: '2026-11-30T05:00:00',
      };
      const component = await createComponent({
        symbol: 'AAPL',
        signalMatches: [m],
      });

      expect(component.velaRangeLabel(m)).toBe('30/11/2026');
    });
  });
});
