package com.edcode.edkart.ai;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Serializable, PII-free server-side conversational action state persisted per authenticated user
 * in shared Redis under `edkart:v1:ai:ctx:<userId>` (15-minute TTL) with in-memory fallback.
 */
public class EdziaConversationActionState {

    public static class ShownItem {
        private int index;
        private Long productId;
        private String title;
        private String source; // CATALOG | CART | WISHLIST | ORDER

        public ShownItem() {
        }

        public ShownItem(int index, Long productId, String title, String source) {
            this.index = index;
            this.productId = productId;
            this.title = title;
            this.source = source;
        }

        public int getIndex() { return index; }
        public void setIndex(int index) { this.index = index; }
        public Long getProductId() { return productId; }
        public void setProductId(Long productId) { this.productId = productId; }
        public String getTitle() { return title; }
        public void setTitle(String title) { this.title = title; }
        public String getSource() { return source; }
        public void setSource(String source) { this.source = source; }
    }

    public static class PendingActionState {
        private String toolName;
        private List<Long> targetProductIds = new ArrayList<>();
        private String source;
        private boolean awaitingConfirmation;

        public PendingActionState() {
        }

        public PendingActionState(String toolName, List<Long> targetProductIds, String source, boolean awaitingConfirmation) {
            this.toolName = toolName;
            this.targetProductIds = targetProductIds == null ? new ArrayList<>() : new ArrayList<>(targetProductIds);
            this.source = source;
            this.awaitingConfirmation = awaitingConfirmation;
        }

        public String getToolName() { return toolName; }
        public void setToolName(String toolName) { this.toolName = toolName; }
        public List<Long> getTargetProductIds() { return targetProductIds; }
        public void setTargetProductIds(List<Long> targetProductIds) {
            this.targetProductIds = targetProductIds == null ? new ArrayList<>() : new ArrayList<>(targetProductIds);
        }
        public String getSource() { return source; }
        public void setSource(String source) { this.source = source; }
        public boolean isAwaitingConfirmation() { return awaitingConfirmation; }
        public void setAwaitingConfirmation(boolean awaitingConfirmation) { this.awaitingConfirmation = awaitingConfirmation; }
    }

    private List<ShownItem> lastShownItems = new ArrayList<>();
    private PendingActionState pendingAction;

    public List<ShownItem> getLastShownItems() {
        return lastShownItems == null ? Collections.emptyList() : lastShownItems;
    }

    public void setLastShownItems(List<ShownItem> lastShownItems) {
        this.lastShownItems = lastShownItems == null ? new ArrayList<>() : new ArrayList<>(lastShownItems);
    }

    public PendingActionState getPendingAction() {
        return pendingAction;
    }

    public void setPendingAction(PendingActionState pendingAction) {
        this.pendingAction = pendingAction;
    }
}
