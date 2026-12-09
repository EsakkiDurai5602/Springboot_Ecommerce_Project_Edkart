package com.edcode.edkart;

import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.OrderItem;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.repository.OrderRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.services.ProductServices;
import com.edcode.edkart.services.SellerService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SellerOrderStatusServiceTest {

    @Mock
    private SellerProfileRepository sellerProfileRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private ProductServices productServices;

    @InjectMocks
    private SellerService sellerService;

    @Test
    void sellerCanShipAndDeliverTheirOwnOrderInSequence() {
        Order order = orderOwnedBy(42L);
        when(orderRepository.findByOrderNo("EDK-ORDER-1")).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));

        assertEquals("SHIPPED", sellerService.updateSellerOrderStatus(42L, "EDK-ORDER-1", "shipped").getStatus());
        assertEquals("DELIVERED", sellerService.updateSellerOrderStatus(42L, "EDK-ORDER-1", "delivered").getStatus());
        verify(orderRepository, org.mockito.Mockito.times(2)).save(order);
    }

    @Test
    void sellerCannotUpdateAnotherSellerOrder() {
        Order order = orderOwnedBy(42L);
        when(orderRepository.findByOrderNo("EDK-ORDER-1")).thenReturn(Optional.of(order));

        assertThrows(
                AccessDeniedException.class,
                () -> sellerService.updateSellerOrderStatus(99L, "EDK-ORDER-1", "SHIPPED")
        );
    }

    @Test
    void sellerCannotMarkAnOrderDeliveredBeforeShipping() {
        Order order = orderOwnedBy(42L);
        when(orderRepository.findByOrderNo("EDK-ORDER-1")).thenReturn(Optional.of(order));

        assertThrows(
                IllegalArgumentException.class,
                () -> sellerService.updateSellerOrderStatus(42L, "EDK-ORDER-1", "DELIVERED")
        );
    }

    private static Order orderOwnedBy(Long sellerId) {
        SellerProfile seller = new SellerProfile();
        seller.setId(sellerId);
        Product product = new Product();
        product.setSellerProfile(seller);

        Order order = new Order();
        order.setOrderNo("EDK-ORDER-1");
        order.setStatus("PROCESSING");
        order.getOrderItem().add(new OrderItem(100.0, "Test Product", 1, null, product));
        return order;
    }
}
