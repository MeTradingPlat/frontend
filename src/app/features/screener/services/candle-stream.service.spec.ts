import { TestBed } from '@angular/core/testing';
import { CandleStreamService } from './candle-stream.service';
import { AuthService } from '../../../core/auth/auth.service';

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readyState = FakeWebSocket.CONNECTING;
  readonly sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(frame: string): void {
    this.sent.push(frame);
  }

  close(): void {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.();
  }

  open(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  emit(message: unknown): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

function frames(action: string): string[] {
  const socket = FakeWebSocket.instances[0];
  return socket ? socket.sent.filter(frame => JSON.parse(frame).action === action) : [];
}

describe('CandleStreamService', () => {
  let service: CandleStreamService;
  let realWebSocket: typeof WebSocket;

  beforeEach(() => {
    FakeWebSocket.instances = [];
    realWebSocket = window.WebSocket;
    (window as unknown as { WebSocket: unknown }).WebSocket = FakeWebSocket;
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { getToken: () => 'token' } }]
    });
    service = TestBed.inject(CandleStreamService);
  });

  afterEach(() => {
    (window as unknown as { WebSocket: unknown }).WebSocket = realWebSocket;
  });

  it('manda un subscribe por cada consumidor, aunque el par ya este suscrito', () => {
    const socketSubscription = service.subscribe('AAPL', 'M1').subscribe();
    FakeWebSocket.instances[0].open();
    expect(frames('subscribe').length).toBe(1);

    const chartSubscription = service.subscribe('AAPL', 'M1').subscribe();

    expect(frames('subscribe').length).toBe(2);

    socketSubscription.unsubscribe();
    chartSubscription.unsubscribe();
  });

  it('manda el unsubscribe solo cuando se va el ultimo consumidor del par', () => {
    const first = service.subscribe('AAPL', 'M1').subscribe();
    const second = service.subscribe('AAPL', 'M1').subscribe();
    FakeWebSocket.instances[0].open();

    first.unsubscribe();
    expect(frames('unsubscribe').length).toBe(0);

    second.unsubscribe();
    expect(frames('unsubscribe').length).toBe(1);
  });

  it('entrega cada mensaje solo a los consumidores de su symbol:timeframe', () => {
    const m1: unknown[] = [];
    const m5: unknown[] = [];
    const m1Subscription = service.subscribe('AAPL', 'M1').subscribe(message => m1.push(message));
    const m5Subscription = service.subscribe('AAPL', 'M5').subscribe(message => m5.push(message));
    const socket = FakeWebSocket.instances[0];
    socket.open();

    socket.emit({ type: 'bar', symbol: 'AAPL', timeframe: 'M5', bar: { time: 1 } });

    expect(m5.length).toBe(1);
    expect(m1.length).toBe(0);

    m1Subscription.unsubscribe();
    m5Subscription.unsubscribe();
  });
});
