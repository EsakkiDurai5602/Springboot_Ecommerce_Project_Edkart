package com.edcode.edkart;

import java.util.UUID;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

public abstract class TestSecurityProperties {

    private static final String JWT_SECRET = randomSecret();
    private static final String INTERNAL_SECRET = randomSecret();

    @DynamicPropertySource
    static void registerSecurityProperties(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> JWT_SECRET);
        registry.add("EDKART_INTERNAL_SECRET", () -> INTERNAL_SECRET);
    }

    private static String randomSecret() {
        return UUID.randomUUID().toString() + UUID.randomUUID();
    }
}
