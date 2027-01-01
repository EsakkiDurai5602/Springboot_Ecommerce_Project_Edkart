package com.edcode.edkart.config;

import com.edcode.edkart.dto.ProductDto;
import com.edcode.edkart.dto.SellerPublicProfileDto;
import com.edcode.edkart.services.CatalogCacheService;
import com.edcode.edkart.services.RealtimeSyncService;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CachingConfigurer;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.interceptor.CacheErrorHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.data.redis.serializer.Jackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;
import org.springframework.data.redis.serializer.StringRedisSerializer;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Shared Redis cache-aside and WebSocket Pub/Sub configuration.
 * Uses explicit typed JSON serializers (no polymorphic default typing) and versioned key prefixes.
 */
@Configuration
@EnableCaching
@ConditionalOnProperty(name = "edkart.redis.enabled", havingValue = "true")
public class RedisCacheConfig implements CachingConfigurer {

    @Bean
    public CacheManager cacheManager(RedisConnectionFactory connectionFactory) {
        ObjectMapper cacheObjectMapper = buildSafeCacheObjectMapper();
        RedisCacheConfiguration baseConfig = RedisCacheConfiguration.defaultCacheConfig()
                .disableCachingNullValues()
                .computePrefixWith(cacheName -> CatalogCacheService.KEY_PREFIX + cacheName + "::")
                .serializeKeysWith(RedisSerializationContext.SerializationPair.fromSerializer(new StringRedisSerializer()));

        Map<String, RedisCacheConfiguration> perCacheConfigs = new HashMap<>();
        perCacheConfigs.put(
                CatalogCacheService.CACHE_PRODUCT_BY_ID,
                withTypedJson(baseConfig, cacheObjectMapper, ProductDto.class, Duration.ofMinutes(5))
        );
        perCacheConfigs.put(
                CatalogCacheService.CACHE_PUBLIC_SELLER_PROFILE,
                withTypedJson(baseConfig, cacheObjectMapper, SellerPublicProfileDto.class, Duration.ofMinutes(5))
        );
        perCacheConfigs.put(
                CatalogCacheService.CACHE_CATALOG_FACETS,
                withTypedJson(baseConfig, cacheObjectMapper, Map.class, Duration.ofMinutes(10))
        );
        JavaType productListType = cacheObjectMapper.getTypeFactory().constructCollectionType(List.class, ProductDto.class);
        perCacheConfigs.put(
                CatalogCacheService.CACHE_DISCOUNTED_PRODUCTS,
                baseConfig.entryTtl(Duration.ofMinutes(2))
                        .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(
                                new Jackson2JsonRedisSerializer<>(cacheObjectMapper, productListType)
                        ))
        );
        perCacheConfigs.put(
                CatalogCacheService.CACHE_PRODUCT_LIST,
                withTypedJson(baseConfig, cacheObjectMapper, Map.class, Duration.ofSeconds(90))
        );
        perCacheConfigs.put(
                CatalogCacheService.CACHE_CATALOG_SEARCH,
                withTypedJson(baseConfig, cacheObjectMapper, Map.class, Duration.ofSeconds(90))
        );

        return RedisCacheManager.builder(connectionFactory)
                .cacheDefaults(withTypedJson(baseConfig, cacheObjectMapper, Map.class, Duration.ofSeconds(90)))
                .withInitialCacheConfigurations(perCacheConfigs)
                .build();
    }

    @Override
    public CacheErrorHandler errorHandler() {
        return new FailOpenCacheErrorHandler();
    }

    @Bean
    public RedisMessageListenerContainer redisMessageListenerContainer(
            RedisConnectionFactory connectionFactory,
            RealtimeSyncService realtimeSyncService) {
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connectionFactory);
        container.addMessageListener(
                (message, pattern) -> realtimeSyncService.handleRemoteMessage(message.getBody()),
                new ChannelTopic(CatalogCacheService.WS_SYNC_CHANNEL)
        );
        return container;
    }

    private <T> RedisCacheConfiguration withTypedJson(
            RedisCacheConfiguration baseConfig,
            ObjectMapper objectMapper,
            Class<T> type,
            Duration ttl) {
        return baseConfig.entryTtl(ttl)
                .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(
                        new Jackson2JsonRedisSerializer<>(objectMapper, type)
                ));
    }

    private ObjectMapper buildSafeCacheObjectMapper() {
        ObjectMapper mapper = new ObjectMapper();
        mapper.registerModule(new JavaTimeModule());
        mapper.disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        mapper.disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        return mapper;
    }
}
