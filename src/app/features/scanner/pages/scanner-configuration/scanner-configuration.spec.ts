import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ScannerConfiguration } from './scanner-configuration';

describe('ScannerConfiguration', () => {
  let component: ScannerConfiguration;
  let fixture: ComponentFixture<ScannerConfiguration>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScannerConfiguration],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService(),
        {
          provide: ActivatedRoute,
          useValue: {
            params: of({}),
            paramMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({}) }
          }
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ScannerConfiguration);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
