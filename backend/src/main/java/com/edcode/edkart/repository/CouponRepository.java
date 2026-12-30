package com.edcode.edkart.repository;

import com.edcode.edkart.entity.Coupon;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface CouponRepository extends JpaRepository<Coupon, Long> {
    Optional<Coupon> findByCodeIgnoreCase(String code);
    boolean existsByCodeIgnoreCase(String code);

    @Modifying(flushAutomatically = true)
    @Query("UPDATE Coupon c SET c.usageCount = COALESCE(c.usageCount, 0) + 1, c.updatedAt = :now " +
           "WHERE LOWER(c.code) = LOWER(:code) AND c.active = true " +
           "AND (c.usageLimit IS NULL OR COALESCE(c.usageCount, 0) < c.usageLimit)")
    int incrementUsageAtomically(@Param("code") String code, @Param("now") LocalDateTime now);
}
