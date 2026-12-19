package com.edcode.edkart.config;

import com.edcode.edkart.services.RealtimeSyncService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
public class SyncWebSocketHandler extends TextWebSocketHandler {

    @Autowired
    private RealtimeSyncService realtimeSyncService;

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        Long userId = (Long) session.getAttributes().get("userId");
        realtimeSyncService.register(userId, session);
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        String payload = message.getPayload();
        if ("ping".equalsIgnoreCase(payload != null ? payload.trim() : "")) {
            synchronized (session) {
                session.sendMessage(new TextMessage("{\"type\":\"pong\"}"));
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        Long userId = (Long) session.getAttributes().get("userId");
        realtimeSyncService.unregister(userId, session);
    }
}
