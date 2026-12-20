package com.edcode.edkart.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

@ControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger logger = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    public static class ErrorResponse {
        private final LocalDateTime timestamp;
        private final int status;
        private final String error;
        private final String message;
        private final String path;

        public ErrorResponse(HttpStatus status, String message, String path) {
            this.timestamp = LocalDateTime.now();
            this.status = status.value();
            this.error = status.getReasonPhrase();
            this.message = message;
            this.path = path;
        }

        public LocalDateTime getTimestamp() { return timestamp; }
        public int getStatus() { return status; }
        public String getError() { return error; }
        public String getMessage() { return message; }
        public String getPath() { return path; }
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidationExceptions(
            MethodArgumentNotValidException ex, WebRequest request) {
        logger.warn("Validation error on request {}", request.getDescription(false));
        Map<String, Object> body = new HashMap<>();
        body.put("timestamp", LocalDateTime.now());
        body.put("status", HttpStatus.BAD_REQUEST.value());
        body.put("error", HttpStatus.BAD_REQUEST.getReasonPhrase());
        body.put("path", request.getDescription(false).replace("uri=", ""));

        Map<String, String> errors = new HashMap<>();
        ex.getBindingResult().getAllErrors().forEach(error -> {
            String key = (error instanceof FieldError fe) ? fe.getField() : error.getObjectName();
            errors.put(key, error.getDefaultMessage());
        });
        body.put("validationErrors", errors);
        body.put("message", "Validation failed for one or more fields");

        return new ResponseEntity<>(body, HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponse> handleNoResourceFound(
            NoResourceFoundException ex, WebRequest request) {
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.NOT_FOUND,
                        "Resource not found: " + ex.getResourcePath(),
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.NOT_FOUND
        );
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleAuthenticationException(
            AuthenticationException ex, WebRequest request) {
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.UNAUTHORIZED,
                        "Authentication failed: " + ex.getMessage(),
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.UNAUTHORIZED
        );
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(
            AccessDeniedException ex, WebRequest request) {
        logger.warn("Access denied on request {}: {}", request.getDescription(false), ex.getMessage());
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.FORBIDDEN,
                        "Access Denied: " + ex.getMessage(),
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.FORBIDDEN
        );
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleMalformedJson(
            HttpMessageNotReadableException ex, WebRequest request) {
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.BAD_REQUEST,
                        "Invalid request payload. Please verify your input and try again.",
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.BAD_REQUEST
        );
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> handleTypeMismatch(
            MethodArgumentTypeMismatchException ex, WebRequest request) {
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.BAD_REQUEST,
                        "Invalid value provided for parameter '" + ex.getName() + "'.",
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.BAD_REQUEST
        );
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ErrorResponse> handleMissingParam(
            MissingServletRequestParameterException ex, WebRequest request) {
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.BAD_REQUEST,
                        "Missing required parameter '" + ex.getParameterName() + "'.",
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.BAD_REQUEST
        );
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorResponse> handleMethodNotSupported(
            HttpRequestMethodNotSupportedException ex, WebRequest request) {
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.METHOD_NOT_ALLOWED,
                        "HTTP method " + ex.getMethod() + " is not supported for this endpoint.",
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.METHOD_NOT_ALLOWED
        );
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleDataIntegrity(
            DataIntegrityViolationException ex, WebRequest request) {
        logger.warn("Data integrity conflict on {}: {}", request.getDescription(false), ex.getMostSpecificCause().getMessage());
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.CONFLICT,
                        "This record already exists or is referenced by existing data. Please refresh and try again.",
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.CONFLICT
        );
    }

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<ErrorResponse> handleOptimisticLock(
            ObjectOptimisticLockingFailureException ex, WebRequest request) {
        logger.warn("Concurrent update conflict on {}", request.getDescription(false));
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.CONFLICT,
                        "This item was updated by another request at the same time. Please refresh and retry.",
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.CONFLICT
        );
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleIllegalArgument(
            IllegalArgumentException ex, WebRequest request) {
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.BAD_REQUEST,
                        ex.getMessage(),
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.BAD_REQUEST
        );
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> handleMaxUploadSize(
            MaxUploadSizeExceededException ex, WebRequest request) {
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.BAD_REQUEST,
                        "Uploaded image exceeds the maximum 6 MB file / 10 MB request limit.",
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.BAD_REQUEST
        );
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ErrorResponse> handleResponseStatusException(
            ResponseStatusException ex, WebRequest request) {
        HttpStatus status = HttpStatus.resolve(ex.getStatusCode().value());
        if (status == null) {
            status = HttpStatus.BAD_REQUEST;
        }
        String message = ex.getReason() != null ? ex.getReason() : status.getReasonPhrase();
        return new ResponseEntity<>(
                new ErrorResponse(status, message, request.getDescription(false).replace("uri=", "")),
                status
        );
    }

    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<ErrorResponse> handleRuntimeExceptions(
            RuntimeException ex, WebRequest request) {
        logger.error("RuntimeException handled on request {}: {}", request.getDescription(false), ex.getMessage());
        HttpStatus status = HttpStatus.INTERNAL_SERVER_ERROR;
        String message = ex.getMessage();

        if (message != null && (message.contains("not found") || message.contains("Not Found"))) {
            status = HttpStatus.NOT_FOUND;
        } else if (message != null && (message.contains("Forbidden") || message.contains("does not belong to this seller") || message.contains("Access Denied"))) {
            status = HttpStatus.FORBIDDEN;
        } else if (message != null && (message.contains("Unauthorized") || message.contains("Invalid email or password") || message.contains("Invalid internal service token"))) {
            status = HttpStatus.UNAUTHORIZED;
        } else if (message != null && message.contains("wait 30 seconds")) {
            status = HttpStatus.TOO_MANY_REQUESTS;
        } else if (message != null && (message.contains("invalid") || message.contains("Invalid")
                || message.contains("bad request") || message.contains("already registered")
                || message.contains("expired") || message.contains("Too many failed")
                || message.contains("No active verification") || message.contains("Razorpay")
                || message.contains("Signature") || message.contains("Insufficient stock")
                || message.contains("Cannot") || message.contains("exceeds")
                || message.contains("out of stock") || message.contains("Quantity"))) {
            status = HttpStatus.BAD_REQUEST;
        }

        String safeMessage = (status == HttpStatus.INTERNAL_SERVER_ERROR)
                ? "An unexpected internal error occurred."
                : message;

        return new ResponseEntity<>(
                new ErrorResponse(status, safeMessage, request.getDescription(false).replace("uri=", "")),
                status
        );
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleAllExceptions(
            Exception ex, WebRequest request) {
        logger.error("Unhandled Exception on request {}", request.getDescription(false), ex);
        return new ResponseEntity<>(
                new ErrorResponse(
                        HttpStatus.INTERNAL_SERVER_ERROR,
                        "An unexpected internal error occurred.",
                        request.getDescription(false).replace("uri=", "")
                ),
                HttpStatus.INTERNAL_SERVER_ERROR
        );
    }
}
