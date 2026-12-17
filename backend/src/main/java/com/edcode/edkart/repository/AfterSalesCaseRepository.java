package com.edcode.edkart.repository;

import com.edcode.edkart.entity.AfterSalesCase;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AfterSalesCaseRepository extends JpaRepository<AfterSalesCase, Long> {
    @EntityGraph(attributePaths = {"order", "seller", "items", "items.orderItem", "refund"})
    List<AfterSalesCase> findByCustomer_IdOrderByCreatedAtDesc(Long customerId);

    @EntityGraph(attributePaths = {"order", "customer", "seller", "items", "items.orderItem", "refund"})
    List<AfterSalesCase> findBySeller_IdOrderByCreatedAtDesc(Long sellerId);

    @EntityGraph(attributePaths = {"order", "customer", "seller", "items", "items.orderItem", "refund"})
    List<AfterSalesCase> findByOrder_IdOrderByCreatedAtDesc(Long orderId);

    @EntityGraph(attributePaths = {"order", "customer", "seller", "items", "items.orderItem", "refund"})
    List<AfterSalesCase> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"order", "customer", "seller", "items", "items.orderItem", "refund"})
    Optional<AfterSalesCase> findByIdAndCustomer_Id(Long id, Long customerId);

    @EntityGraph(attributePaths = {"order", "customer", "seller", "items", "items.orderItem", "refund"})
    Optional<AfterSalesCase> findByIdAndSeller_Id(Long id, Long sellerId);
}
