import { HttpErrorResponse } from '@angular/common/http';
import {
  classifyHttpError,
  ErrorSeverity,
  getErrorStatusCode,
  HttpErrorType,
  isClientError,
  isErrorRetryable,
  isNetworkError,
  isServerError,
  isTimeoutError
} from './http-error.util';

/**
 * Unit Tests for http-error.util
 *
 * Tests cover:
 * - 4xx client error classification (400, 401, 403, 404, 408, 409, 429, default)
 * - 5xx server error classification (500, 502, 503, 504, default)
 * - Status 0 HttpErrorResponse (timeout vs network)
 * - Unknown HTTP status codes
 * - Non-HTTP errors (TimeoutError, timeout message, status 0, network message, unknown, null/{})
 * - Helper predicates (isErrorRetryable, isClientError, isServerError, isTimeoutError, isNetworkError, getErrorStatusCode)
 */
describe('http-error.util', () => {
  // ============================================================================
  // classifyHttpError - HttpErrorResponse 4xx
  // ============================================================================

  describe('classifyHttpError - 4xx Client Errors', () => {
    it('should classify 400 Bad Request as non-retryable client error', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 400 }));

      expect(result.type).toBe(HttpErrorType.CLIENT_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(400);
      expect(result.message).toBe('Bad Request');
      expect(result.isRetryable).toBe(false);
    });

    it('should classify 401 Unauthorized with CRITICAL severity', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 401 }));

      expect(result.type).toBe(HttpErrorType.CLIENT_ERROR);
      expect(result.severity).toBe(ErrorSeverity.CRITICAL);
      expect(result.statusCode).toBe(401);
      expect(result.message).toBe('Unauthorized');
      expect(result.isRetryable).toBe(false);
    });

    it('should classify 403 Forbidden as non-retryable client error', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 403 }));

      expect(result.type).toBe(HttpErrorType.CLIENT_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(403);
      expect(result.message).toBe('Forbidden');
      expect(result.isRetryable).toBe(false);
    });

    it('should classify 404 Not Found as non-retryable client error', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 404 }));

      expect(result.type).toBe(HttpErrorType.CLIENT_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(404);
      expect(result.message).toBe('Not Found');
      expect(result.isRetryable).toBe(false);
    });

    it('should classify 408 Request Timeout as retryable client error', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 408 }));

      expect(result.type).toBe(HttpErrorType.CLIENT_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(408);
      expect(result.message).toBe('Client Error (408)');
      expect(result.isRetryable).toBe(true);
    });

    it('should classify 409 Conflict as non-retryable client error', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 409 }));

      expect(result.type).toBe(HttpErrorType.CLIENT_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(409);
      expect(result.message).toBe('Conflict');
      expect(result.isRetryable).toBe(false);
    });

    it('should classify 429 Too Many Requests as retryable with WARNING severity', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 429 }));

      expect(result.type).toBe(HttpErrorType.CLIENT_ERROR);
      expect(result.severity).toBe(ErrorSeverity.WARNING);
      expect(result.statusCode).toBe(429);
      expect(result.message).toBe('Too Many Requests');
      expect(result.isRetryable).toBe(true);
    });

    it('should classify other 4xx status codes using default branch', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 422 }));

      expect(result.type).toBe(HttpErrorType.CLIENT_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(422);
      expect(result.message).toBe('Client Error (422)');
      expect(result.isRetryable).toBe(false);
    });
  });

  // ============================================================================
  // classifyHttpError - HttpErrorResponse 5xx
  // ============================================================================

  describe('classifyHttpError - 5xx Server Errors', () => {
    it('should classify 500 Internal Server Error as retryable', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 500 }));

      expect(result.type).toBe(HttpErrorType.SERVER_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(500);
      expect(result.message).toBe('Internal Server Error');
      expect(result.isRetryable).toBe(true);
    });

    it('should classify 502 Bad Gateway as retryable', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 502 }));

      expect(result.type).toBe(HttpErrorType.SERVER_ERROR);
      expect(result.statusCode).toBe(502);
      expect(result.message).toBe('Bad Gateway');
      expect(result.isRetryable).toBe(true);
    });

    it('should classify 503 Service Unavailable as retryable', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 503 }));

      expect(result.type).toBe(HttpErrorType.SERVER_ERROR);
      expect(result.statusCode).toBe(503);
      expect(result.message).toBe('Service Unavailable');
      expect(result.isRetryable).toBe(true);
    });

    it('should classify 504 Gateway Timeout as retryable', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 504 }));

      expect(result.type).toBe(HttpErrorType.SERVER_ERROR);
      expect(result.statusCode).toBe(504);
      expect(result.message).toBe('Gateway Timeout');
      expect(result.isRetryable).toBe(true);
    });

    it('should classify other 5xx status codes using default branch', () => {
      const result = classifyHttpError(new HttpErrorResponse({ status: 501 }));

      expect(result.type).toBe(HttpErrorType.SERVER_ERROR);
      expect(result.statusCode).toBe(501);
      expect(result.message).toBe('Server Error (501)');
      expect(result.isRetryable).toBe(true);
    });
  });

  // ============================================================================
  // classifyHttpError - HttpErrorResponse Status 0 & Unknown Status
  // ============================================================================

  describe('classifyHttpError - Status 0 and Unknown HTTP Status', () => {
    it('should classify status 0 with timeout message as TIMEOUT with statusCode 0', () => {
      const error = new HttpErrorResponse({ status: 0, statusText: 'timeout' });
      const result = classifyHttpError(error);

      expect(result.type).toBe(HttpErrorType.TIMEOUT);
      expect(result.severity).toBe(ErrorSeverity.WARNING);
      expect(result.statusCode).toBe(0);
      expect(result.message).toBe('Request timeout');
      expect(result.isRetryable).toBe(true);
    });

    it('should classify status 0 without timeout message as NETWORK_ERROR with statusCode 0', () => {
      const error = new HttpErrorResponse({ status: 0 });
      const result = classifyHttpError(error);

      expect(result.type).toBe(HttpErrorType.NETWORK_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(0);
      expect(result.message).toBe('Network error');
      expect(result.isRetryable).toBe(true);
    });

    it('should classify non-4xx/5xx/0 HTTP status as UNKNOWN and non-retryable', () => {
      const error = new HttpErrorResponse({ status: 302, statusText: 'Found' });
      const result = classifyHttpError(error);

      expect(result.type).toBe(HttpErrorType.UNKNOWN);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBe(302);
      expect(result.isRetryable).toBe(false);
    });
  });

  // ============================================================================
  // classifyHttpError - Non-HTTP Errors
  // ============================================================================

  describe('classifyHttpError - Non-HTTP Errors', () => {
    it('should classify error with name TimeoutError as TIMEOUT', () => {
      const result = classifyHttpError({ name: 'TimeoutError' });

      expect(result.type).toBe(HttpErrorType.TIMEOUT);
      expect(result.severity).toBe(ErrorSeverity.WARNING);
      expect(result.statusCode).toBeUndefined();
      expect(result.isRetryable).toBe(true);
    });

    it('should classify error with timeout in message as TIMEOUT', () => {
      const result = classifyHttpError(new Error('Request timeout exceeded'));

      expect(result.type).toBe(HttpErrorType.TIMEOUT);
      expect(result.isRetryable).toBe(true);
    });

    it('should classify non-HTTP error with status 0 as NETWORK_ERROR', () => {
      const result = classifyHttpError({ status: 0 });

      expect(result.type).toBe(HttpErrorType.NETWORK_ERROR);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.statusCode).toBeUndefined();
      expect(result.isRetryable).toBe(true);
    });

    it('should classify non-HTTP error with network in message as NETWORK_ERROR', () => {
      const result = classifyHttpError(new Error('network connection lost'));

      expect(result.type).toBe(HttpErrorType.NETWORK_ERROR);
      expect(result.isRetryable).toBe(true);
    });

    it('should classify generic Error as UNKNOWN and non-retryable', () => {
      const result = classifyHttpError(new Error('Unexpected failure'));

      expect(result.type).toBe(HttpErrorType.UNKNOWN);
      expect(result.severity).toBe(ErrorSeverity.ERROR);
      expect(result.message).toBe('Unexpected failure');
      expect(result.isRetryable).toBe(false);
    });

    it('should classify null and empty object as UNKNOWN and non-retryable', () => {
      const nullResult = classifyHttpError(null);
      const emptyResult = classifyHttpError({});

      expect(nullResult.type).toBe(HttpErrorType.UNKNOWN);
      expect(nullResult.message).toBe('Unknown error');
      expect(nullResult.isRetryable).toBe(false);

      expect(emptyResult.type).toBe(HttpErrorType.UNKNOWN);
      expect(emptyResult.message).toBe('Unknown error');
      expect(emptyResult.isRetryable).toBe(false);
    });
  });

  // ============================================================================
  // Helper Predicates and Status Code Extraction
  // ============================================================================

  describe('Helper Functions', () => {
    it('isErrorRetryable should match classified isRetryable', () => {
      expect(isErrorRetryable(new HttpErrorResponse({ status: 400 }))).toBe(false);
      expect(isErrorRetryable(new HttpErrorResponse({ status: 404 }))).toBe(false);
      expect(isErrorRetryable(new HttpErrorResponse({ status: 408 }))).toBe(true);
      expect(isErrorRetryable(new HttpErrorResponse({ status: 429 }))).toBe(true);
      expect(isErrorRetryable(new HttpErrorResponse({ status: 500 }))).toBe(true);
      expect(isErrorRetryable(new HttpErrorResponse({ status: 503 }))).toBe(true);
      expect(isErrorRetryable(new HttpErrorResponse({ status: 0 }))).toBe(true);
      expect(isErrorRetryable({ name: 'TimeoutError' })).toBe(true);
      expect(isErrorRetryable(new Error('network error'))).toBe(true);
      expect(isErrorRetryable(null)).toBe(false);
      expect(isErrorRetryable({})).toBe(false);
    });

    it('isClientError should return true only for 4xx errors', () => {
      expect(isClientError(new HttpErrorResponse({ status: 404 }))).toBe(true);
      expect(isClientError(new HttpErrorResponse({ status: 500 }))).toBe(false);
    });

    it('isServerError should return true only for 5xx errors', () => {
      expect(isServerError(new HttpErrorResponse({ status: 500 }))).toBe(true);
      expect(isServerError(new HttpErrorResponse({ status: 404 }))).toBe(false);
    });

    it('isTimeoutError should return true only for timeout errors', () => {
      expect(isTimeoutError({ name: 'TimeoutError' })).toBe(true);
      expect(isTimeoutError(new HttpErrorResponse({ status: 0, statusText: 'timeout' }))).toBe(true);
      expect(isTimeoutError(new HttpErrorResponse({ status: 0 }))).toBe(false);
    });

    it('isNetworkError should return true only for network errors', () => {
      expect(isNetworkError(new HttpErrorResponse({ status: 0 }))).toBe(true);
      expect(isNetworkError(new Error('network down'))).toBe(true);
      expect(isNetworkError(new HttpErrorResponse({ status: 500 }))).toBe(false);
    });

    it('getErrorStatusCode should return status for HttpErrorResponse and null otherwise', () => {
      expect(getErrorStatusCode(new HttpErrorResponse({ status: 404 }))).toBe(404);
      expect(getErrorStatusCode(new HttpErrorResponse({ status: 0 }))).toBe(0);
      expect(getErrorStatusCode(new Error('Generic error'))).toBeNull();
      expect(getErrorStatusCode(null)).toBeNull();
    });
  });
});
