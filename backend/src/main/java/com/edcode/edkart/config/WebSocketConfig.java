package com.edcode.edkart.config;

import com.edcode.edkart.security.JwtUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.HandshakeInterceptor;

import java.util.Map;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    @Autowired
    private SyncWebSocketHandler syncWebSocketHandler;

    @Autowired
    private JwtUtil jwtUtil;

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(syncWebSocketHandler, "/ws/sync")
                .addInterceptors(new HandshakeInterceptor() {
                    @Override
                    public boolean beforeHandshake(
                            ServerHttpRequest request,
                            ServerHttpResponse response,
                            WebSocketHandler wsHandler,
                            Map<String, Object> attributes) {
                        String token = null;
                        if (request instanceof ServletServerHttpRequest servletRequest) {
                            token = servletRequest.getServletRequest().getParameter("token");
                            if (token == null || token.isBlank()) {
                                String authHeader = servletRequest.getServletRequest().getHeader("Authorization");
                                if (authHeader != null && authHeader.startsWith("Bearer ")) {
                                    token = authHeader.substring(7).trim();
                                }
                            }
                        }
                        if (token == null || token.isBlank()) {
                            return false;
                        }
                        String email = jwtUtil.extractEmailIfValid(token);
                        if (email == null) {
                            return false;
                        }
                        Long userId = jwtUtil.extractUserId(token);
                        if (userId == null) {
                            return false;
                        }
                        attributes.put("userId", userId);
                        attributes.put("email", email);
                        return true;
                    }

                    @Override
                    public void afterHandshake(
                            ServerHttpRequest request,
                            ServerHttpResponse response,
                            WebSocketHandler wsHandler,
                            Exception exception) {
                    }
                })
                .setAllowedOriginPatterns("*");
    }
}
