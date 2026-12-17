package com.edcode.edkart.repository;

import com.edcode.edkart.entity.ProductDiscount;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface ProductDiscountRepository extends JpaRepository<ProductDiscount, Long> {

    List<ProductDiscount> findBySellerIdOrderByCreatedAtDesc(Long sellerId);

    Optional<ProductDiscount> findByIdAndSellerId(Long id, Long sellerId);

    List<ProductDiscount> findByProductIdOrderByCreatedAtDesc(Long productId);

    @Query("SELECT d FROM ProductDiscount d WHERE d.product.id IN :productIds " +
           "AND d.active = true AND d.startDate <= :now AND d.endDate >= :now " +
           "ORDER BY d.createdAt DESC")
    List<ProductDiscount> findActiveForProducts(@Param("productIds") Collection<Long> productIds,
                                                @Param("now") LocalDateTime now);

    @Query("SELECT d FROM ProductDiscount d WHERE d.active = true AND d.startDate <= :now AND d.endDate >= :now")
    List<ProductDiscount> findAllCurrentlyActive(@Param("now") LocalDateTime now);
}
