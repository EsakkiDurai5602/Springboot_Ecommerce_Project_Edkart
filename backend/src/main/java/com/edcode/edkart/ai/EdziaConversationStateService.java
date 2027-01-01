package com.edcode.edkart.ai;

import com.edcode.edkart.config.FailOpenCacheErrorHandler;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.Cache;
import org.springframework.cache.interceptor.CacheErrorHandler;
import org.springframework.cache.support.NoOpCache;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Per-authenticated-user conversational action state store.
 * Primary store: shared Redis under `edkart:v1:ai:ctx:<userId>` (15-minute TTL).
 * Fallback: bounded in-memory map when Redis is disabled (tests/local) or temporarily unavailable.
 */
@Service
public class EdziaConversationStateService {

    public static final String KEY_PREFIX = "edkart:v1:ai:ctx:";
    public static final Duration STATE_TTL = Duration.ofMinutes(15);

    private static final Logger logger = LoggerFactory.getLogger(EdziaConversationStateService.class);
    private static final Cache NO_OP_CACHE = new NoOpCache("edziaAiContext");
    private static final int MAX_FALLBACK_ENTRIES = 1000;

    private record MemoryEntry(EdziaConversationActionState state, long expiresAtMillis) {}

    private final ObjectMapper objectMapper;
    private final CacheErrorHandler errorHandler;
    private final ConcurrentHashMap<Long, MemoryEntry> fallback = new ConcurrentHashMap<>();

    @Autowired(required = false)
    private StringRedisTemplate stringRedisTemplate;

    @Autowired
    public EdziaConversationStateService(ObjectMapper objectMapper) {
        this(objectMapper, new FailOpenCacheErrorHandler(), null);
    }

    public EdziaConversationStateService(
            ObjectMapper objectMapper,
            CacheErrorHandler errorHandler,
            StringRedisTemplate stringRedisTemplate) {
        this.objectMapper = objectMapper;
        this.errorHandler = errorHandler != null ? errorHandler : new FailOpenCacheErrorHandler();
        this.stringRedisTemplate = stringRedisTemplate;
    }

    public static String keyFor(Long userId) {
        return KEY_PREFIX + userId;
    }

    public EdziaConversationActionState getState(Long userId) {
        if (userId == null) {
            return new EdziaConversationActionState();
        }
        if (stringRedisTemplate != null) {
            String key = keyFor(userId);
            try {
                String json = stringRedisTemplate.opsForValue().get(key);
                if (json != null && !json.isBlank()) {
                    return objectMapper.readValue(json, EdziaConversationActionState.class);
                }
            } catch (RuntimeException ex) {
                errorHandler.handleCacheGetError(ex, NO_OP_CACHE, key);
            } catch (Exception ex) {
                logger.warn("EDZIA context deserialization skipped ({}).", ex.getClass().getSimpleName());
            }
        }
        MemoryEntry entry = fallback.get(userId);
        if (entry == null) {
            return new EdziaConversationActionState();
        }
        if (System.currentTimeMillis() > entry.expiresAtMillis()) {
            fallback.remove(userId);
            return new EdziaConversationActionState();
        }
        return entry.state();
    }

    public void saveState(Long userId, EdziaConversationActionState state) {
        if (userId == null || state == null) {
            return;
        }
        putFallback(userId, state);
        if (stringRedisTemplate != null) {
            String key = keyFor(userId);
            try {
                String json = objectMapper.writeValueAsString(state);
                stringRedisTemplate.opsForValue().set(key, json, STATE_TTL);
            } catch (RuntimeException ex) {
                errorHandler.handleCachePutError(ex, NO_OP_CACHE, key, "<ai-ctx>");
            } catch (Exception ex) {
                logger.warn("EDZIA context serialization skipped ({}).", ex.getClass().getSimpleName());
            }
        }
    }

    public void updateLastShown(Long userId, List<EdziaConversationActionState.ShownItem> items) {
        if (userId == null) {
            return;
        }
        EdziaConversationActionState state = getState(userId);
        state.setLastShownItems(items);
        saveState(userId, state);
    }

    public void setPendingAction(Long userId, EdziaConversationActionState.PendingActionState pendingAction) {
        if (userId == null) {
            return;
        }
        EdziaConversationActionState state = getState(userId);
        state.setPendingAction(pendingAction);
        saveState(userId, state);
    }

    public void clearPendingAction(Long userId) {
        if (userId == null) {
            return;
        }
        EdziaConversationActionState state = getState(userId);
        state.setPendingAction(null);
        saveState(userId, state);
    }

    public void clear(Long userId) {
        if (userId == null) {
            return;
        }
        fallback.remove(userId);
        if (stringRedisTemplate != null) {
            String key = keyFor(userId);
            try {
                stringRedisTemplate.delete(key);
            } catch (RuntimeException ex) {
                errorHandler.handleCacheEvictError(ex, NO_OP_CACHE, key);
            }
        }
    }

    private void putFallback(Long userId, EdziaConversationActionState state) {
        if (fallback.size() >= MAX_FALLBACK_ENTRIES) {
            long now = System.currentTimeMillis();
            fallback.entrySet().removeIf(e -> now > e.getValue().expiresAtMillis());
            if (fallback.size() >= MAX_FALLBACK_ENTRIES) {
                fallback.clear();
            }
        }
        fallback.put(userId, new MemoryEntry(state, System.currentTimeMillis() + STATE_TTL.toMillis()));
    }
}
