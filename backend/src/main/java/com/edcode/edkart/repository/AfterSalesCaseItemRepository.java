package com.edcode.edkart.repository;

import com.edcode.edkart.entity.AfterSalesCaseItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AfterSalesCaseItemRepository extends JpaRepository<AfterSalesCaseItem, Long> {
    @Query("SELECT COALESCE(SUM(i.quantity), 0) FROM AfterSalesCaseItem i " +
            "WHERE i.orderItem.id = :orderItemId AND i.afterSalesCase.status <> 'REJECTED'")
    Long sumRequestedQuantity(@Param("orderItemId") Long orderItemId);

    @Query("SELECT COALESCE(SUM(i.quantity), 0) FROM AfterSalesCaseItem i " +
            "WHERE i.orderItem.id = :orderItemId AND i.afterSalesCase.caseType = :caseType " +
            "AND i.afterSalesCase.status IN ('APPROVED', 'RETURN_RECEIVED', 'REFUND_PENDING', 'REFUNDED', 'COMPLETED')")
    Long sumApprovedQuantity(@Param("orderItemId") Long orderItemId, @Param("caseType") String caseType);

    @Query("SELECT COUNT(i) FROM AfterSalesCaseItem i " +
            "WHERE i.orderItem.id = :orderItemId AND i.afterSalesCase.id <> :caseId " +
            "AND i.afterSalesCase.caseType = 'CANCELLATION' AND i.afterSalesCase.status = 'REQUESTED'")
    long countOtherRequestedCancellations(
            @Param("orderItemId") Long orderItemId,
            @Param("caseId") Long caseId);
}
