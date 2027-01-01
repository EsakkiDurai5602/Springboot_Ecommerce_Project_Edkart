package com.edcode.edkart.embedding;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Locale;

/**
 * Sanitizes public search queries and catalog text before hashing or sending to the embedding API,
 * and generates privacy-safe versioned Redis keys containing SHA-256 digests only.
 */
public final class QueryTextSanitizer {

    public static final String EMBEDDING_KEY_PREFIX = "edkart:v1:emb:";
    private static final int DEFAULT_MAX_QUERY_LENGTH = 500;

    private QueryTextSanitizer() {
    }

    public static String sanitize(String raw, int maxLength) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        int limit = maxLength > 0 ? maxLength : DEFAULT_MAX_QUERY_LENGTH;
        StringBuilder cleaned = new StringBuilder(Math.min(raw.length(), limit));
        boolean prevSpace = false;

        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (Character.isISOControl(ch)) {
                if (!prevSpace && cleaned.length() > 0 && (ch == '\n' || ch == '\r' || ch == '\t')) {
                    cleaned.append(' ');
                    prevSpace = true;
                }
                continue;
            }
            if (Character.isWhitespace(ch)) {
                if (!prevSpace && cleaned.length() > 0) {
                    cleaned.append(' ');
                    prevSpace = true;
                }
                continue;
            }
            cleaned.append(ch);
            prevSpace = false;
            if (cleaned.length() >= limit) {
                break;
            }
        }
        return cleaned.toString().trim();
    }

    public static String normalizeForCacheKey(String sanitized) {
        return sanitize(sanitized, DEFAULT_MAX_QUERY_LENGTH).toLowerCase(Locale.ROOT);
    }

    public static String buildRedisKey(String normalizedQuery) {
        return EMBEDDING_KEY_PREFIX + sha256Hex(normalizedQuery);
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest((input == null ? "" : input).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable for embedding cache key hashing", ex);
        }
    }
}
