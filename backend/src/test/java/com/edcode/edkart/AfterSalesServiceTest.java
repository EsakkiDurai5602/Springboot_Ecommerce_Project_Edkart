package com.edcode.edkart;

import com.edcode.edkart.dto.AfterSalesActionDto;
import com.edcode.edkart.dto.AfterSalesCaseDto;
import com.edcode.edkart.dto.AfterSalesRequestDto;
import com.edcode.edkart.entity.*;
import com.edcode.edkart.repository.*;
import com.edcode.edkart.services.AfterSalesService;
import com.edcode.edkart.services.RazorpayService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AfterSalesServiceTest {

    @Mock private OrderRepository orderRepository;
    @Mock private UserRepository userRepository;
    @Mock private ProductRepository productRepository;
    @Mock private AfterSalesCaseRepository caseRepository;
    @Mock private AfterSalesCaseItemRepository caseItemRepository;
    @Mock private AfterSalesEventRepository eventRepository;
    @Mock private RefundRepository refundRepository;
    @Mock private RefundWebhookEventRepository webhookEventRepository;
    @Mock private RazorpayService razorpayService;
    @InjectMocks private AfterSalesService afterSalesService;

    @Test
    void customerCannotRequestReturnAfterSevenDayWindow() {
        Order order = order("EDK-RETURN-1", "PAID", "Razorpay Online", "DELIVERED", LocalDateTime.now().minusDays(8));
        User customer = new User();
        customer.setId(5L);
        when(orderRepository.findByOrderNoAndUserId("EDK-RETURN-1", 5L)).thenReturn(Optional.of(order));
        when(userRepository.findById(5L)).thenReturn(Optional.of(customer));
        when(caseItemRepository.sumRequestedQuantity(10L)).thenReturn(0L);

        AfterSalesRequestDto request = request("EDK-RETURN-1", "RETURN", 10L, 1);
        assertThrows(IllegalArgumentException.class, () -> afterSalesService.requestCase(5L, request));
        verify(caseRepository, never()).save(any());
    }

    @Test
    void sellerCanApprovePartialUnshippedCancellationAndRestockOnlyThatQuantity() {
        Product product = new Product();
        product.setId(20L);
        product.setStock(3);
        product.setStatus("ACTIVE");
        SellerProfile seller = new SellerProfile();
        seller.setId(8L);
        seller.setBusinessName("Seller Store");
        product.setSellerProfile(seller);

        OrderItem orderItem = new OrderItem(100.0, "Test product", 2, null, product);
        orderItem.setId(10L);
        orderItem.setLineTotal(210.0);
        orderItem.setFulfillmentStatus("CANCEL_REQUESTED");
        Order order = new Order();
        order.setId(30L);
        order.setOrderNo("EDK-CANCEL-1");
        order.setStatus("PROCESSING");
        order.setPaymentMethod("Cash on Delivery");
        order.setPaymentStatus("PENDING");
        order.setTotalAmount(210.0);
        order.getOrderItem().add(orderItem);

        AfterSalesCase request = new AfterSalesCase();
        request.setId(40L);
        request.setOrder(order);
        request.setSeller(seller);
        request.setCaseType("CANCELLATION");
        request.setStatus("REQUESTED");
        AfterSalesCaseItem caseItem = new AfterSalesCaseItem();
        caseItem.setAfterSalesCase(request);
        caseItem.setOrderItem(orderItem);
        caseItem.setQuantity(1);
        request.setItems(List.of(caseItem));

        when(caseRepository.findByIdAndSeller_Id(40L, 8L)).thenReturn(Optional.of(request));
        when(caseRepository.save(any(AfterSalesCase.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(caseItemRepository.sumApprovedQuantity(10L, "CANCELLATION")).thenReturn(1L);
        when(productRepository.save(any(Product.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AfterSalesActionDto decision = new AfterSalesActionDto();
        decision.setApproved(true);
        User sellerUser = new User();
        sellerUser.setId(9L);
        AfterSalesCaseDto result = afterSalesService.decideCase(8L, 40L, sellerUser, decision);

        assertEquals(4, product.getStock());
        assertEquals(1, orderItem.getCancelledQuantity());
        assertEquals("PROCESSING", orderItem.getFulfillmentStatus());
        assertEquals("COMPLETED", result.getStatus());
        assertEquals("NOT_REQUIRED", result.getRefund().getStatus());
    }

    @Test
    void rejectingOneCancellationKeepsAnotherPendingRequestBlockedFromShipping() {
        SellerProfile seller = new SellerProfile();
        seller.setId(8L);
        seller.setBusinessName("Seller Store");
        Product product = new Product();
        product.setSellerProfile(seller);

        OrderItem orderItem = new OrderItem(100.0, "Test product", 2, null, product);
        orderItem.setId(10L);
        orderItem.setFulfillmentStatus("CANCEL_REQUESTED");
        Order order = new Order();
        order.setOrderNo("EDK-CANCEL-2");

        AfterSalesCase request = new AfterSalesCase();
        request.setId(41L);
        request.setOrder(order);
        request.setSeller(seller);
        request.setCaseType("CANCELLATION");
        request.setStatus("REQUESTED");
        AfterSalesCaseItem caseItem = new AfterSalesCaseItem();
        caseItem.setOrderItem(orderItem);
        caseItem.setQuantity(1);
        request.setItems(List.of(caseItem));

        when(caseRepository.findByIdAndSeller_Id(41L, 8L)).thenReturn(Optional.of(request));
        when(caseRepository.save(any(AfterSalesCase.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(caseItemRepository.countOtherRequestedCancellations(10L, 41L)).thenReturn(1L);

        AfterSalesActionDto decision = new AfterSalesActionDto();
        decision.setApproved(false);
        AfterSalesCaseDto result = afterSalesService.decideCase(8L, 41L, new User(), decision);

        assertEquals("REJECTED", result.getStatus());
        assertEquals("CANCEL_REQUESTED", orderItem.getFulfillmentStatus());
    }

    @Test
    void sellerCannotDecideAnotherStoresAfterSalesRequest() {
        when(caseRepository.findByIdAndSeller_Id(40L, 8L)).thenReturn(Optional.empty());
        assertThrows(
                AccessDeniedException.class,
                () -> afterSalesService.decideCase(8L, 40L, new User(), new AfterSalesActionDto())
        );
    }

    private static AfterSalesRequestDto request(String orderNo, String type, Long itemId, int quantity) {
        AfterSalesRequestDto request = new AfterSalesRequestDto();
        request.setOrderNo(orderNo);
        request.setCaseType(type);
        request.setReasonCode("OTHER");
        AfterSalesRequestDto.ItemRequest item = new AfterSalesRequestDto.ItemRequest();
        item.setOrderItemId(itemId);
        item.setQuantity(quantity);
        request.setItems(List.of(item));
        return request;
    }

    private static Order order(String orderNo, String paymentStatus, String paymentMethod, String fulfillmentStatus, LocalDateTime deliveredAt) {
        SellerProfile seller = new SellerProfile();
        seller.setId(8L);
        seller.setBusinessName("Seller Store");
        Product product = new Product();
        product.setSellerProfile(seller);
        OrderItem item = new OrderItem(100.0, "Test product", 1, null, product);
        item.setId(10L);
        item.setFulfillmentStatus(fulfillmentStatus);
        item.setDeliveredAt(deliveredAt);
        item.setPaymentCollected("PAID".equals(paymentStatus));
        Order order = new Order();
        order.setOrderNo(orderNo);
        order.setPaymentStatus(paymentStatus);
        order.setPaymentMethod(paymentMethod);
        order.getOrderItem().add(item);
        return order;
    }
}
