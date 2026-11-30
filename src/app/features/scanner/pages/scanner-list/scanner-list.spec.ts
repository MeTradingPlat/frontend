import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { ScannerList } from './scanner-list';

describe('ScannerList', () => {
  let component: ScannerList;
  let fixture: ComponentFixture<ScannerList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScannerList],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService()
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ScannerList);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
