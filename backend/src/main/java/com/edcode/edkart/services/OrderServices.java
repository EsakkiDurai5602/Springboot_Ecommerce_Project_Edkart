package com.edcode.edkart.services;

import com.edcode.edkart.dto.CreateOrderList;
import com.edcode.edkart.dto.OrderCreated;
import com.edcode.edkart.dto.OrderItemDto;
import com.edcode.edkart.dto.OrderRequestDto;
import com.edcode.edkart.entity.Order;
import com.edcode.edkart.entity.OrderItem;
import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.OrderRepository;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class OrderServices {

    @Autowired
    public ProductRepository productRepository;

    @Autowired
    public OrderRepository orderRepository;

    @Autowired
    public UserRepository userRepository;

    @Autowired
    public CartService cartService;

    @Transactional
    public OrderCreated processOrder(User user, OrderRequestDto request) {
        return processOrder(user, request, false);
    }

    @Transactional
    OrderCreated processVerifiedPayment(User user, OrderRequestDto request) {
        return processOrder(user, request, true);
    }

    private OrderCreated processOrder(User user, OrderRequestDto request, boolean paymentVerified) {
        List<OrderItemDto> items = request.getResolvedItems();
        if (items.isEmpty()) {
            throw new RuntimeException("Cannot place order with empty items");
        }

        Order order = new Order();
        order.setUser(user);
        order.setStatus("PROCESSING");
        String method = request.getPaymentMethod() != null ? request.getPaymentMethod() : "Online Payment";
        order.setPaymentMethod(method);
        order.setRazorpayOrderId(request.getRazorpayOrderId());
        order.setRazorpayPaymentId(request.getRazorpayPaymentId());
        boolean cashOnDelivery = method.toUpperCase().contains("COD")
                || method.toLowerCase().contains("cash on delivery");
        if (cashOnDelivery) {
            order.setPaymentStatus("PENDING");
        } else if (paymentVerified
                && request.getRazorpayOrderId() != null
                && !request.getRazorpayOrderId().isBlank()
                && request.getRazorpayPaymentId() != null
                && !request.getRazorpayPaymentId().isBlank()) {
            order.setPaymentStatus("PAID");
        } else {
            throw new RuntimeException("Invalid payment: online payment must be verified before an order is placed");
        }
        order.setCreatedAt(LocalDateTime.now());

        if (user != null) {
            order.setCustomerName(user.getFullName());
            order.setCustomerEmail(user.getEmail());
            order.setCustomerPhone(user.getPhone());
        } else if (request.getEmail() != null) {
            order.setCustomerEmail(request.getEmail());
        }

        if (request.getShippingAddress() != null) {
            Map<String, Object> addr = request.getShippingAddress();
            order.setCustomerName((String) addr.getOrDefault("fullName", order.getCustomerName()));
            order.setCustomerPhone((String) addr.getOrDefault("phone", order.getCustomerPhone()));
            String fullAddr = String.format("%s, %s, %s - %s",
                    addr.getOrDefault("street", ""),
                    addr.getOrDefault("city", ""),
                    addr.getOrDefault("state", ""),
                    addr.getOrDefault("pincode", ""));
            order.setShippingAddress(fullAddr);
        }

        double totalItemAmount = 0.0;

        for (OrderItemDto itemDto : items) {
            Long productId = itemDto.getResolvedProductId();
            if (productId == null) {
                throw new RuntimeException("Product ID is required for each item");
            }

            Product product = productRepository.findById(productId)
                    .orElseThrow(() -> new RuntimeException("Product not found with ID: " + productId));

            int quantity = itemDto.getQuantity() != null && itemDto.getQuantity() > 0 ? itemDto.getQuantity() : 1;

            if (product.getStock() < quantity) {
                throw new RuntimeException(String.format("Insufficient stock for '%s'. Available: %d, Requested: %d",
                        product.getName(), product.getStock(), quantity));
            }

            // Deduct stock atomically
            product.setStock(product.getStock() - quantity);
            if (product.getStock() == 0) {
                product.setStatus("OUT_OF_STOCK");
            }
            productRepository.save(product);

            // Server-verified price from database
            double unitPrice = product.getPrice();
            String imageUrl = itemDto.getImageUrl();
            if (imageUrl == null && product.getImages() != null && !product.getImages().isEmpty()) {
                imageUrl = product.getImages().get(0).getUrl();
                if (imageUrl == null) imageUrl = product.getImages().get(0).getPublicId();
            }

            OrderItem orderItem = new OrderItem(unitPrice, product.getName(), quantity, imageUrl, product);
            orderItem.setPaymentCollected(paymentVerified);
            order.getOrderItem().add(orderItem);
            totalItemAmount += unitPrice * quantity;
        }

        order.setTotalItemAmount(totalItemAmount);
        double taxAmount = Math.round(totalItemAmount * 0.05 * 100.0) / 100.0;
        order.setTax(taxAmount);
        double shippingFee = totalItemAmount > 1000.0 || totalItemAmount == 0.0 ? 0.0 : 99.0;
        order.setShippingFee(shippingFee);
        double discount = request.getDiscount() != null ? request.getDiscount() : 0.0;
        order.setDiscount(discount);
        order.setTotalAmount(Math.max(0.0, totalItemAmount + taxAmount + shippingFee - discount));
        allocateRefundableLineTotals(order, totalItemAmount);

        String orderNo = "EDK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        order.setOrderNo(orderNo);

        Order saved = orderRepository.save(order);

        // Clear user cart upon successful order placement
        if (user != null) {
            try {
                cartService.clearCart(user.getId());
            } catch (Exception ignored) {}
        }

        return new OrderCreated(orderNo);
    }

    private void allocateRefundableLineTotals(Order order, double itemSubtotal) {
        List<OrderItem> items = order.getOrderItem();
        double allocated = 0.0;
        for (int index = 0; index < items.size(); index++) {
            OrderItem item = items.get(index);
            double lineSubtotal = item.getPrice() * item.getQuantity();
            double lineTotal;
            if (itemSubtotal <= 0.0) {
                lineTotal = 0.0;
            } else if (index == items.size() - 1) {
                lineTotal = order.getTotalAmount() - allocated;
            } else {
                lineTotal = Math.round(order.getTotalAmount() * lineSubtotal / itemSubtotal * 100.0) / 100.0;
            }
            item.setLineTotal(lineTotal);
            allocated += lineTotal;
        }
    }

    // Backward compatibility for legacy tests and API calls
    @Transactional
    public OrderCreated createOrder(CreateOrderList orderList) {
        OrderRequestDto dto = new OrderRequestDto();
        dto.setOrderItemDto(orderList.getOrderItemDto());
        dto.setPaymentMethod("Cash on Delivery (COD)");
        return processOrder(null, dto);
    }

    public List<Order> getUserOrders(Long userId) {
        return orderRepository.findByUserIdOrderByCreatedAtDesc(userId);
    }

    public Order getOrderForUser(String orderNo, Long userId, boolean isAdmin) {
        Order order = orderRepository.findByOrderNo(orderNo)
                .orElseThrow(() -> new RuntimeException("Order not found with number: " + orderNo));

        if (!isAdmin) {
            if (order.getUser() == null || !order.getUser().getId().equals(userId)) {
                // Fail-closed authorization-safe response (do not disclose order existence)
                throw new RuntimeException("Order not found with number: " + orderNo);
            }
        }
        return order;
    }

    public Order getOrder(String orderNo) {
        return orderRepository.findByOrderNo(orderNo)
                .orElseThrow(() -> new RuntimeException("Order not found"));
    }

    public List<Order> getAllOrders() {
        return orderRepository.findAll();
    }

    @Transactional
    public Order updateOrderStatus(String orderNo, String status) {
        Order order = orderRepository.findByOrderNo(orderNo)
                .orElseThrow(() -> new RuntimeException("Order not found"));
        order.setStatus(status.toUpperCase());
        return orderRepository.save(order);
    }
}
