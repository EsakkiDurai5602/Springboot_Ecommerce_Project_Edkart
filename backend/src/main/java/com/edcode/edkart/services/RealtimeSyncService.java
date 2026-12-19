package com.edcode.edkart.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class RealtimeSyncService {

    private static final Logger logger = LoggerFactory.getLogger(RealtimeSyncService.class);

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Map<Long, Set<WebSocketSession>> userSessions = new ConcurrentHashMap<>();
    private final Set<WebSocketSession> allSessions = new CopyOnWriteArraySet<>();
    private final AtomicLong versionCounter = new AtomicLong(1);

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
        Set<WebSocketSession> sessions = userSessions.get(userId);
        if (sessions == null || sessions.isEmpty()) return;
        String payload = buildPayload(topic, userId, action);
        sendToSessions(sessions, payload);
    }

    public void publishBroadcast(String topic, String action) {
        if (allSessions.isEmpty()) return;
        String payload = buildPayload(topic, null, action);
        sendToSessions(allSessions, payload);
    }

    public int activeConnectionCount() {
        return allSessions.size();
    }

    private String buildPayload(String topic, Long userId, String action) {
        try {
            return objectMapper.writeValueAsString(Map.of(
                    "eventId", UUID.randomUUID().toString(),
                    "version", versionCounter.getAndIncrement(),
                    "topic", topic,
                    "userId", userId != null ? userId : 0L,
                    "action", action != null ? action : "UPDATED",
                    "timestamp", Instant.now().toString()
            ));
        } catch (Exception e) {
            return "{\"topic\":\"" + topic + "\",\"action\":\"UPDATED\"}";
        }
    }

    private void sendToSessions(Set<WebSocketSession> sessions, String jsonPayload) {
        TextMessage message = new TextMessage(jsonPayload);
        for (WebSocketSession session : sessions) {
            if (!session.isOpen()) {
                allSessions.remove(session);
                continue;
            }
            try {
                synchronized (session) {
                    session.sendMessage(message);
                }
            } catch (IOException e) {
                logger.debug("Failed to deliver WebSocket sync event to session {}: {}", session.getId(), e.getMessage());
            }
        }
    }
}
