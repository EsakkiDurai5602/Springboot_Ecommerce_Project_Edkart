package com.edcode.edkart.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.Cache;
import org.springframework.cache.interceptor.CacheErrorHandler;

/**
 * Fail-open cache error handler so Redis outages or timeouts fall back to the database
 * instead of failing requests with HTTP 500. Logs concise warnings without stack-trace spam,
 * secrets, or PII.
 */
public class FailOpenCacheErrorHandler implements CacheErrorHandler {

    private static final Logger logger = LoggerFactory.getLogger(FailOpenCacheErrorHandler.class);

    @Override
    public void handleCacheGetError(RuntimeException exception, Cache cache, Object key) {
        logWarn("GET", cache, exception);
    }

    @Override
    public void handleCachePutError(RuntimeException exception, Cache cache, Object key, Object value) {
        logWarn("PUT", cache, exception);
    }

    @Override
    public void handleCacheEvictError(RuntimeException exception, Cache cache, Object key) {
        logWarn("EVICT", cache, exception);
    }

    @Override
    public void handleCacheClearError(RuntimeException exception, Cache cache) {
        logWarn("CLEAR", cache, exception);
    }

    private void logWarn(String operation, Cache cache, RuntimeException exception) {
        String cacheName = cache != null ? cache.getName() : "unknown";
        String cause = exception != null ? exception.getClass().getSimpleName() : "RuntimeException";
        logger.warn("Cache {} failed for '{}' ({}); falling back to database.", operation, cacheName, cause);
    }
}
