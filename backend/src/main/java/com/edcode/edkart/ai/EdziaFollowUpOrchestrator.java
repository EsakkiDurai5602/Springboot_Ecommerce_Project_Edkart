package com.edcode.edkart.ai;

import com.edcode.edkart.services.WishlistService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Deterministic multi-turn orchestrator executing cart, wishlist, and follow-up commands
 * with explicit `authenticatedUserId` + `role` propagation (never relying on ThreadLocal
 * SecurityContext across async boundaries).
 */
@Service
public class EdziaFollowUpOrchestrator {

    private static final Logger logger = LoggerFactory.getLogger(EdziaFollowUpOrchestrator.class);

    private static final Pattern FOLLOW_UP_ALL_OR_BOTH = Pattern.compile(
            "^(?:(?:yes|yeah|yep|sure|ok|okay|please)[,\\s]+)?(?:remove\\s+|delete\\s+|move\\s+|copy\\s+)?(?:both|all\\s+of\\s+them|both\\s+of\\s+them|all|everything|yes|do\\s+it)(?:\\s+(?:please|now))?[!.]*$",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern FOLLOW_UP_FIRST = Pattern.compile(
            "^(?:(?:remove|delete|move|copy)\\s+)?(?:the\\s+)?(?:first|1st)(?:\\s+one)?(?:\\s+please)?[!.]*$",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern FOLLOW_UP_SECOND = Pattern.compile(
            "^(?:(?:remove|delete|move|copy)\\s+)?(?:the\\s+)?(?:second|2nd)(?:\\s+one)?(?:\\s+please)?[!.]*$",
            Pattern.CASE_INSENSITIVE
    );

    @Autowired
    private EdziaCompositeService compositeService;

    @Autowired
    private EdziaConversationStateService stateService;

    @Autowired
    private WishlistService wishlistService;

    @Autowired
    private EdziaIntentRouter intentRouter;

    public EdziaToolResponse executeTurn(Long authenticatedUserId, String role, String rawQuery) {
        if (authenticatedUserId == null || authenticatedUserId <= 0) {
            return EdziaToolResponse.forbidden("NONE", "Authentication is required to access your shopping records.");
        }
        String normRole = EdziaToolRegistry.normalizeRole(role);
        String query = rawQuery == null ? "" : rawQuery.trim();
        String text = query.toLowerCase(Locale.ROOT);

        try {
            EdziaConversationActionState state = stateService.getState(authenticatedUserId);

            // 1. Resolve pendingAction / follow-up BEFORE stateless keyword routing
            EdziaConversationActionState.PendingActionState pending = state.getPendingAction();
            if (pending != null && pending.isAwaitingConfirmation()) {
                List<Long> selectedIds = resolveFollowUpTargetIds(text, pending.getTargetProductIds());
                if (selectedIds != null) {
                    return executePendingAction(authenticatedUserId, pending.getToolName(), selectedIds);
                }
            }

            // 2. Direct follow-up against lastShownItems when user says "remove both" / "remove the first one"
            if (!state.getLastShownItems().isEmpty()
                    && (text.startsWith("remove ") || text.startsWith("delete "))
                    && (FOLLOW_UP_ALL_OR_BOTH.matcher(text).matches()
                    || FOLLOW_UP_FIRST.matcher(text).matches()
                    || FOLLOW_UP_SECOND.matcher(text).matches())) {
                List<Long> shownIds = state.getLastShownItems().stream()
                        .filter(it -> "WISHLIST".equalsIgnoreCase(it.getSource()) && it.getProductId() != null)
                        .map(EdziaConversationActionState.ShownItem::getProductId)
                        .toList();
                List<Long> selected = resolveFollowUpTargetIds(text, shownIds);
                if (selected != null && !selected.isEmpty()) {
                    return compositeService.removeFromWishlist(authenticatedUserId, selected);
                }
            }

            // 3. Stateless route with explicit user identity & context
            EdziaSessionContext ctx = new EdziaSessionContext()
                    .withPendingConfirmation(pending != null && pending.isAwaitingConfirmation());
            EdziaToolResponse routed = intentRouter.route(authenticatedUserId, normRole, query, ctx);

            if (routed.getStatus() == EdziaToolResponse.Status.FORBIDDEN) {
                return routed;
            }

            return switch (routed.getTool()) {
                case "copyCartItemToWishlist" -> compositeService.copyCartToWishlist(authenticatedUserId, List.of());
                case "moveCartItemToWishlist" -> compositeService.moveCartToWishlist(authenticatedUserId, List.of());
                case "moveWishlistItemToCart" -> compositeService.moveWishlistToCart(authenticatedUserId, List.of(), 1);
                case "removeFromWishlist", "clearWishlist" -> handleWishlistRemovalPromptOrAction(authenticatedUserId, text);
                default -> routed;
            };
        } catch (RuntimeException ex) {
            logger.error("EDZIA turn execution failed for user #{} ({})", authenticatedUserId, ex.getClass().getSimpleName(), ex);
            return EdziaToolResponse.error("edzia.execute", "Unable to complete that action right now. Please try again.");
        }
    }

    private EdziaToolResponse executePendingAction(Long userId, String toolName, List<Long> targetIds) {
        if ("removeFromWishlist".equals(toolName)) {
            return compositeService.removeFromWishlist(userId, targetIds);
        }
        if ("copyCartItemToWishlist".equals(toolName)) {
            return compositeService.copyCartToWishlist(userId, targetIds);
        }
        if ("moveCartItemToWishlist".equals(toolName)) {
            return compositeService.moveCartToWishlist(userId, targetIds);
        }
        if ("moveWishlistItemToCart".equals(toolName)) {
            return compositeService.moveWishlistToCart(userId, targetIds, 1);
        }
        stateService.clearPendingAction(userId);
        return EdziaToolResponse.error(toolName, "Unsupported pending action.");
    }

    @SuppressWarnings("unchecked")
    private EdziaToolResponse handleWishlistRemovalPromptOrAction(Long userId, String lowerText) {
        Map<String, Object> wl = wishlistService.getWishlist(userId);
        List<Map<String, Object>> items = wl.get("items") instanceof List<?> raw
                ? (List<Map<String, Object>>) raw
                : List.of();
        if (items.isEmpty()) {
            stateService.clearPendingAction(userId);
            return EdziaToolResponse.emptySource(
                    "removeFromWishlist",
                    "Your wishlist is already empty.",
                    Map.of("wishlist", wl)
            );
        }

        // Explicit "clear wishlist" / "empty wishlist" / "all" deletes immediately
        if (lowerText.contains("clear") || lowerText.contains("empty")
                || lowerText.contains("all items") || lowerText.contains("all the items")
                || lowerText.contains("everything")) {
            return compositeService.removeFromWishlist(userId, List.of());
        }

        // Record lastShownItems + pendingAction so "Remove both" / "All of them" / "The first one" executes deterministically
        List<EdziaConversationActionState.ShownItem> shown = new ArrayList<>();
        List<Long> targetIds = new ArrayList<>();
        List<String> names = new ArrayList<>();
        int idx = 1;
        for (Map<String, Object> item : items) {
            Object rawPid = item.get("productId") != null ? item.get("productId") : item.get("id");
            if (rawPid instanceof Number n) {
                Long pid = n.longValue();
                String title = item.get("name") != null ? String.valueOf(item.get("name")) : ("Product #" + pid);
                shown.add(new EdziaConversationActionState.ShownItem(idx++, pid, title, "WISHLIST"));
                targetIds.add(pid);
                names.add(title);
            }
        }

        EdziaConversationActionState nextState = new EdziaConversationActionState();
        nextState.setLastShownItems(shown);
        nextState.setPendingAction(new EdziaConversationActionState.PendingActionState(
                "removeFromWishlist", targetIds, "WISHLIST", true
        ));
        stateService.saveState(userId, nextState);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("wishlist", wl);
        data.put("targetProductIds", targetIds);
        data.put("targetNames", names);
        String prompt = targetIds.size() == 2
                ? "I found 2 items in your wishlist: " + String.join(" and ", names)
                + ". Would you like to remove one or both of these items?"
                : "I found " + targetIds.size() + " item(s) in your wishlist: " + String.join(", ", names)
                + ". Would you like to remove all of them or specify one?";
        return EdziaToolResponse.confirmationRequired("removeFromWishlist", prompt, data);
    }

    private List<Long> resolveFollowUpTargetIds(String text, List<Long> candidates) {
        if (candidates == null || candidates.isEmpty()) {
            return null;
        }
        if (FOLLOW_UP_ALL_OR_BOTH.matcher(text).matches()) {
            return new ArrayList<>(candidates);
        }
        if (FOLLOW_UP_FIRST.matcher(text).matches()) {
            return List.of(candidates.get(0));
        }
        if (FOLLOW_UP_SECOND.matcher(text).matches() && candidates.size() >= 2) {
            return List.of(candidates.get(1));
        }
        return null;
    }
}
