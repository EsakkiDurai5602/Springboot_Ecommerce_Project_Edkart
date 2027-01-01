package com.edcode.edkart.security;

import com.edcode.edkart.services.CatalogCacheService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Distributed fixed-window rate limiter backed by atomic Redis INCR + PEXPIRE.
 * Falls back safely to a bounded in-memory counter if Redis is unavailable or disabled.
 * Client IP values are SHA-256 hashed in Redis keys; tokens and auth headers are never logged.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Logger logger = LoggerFactory.getLogger(RateLimitFilter.class);

    private static final long WINDOW_MS = 60_000L;
    private static final int AUTH_LIMIT_PER_MIN = 60;
    private static final int INTERNAL_LIMIT_PER_MIN = 300;
    private static final int FALLBACK_MAX_ENTRIES = 10_000;

    private static final DefaultRedisScript<Long> ATOMIC_INCREMENT_SCRIPT = new DefaultRedisScript<>(
            "local c = redis.call('INCR', KEYS[1]); " +
            "if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); end; " +
            "return c;",
            Long.class
    );

    private record WindowCounter(long windowStart, AtomicInteger count) {}

    private final Map<String, WindowCounter> fallbackCounters = new ConcurrentHashMap<>();

    @Autowired(required = false)
    private StringRedisTemplate stringRedisTemplate;

    public RateLimitFilter() {
    }

    // Visible for unit testing
    RateLimitFilter(StringRedisTemplate stringRedisTemplate) {
        this.stringRedisTemplate = stringRedisTemplate;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String path = request.getRequestURI();
        int limit = resolveLimit(path);
        if (limit <= 0) {
            filterChain.doFilter(request, response);
            return;
        }

        String bucket = path.startsWith("/api/internal") ? "internal" : "auth";
        String clientHash = CatalogCacheService.sha256Prefix(resolveClientIp(request), 16);
        String redisKey = CatalogCacheService.KEY_PREFIX + "rl:" + bucket + ":" + clientHash;

        long count = incrementCounter(redisKey);
        if (count > limit) {
            response.setStatus(429);
            response.setContentType("application/json");
            response.getWriter().write("{\"error\":\"Too Many Requests\",\"message\":\"Rate limit exceeded. Please retry shortly.\"}");
            return;
        }

        filterChain.doFilter(request, response);
    }

    long incrementCounter(String redisKey) {
        if (stringRedisTemplate != null) {
            try {
                Long value = stringRedisTemplate.execute(
                        ATOMIC_INCREMENT_SCRIPT,
                        List.of(redisKey),
                        String.valueOf(WINDOW_MS)
                );
                if (value != null) {
                    return value;
                }
            } catch (RuntimeException ex) {
                logger.warn("Redis rate limiter unavailable ({}); falling back to local counter.", ex.getClass().getSimpleName());
            }
        }
        return incrementFallback(redisKey);
    }

    private int incrementFallback(String key) {
        long now = System.currentTimeMillis();
        if (fallbackCounters.size() >= FALLBACK_MAX_ENTRIES) {
            fallbackCounters.entrySet().removeIf(e -> (now - e.getValue().windowStart()) >= WINDOW_MS);
            if (fallbackCounters.size() >= FALLBACK_MAX_ENTRIES) {
                fallbackCounters.clear();
            }
        }
        WindowCounter counter = fallbackCounters.compute(key, (k, existing) -> {
            if (existing == null || (now - existing.windowStart()) >= WINDOW_MS) {
                return new WindowCounter(now, new AtomicInteger(1));
            }
            existing.count().incrementAndGet();
            return existing;
        });
        return counter.count().get();
    }

    private int resolveLimit(String path) {
        if (path == null) return 0;
        if (path.startsWith("/api/auth/login") || path.startsWith("/api/auth/register")
                || path.startsWith("/api/auth/signup") || path.startsWith("/api/auth/forgot-password")) {
            return AUTH_LIMIT_PER_MIN;
        }
        if (path.startsWith("/api/internal/")) {
            return INTERNAL_LIMIT_PER_MIN;
        }
        return 0;
    }

    private String resolveClientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
