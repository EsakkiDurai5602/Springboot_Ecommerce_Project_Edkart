package com.edcode.edkart.repository;

import com.edcode.edkart.entity.RefundWebhookEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefundWebhookEventRepository extends JpaRepository<RefundWebhookEvent, Long> {
    boolean existsByProviderEventId(String providerEventId);
}
