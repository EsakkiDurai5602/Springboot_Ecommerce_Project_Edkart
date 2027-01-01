package com.edcode.edkart.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Real-time WebSocket sync service with optional Redis Pub/Sub fan-out so clients draining
 * on one Blue/Green instance receive live events triggered on the other.
 * Event payloads contain only non-sensitive sync metadata (topic, userId, action, timestamp).
 */
@Service
public class RealtimeSyncService {

    private static final Logger logger = LoggerFactory.getLogger(RealtimeSyncService.class);

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Map<Long, Set<WebSocketSession>> userSessions = new ConcurrentHashMap<>();
    private final Set<WebSocketSession> allSessions = new CopyOnWriteArraySet<>();
    private final AtomicLong versionCounter = new AtomicLong(1);
    private final String nodeId = UUID.randomUUID().toString();

    @Autowired(required = false)
    private StringRedisTemplate stringRedisTemplate;

    public RealtimeSyncService() {
    }

    // Visible for unit testing
    RealtimeSyncService(StringRedisTemplate stringRedisTemplate) {
        this.stringRedisTemplate = stringRedisTemplate;
    }

    public void register(Long userId, WebSocketSession session) {
        allSessions.add(session);
        if (userId != null) {
            userSessions.computeIfAbsent(userId, k -> new CopyOnWriteArraySet<>()).add(session);
        }
    }

    public void unregister(Long userId, WebSocketSession session) {
        allSessions.remove(session);
        if (userId != null) {
            Set<WebSocketSession> sessions = userSessions.get(userId);
            if (sessions != null) {
                sessions.remove(session);
                if (sessions.isEmpty()) {
                    userSessions.remove(userId);
                }
            }
        }
    }

    public void publishToUser(Long userId, String topic, String action) {
        if (userId == null) return;
        String payload = buildPayload(topic, userId, action);
        deliverLocalUser(userId, payload);
        publishRemote(payload);
    }

    public void publishBroadcast(String topic, String action) {
        String payload = buildPayload(topic, null, action);
        deliverLocalBroadcast(payload);
        publishRemote(payload);
    }

    public void handleRemoteMessage(byte[] rawBody) {
        if (rawBody == null || rawBody.length == 0) {
            return;
        }
        try {
            String json = new String(rawBody, StandardCharsets.UTF_8);
            JsonNode root = objectMapper.readTree(json);
            String originNode = root.path("nodeId").asText("");
            if (nodeId.equals(originNode)) {
                return;
            }
            long userId = root.path("userId").asLong(0L);
            if (userId > 0L) {
                deliverLocalUser(userId, json);
            } else {
                deliverLocalBroadcast(json);
            }
        } catch (Exception ex) {
            logger.warn("Ignoring malformed WebSocket sync Pub/Sub message ({}).", ex.getClass().getSimpleName());
        }
    }

    public int activeConnectionCount() {
        return allSessions.size();
    }

    String getNodeId() {
        return nodeId;
    }

    private void deliverLocalUser(Long userId, String payload) {
        Set<WebSocketSession> sessions = userSessions.get(userId);
        if (sessions == null || sessions.isEmpty()) return;
        sendToSessions(userId, sessions, payload);
    }

    private void deliverLocalBroadcast(String payload) {
        if (allSessions.isEmpty()) return;
        sendToSessions(null, allSessions, payload);
    }

    private void publishRemote(String payload) {
        if (stringRedisTemplate == null) {
            return;
        }
        try {
            stringRedisTemplate.convertAndSend(CatalogCacheService.WS_SYNC_CHANNEL, payload);
        } catch (RuntimeException ex) {
            logger.warn("Redis Pub/Sub publish failed ({}); local delivery completed.", ex.getClass().getSimpleName());
        }
    }

    private String buildPayload(String topic, Long userId, String action) {
        try {
            return objectMapper.writeValueAsString(Map.of(
                    "eventId", UUID.randomUUID().toString(),
                    "nodeId", nodeId,
                    "version", versionCounter.getAndIncrement(),
                    "topic", topic != null ? topic : "ALL",
                    "userId", userId != null ? userId : 0L,
                    "action", action != null ? action : "UPDATED",
                    "timestamp", Instant.now().toString()
            ));
        } catch (Exception e) {
            return "{\"nodeId\":\"" + nodeId + "\",\"topic\":\"ALL\",\"userId\":0,\"action\":\"UPDATED\"}";
        }
    }

    private void sendToSessions(Long scopedUserId, Set<WebSocketSession> sessions, String jsonPayload) {
        TextMessage message = new TextMessage(jsonPayload);
        for (WebSocketSession session : sessions) {
            if (!session.isOpen()) {
                unregister(scopedUserId, session);
                continue;
            }
            try {
                synchronized (session) {
                    session.sendMessage(message);
                }
            } catch (IOException ex) {
                logger.debug("Removing disconnected WebSocket session {}.", session.getId());
                unregister(scopedUserId, session);
            }
        }
    }
}
