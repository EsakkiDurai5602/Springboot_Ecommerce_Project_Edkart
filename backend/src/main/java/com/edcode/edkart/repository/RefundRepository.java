package com.edcode.edkart.repository;

import com.edcode.edkart.entity.Refund;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface RefundRepository extends JpaRepository<Refund, Long> {
    Optional<Refund> findByProviderRefundId(String providerRefundId);
    Optional<Refund> findByAfterSalesCase_Id(Long caseId);

    @Query("SELECT COALESCE(SUM(r.amount), 0) FROM Refund r " +
            "WHERE r.afterSalesCase.order.id = :orderId AND r.status = 'COMPLETED'")
    Double sumCompletedForOrder(@Param("orderId") Long orderId);

    @Query("SELECT COALESCE(SUM(r.amount), 0) FROM Refund r WHERE r.status = 'COMPLETED'")
    Double sumAllCompleted();
}
