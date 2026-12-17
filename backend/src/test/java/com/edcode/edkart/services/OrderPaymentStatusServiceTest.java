package com.edcode.edkart.services;

import com.edcode.edkart.dto.OrderItemDto;
import com.edcode.edkart.dto.OrderRequestDto;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.repository.OrderRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.services.CartService;
import com.edcode.edkart.services.OrderServices;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrderPaymentStatusServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private CartService cartService;

    @Spy
    private OrderPricingService orderPricingService = new OrderPricingService();

    @InjectMocks
    private OrderServices orderServices;

    @Test
    void unverifiedOnlinePaymentCannotCreateAnOrderEvenWithClientSuppliedPaymentIds() {
        OrderRequestDto request = orderRequest("Razorpay Online");
        request.setRazorpayOrderId("client-supplied-order");
        request.setRazorpayPaymentId("client-supplied-payment");

        assertThrows(RuntimeException.class, () -> orderServices.processOrder(null, request));
    }

    @Test
    void cashOnDeliveryOrderIsSavedWithPaymentPending() {
        Product product = product();
        when(productRepository.findById(7L)).thenReturn(Optional.of(product));
        when(productRepository.decrementStockAtomically(7L, 1)).thenReturn(1);
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));

        orderServices.processOrder(null, orderRequest("Cash on Delivery (COD)"));

        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(orderCaptor.capture());
        assertEquals("PENDING", orderCaptor.getValue().getPaymentStatus());
    }

    @Test
    void verifiedOnlinePaymentCreatesPaidOrder() {
        Product product = product();
        when(productRepository.findById(7L)).thenReturn(Optional.of(product));
        when(productRepository.decrementStockAtomically(7L, 1)).thenReturn(1);
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));
        OrderRequestDto request = orderRequest("Razorpay Online");
        request.setRazorpayOrderId("server-verified-order");
        request.setRazorpayPaymentId("server-verified-payment");

        orderServices.processVerifiedPayment(null, request);

        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(orderCaptor.capture());
        assertEquals("PAID", orderCaptor.getValue().getPaymentStatus());
    }

    private static OrderRequestDto orderRequest(String paymentMethod) {
        OrderItemDto item = new OrderItemDto();
        item.setProductId(7L);
        item.setQuantity(1);
        OrderRequestDto request = new OrderRequestDto();
        request.setItems(List.of(item));
        request.setPaymentMethod(paymentMethod);
        return request;
    }

    private static Product product() {
        Product product = new Product();
        product.setId(7L);
        product.setName("Test Product");
        product.setPrice(100.0);
        product.setStock(5);
        return product;
    }
}
