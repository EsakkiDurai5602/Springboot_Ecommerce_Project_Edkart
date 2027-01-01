package com.edcode.edkart.ai;

import com.edcode.edkart.TestSecurityProperties;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.repository.WishlistItemRepository;
import com.edcode.edkart.services.CartService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class EdziaWishlistFollowUpIntegrationTest extends TestSecurityProperties {

    @Autowired private EdziaFollowUpOrchestrator orchestrator;
    @Autowired private EdziaConversationStateService stateService;
    @Autowired private CartService cartService;
    @Autowired private WishlistItemRepository wishlistItemRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private ProductRepository productRepository;

    private User createUser(String tag) {
        User u = new User();
        u.setFullName("User " + tag);
        u.setEmail(tag + "-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com");
        u.setPassword("hashed-test-pw");
        u.setRole("USER");
        return userRepository.save(u);
    }

    private Product createProduct(String name, double price, int stock) {
        Product p = new Product();
        p.setName(name);
        p.setSeller("Apple Authorized Store");
        p.setCategory("Electronics");
        p.setDescription(name);
        p.setPrice(price);
        p.setStock(stock);
        p.setStatus("ACTIVE");
        return productRepository.save(p);
    }

    @Test
    void exactThreeTurnCopyPromptRemoveBothFlowPersistsInDatabase() {
        User user = createUser("three-turn");
        Product watch = createProduct("Apple Watch Ultra 2 Titanium", 89900.0, 5);
        Product macbook = createProduct("Apple MacBook Pro 16\" M3 Max", 349900.0, 3);

        cartService.addItem(user.getId(), watch.getId(), 1);
        cartService.addItem(user.getId(), macbook.getId(), 1);
        assertEquals(2, cartService.getCart(user.getId()).getItems().size());
        assertEquals(0, wishlistItemRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).size());

        // Turn 1: copy all items from cart into wishlist
        EdziaToolResponse t1 = orchestrator.executeTurn(user.getId(), "ROLE_USER", "Add the items in my wishlist from my cart");
        assertEquals(EdziaToolResponse.Status.SUCCESS, t1.getStatus());
        assertEquals("copyCartItemToWishlist", t1.getTool());
        assertEquals(2, wishlistItemRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).size());
        assertEquals(2, cartService.getCart(user.getId()).getItems().size(), "Copy must keep cart intact");

        // Turn 2: ambiguous plural removal stores pendingAction + lastShownItems
        EdziaToolResponse t2 = orchestrator.executeTurn(user.getId(), "ROLE_USER", "remove the items in my wishlist");
        assertEquals(EdziaToolResponse.Status.CONFIRMATION_REQUIRED, t2.getStatus());
        assertTrue(t2.getMessage().contains("Apple Watch Ultra 2 Titanium"));
        assertTrue(t2.getMessage().contains("Apple MacBook Pro 16\" M3 Max"));

        EdziaConversationActionState savedState = stateService.getState(user.getId());
        assertNotNull(savedState.getPendingAction());
        assertTrue(savedState.getPendingAction().isAwaitingConfirmation());
        assertEquals("removeFromWishlist", savedState.getPendingAction().getToolName());
        assertEquals(2, savedState.getPendingAction().getTargetProductIds().size());
        assertEquals(2, savedState.getLastShownItems().size());

        // Turn 3: follow-up "Remove both" deletes both items in DB and clears pendingAction
        EdziaToolResponse t3 = orchestrator.executeTurn(user.getId(), "ROLE_USER", "Remove both");
        assertEquals(EdziaToolResponse.Status.SUCCESS, t3.getStatus());
        assertEquals("removeFromWishlist", t3.getTool());
        assertEquals(0, wishlistItemRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).size());
        assertNull(stateService.getState(user.getId()).getPendingAction());
    }

    @Test
    void followUpTheFirstOneRemovesOnlyFirstItem() {
        User user = createUser("first-only");
        Product p1 = createProduct("Item One", 1000.0, 5);
        Product p2 = createProduct("Item Two", 2000.0, 5);

        cartService.addItem(user.getId(), p1.getId(), 1);
        cartService.addItem(user.getId(), p2.getId(), 1);

        orchestrator.executeTurn(user.getId(), "ROLE_USER", "copy my cart to wishlist");
        EdziaToolResponse prompt = orchestrator.executeTurn(user.getId(), "ROLE_USER", "remove the items in my wishlist");
        assertEquals(EdziaToolResponse.Status.CONFIRMATION_REQUIRED, prompt.getStatus());

        EdziaToolResponse removed = orchestrator.executeTurn(user.getId(), "ROLE_USER", "The first one");
        assertEquals(EdziaToolResponse.Status.SUCCESS, removed.getStatus());
        assertEquals(1, wishlistItemRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).size());
        assertNull(stateService.getState(user.getId()).getPendingAction());
    }

    @Test
    void conversationStateUsesRedisKeyWith15MinuteTtlAndFailsOpen() {
        @SuppressWarnings("unchecked")
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        @SuppressWarnings("unchecked")
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(ops);

        EdziaConversationStateService service = new EdziaConversationStateService(new ObjectMapper(), null, redis);
        EdziaConversationActionState st = new EdziaConversationActionState();
        st.setLastShownItems(List.of(new EdziaConversationActionState.ShownItem(1, 10L, "Watch", "WISHLIST")));
        st.setPendingAction(new EdziaConversationActionState.PendingActionState("removeFromWishlist", List.of(10L), "WISHLIST", true));

        service.saveState(42L, st);
        verify(ops).set(eq("edkart:v1:ai:ctx:42"), anyString(), eq(Duration.ofMinutes(15)));

        // Fail-open when Redis throws
        when(ops.get("edkart:v1:ai:ctx:42")).thenThrow(new RuntimeException("Redis offline"));
        EdziaConversationActionState loaded = service.getState(42L);
        assertNotNull(loaded.getPendingAction());
        assertEquals(List.of(10L), loaded.getPendingAction().getTargetProductIds());
    }
}
