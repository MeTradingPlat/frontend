import { provideHttpClient } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { SymbolDetailsComponent } from './symbol-details.component';
import { ScreenerService } from '../../services/screener.service';
import { SignalFilterMatch } from '../../models/candle.models';
import { SymbolDetails } from '../../models/screener.models';

describe('SymbolDetailsComponent', () => {
  const toUtcSeconds = (isoUtc: string): number =>
    Math.floor(new Date(isoUtc).getTime() / 1000);

  async function createComponent(
    data: {
      symbol: string;
      generatedAt?: string;
      buyPrice?: number;
      signalMatches?: SignalFilterMatch[];
    },
    screenerServiceStub: Partial<ScreenerService> = {}
  ): Promise<SymbolDetailsComponent> {
    await TestBed.configureTestingModule({
      imports: [SymbolDetailsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideTranslateService(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close() {} } },
        { provide: ScreenerService, useValue: screenerServiceStub },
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

      expect(component.velaRangeLabel(m)).toBe('12:25–12:30');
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

  describe('confirmationTimeframe', () => {
    it('returns the timeframe of the last match whose price equals buyPrice', async () => {
      const m5: SignalFilterMatch = { filtro: 'NEW_CANDLE_HIGH_LOW', timeframe: 'M5', velaTimestamp: '2026-11-30T19:45:00', precio: 10.42 };
      const m1: SignalFilterMatch = { filtro: 'RELATIVE_VOLUME', timeframe: 'M1', velaTimestamp: '2026-11-30T19:50:00', precio: 10.33 };
      const component = await createComponent({ symbol: 'QTTB', buyPrice: 10.33, signalMatches: [m5, m1] });

      expect(component.confirmationTimeframe()).toBe('M1');
    });

    it('returns undefined when no match price equals buyPrice', async () => {
      const m: SignalFilterMatch = { filtro: 'VOLUME_SPIKE', timeframe: 'M5', velaTimestamp: '2026-11-30T17:25:00' };
      const component = await createComponent({ symbol: 'AAPL', buyPrice: 142.5, signalMatches: [m] });

      expect(component.confirmationTimeframe()).toBeUndefined();
    });
  });

  describe('formatNumber', () => {
    it('returns N/A for undefined and null', async () => {
      const component = await createComponent({ symbol: 'AAPL' });

      expect(component.formatNumber(undefined)).toBe('N/A');
      expect(component.formatNumber(null as unknown as number)).toBe('N/A');
    });

    it('formats trillions, billions, millions, and normal numbers', async () => {
      const component = await createComponent({ symbol: 'AAPL' });

      expect(component.formatNumber(2.5e12)).toBe('2.50T');
      expect(component.formatNumber(1.5e9)).toBe('1.50B');
      expect(component.formatNumber(3.25e6)).toBe('3.25M');
      expect(component.formatNumber(1234)).toBe((1234).toLocaleString());
    });
  });

  describe('ngOnInit', () => {
    it('sets symbolDetails on success', async () => {
      const mockDetails = { symbol: 'AAPL', description: 'Apple Inc.' } as unknown as SymbolDetails;
      const component = await createComponent(
        { symbol: 'AAPL' },
        { getSymbolDetails: () => of(mockDetails) }
      );

      component.ngOnInit();

      expect(component.symbolDetails()).toEqual(mockDetails);
      expect(component.error()).toBeNull();
      expect(component.maintenance()).toBe(false);
      expect(component.isLoading()).toBe(false);

      component.ngOnDestroy();
    });

    it('sets maintenance when error has codigoError MAINTENANCE', async () => {
      const component = await createComponent(
        { symbol: 'AAPL' },
        { getSymbolDetails: () => throwError(() => ({ codigoError: 'MAINTENANCE' })) }
      );

      component.ngOnInit();

      expect(component.maintenance()).toBe(true);
      expect(component.error()).toBeNull();
      expect(component.isLoading()).toBe(false);

      component.ngOnDestroy();
    });

    it('sets error message on regular error', async () => {
      const component = await createComponent(
        { symbol: 'AAPL' },
        { getSymbolDetails: () => throwError(() => new Error('Network error')) }
      );

      component.ngOnInit();

      expect(component.maintenance()).toBe(false);
      expect(component.error()).toBe('No se pudo cargar la información fundamental del símbolo.');
      expect(component.isLoading()).toBe(false);

      component.ngOnDestroy();
    });
  });
});
