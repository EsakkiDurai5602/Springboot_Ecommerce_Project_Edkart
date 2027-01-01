package com.edcode.edkart.ai;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Lightweight, PII-free per-session reference context used by {@link EdziaReferenceResolver}
 * and {@link EdziaIntentRouter} to resolve pronouns, ordinals, and confirmation state.
 */
public class EdziaSessionContext {

    private final List<Long> lastProductIds = new ArrayList<>();
    private Long lastSingleProductId;
    private String lastOrderNo;
    private Long lastSellerId;
    private boolean hasPendingConfirmation;
    private String precondition = "";

    public List<Long> getLastProductIds() {
        return Collections.unmodifiableList(lastProductIds);
    }

    public EdziaSessionContext withLastProductIds(List<Long> ids) {
        this.lastProductIds.clear();
        if (ids != null) {
            this.lastProductIds.addAll(ids);
            if (ids.size() == 1) {
                this.lastSingleProductId = ids.get(0);
            }
        }
        return this;
    }

    public Long getLastSingleProductId() { return lastSingleProductId; }
    public EdziaSessionContext withLastSingleProductId(Long id) {
        this.lastSingleProductId = id;
        return this;
    }

    public String getLastOrderNo() { return lastOrderNo; }
    public EdziaSessionContext withLastOrderNo(String orderNo) {
        this.lastOrderNo = orderNo;
        return this;
    }

    public Long getLastSellerId() { return lastSellerId; }
    public EdziaSessionContext withLastSellerId(Long sellerId) {
        this.lastSellerId = sellerId;
        return this;
    }

    public boolean isHasPendingConfirmation() { return hasPendingConfirmation; }
    public EdziaSessionContext withPendingConfirmation(boolean pending) {
        this.hasPendingConfirmation = pending;
        return this;
    }

    public String getPrecondition() { return precondition; }
    public EdziaSessionContext withPrecondition(String precondition) {
        this.precondition = precondition == null ? "" : precondition.trim().toUpperCase();
        return this;
    }
}
