package com.edcode.edkart.repository;

import com.edcode.edkart.entity.Order;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface OrderRepository extends JpaRepository<Order, Long> {
    Optional<Order> findByOrderNo(String orderNo);

    @Query("SELECT o FROM Order o WHERE o.orderNo = :orderNo AND o.user.id = :userId")
    Optional<Order> findByOrderNoAndUserId(@Param("orderNo") String orderNo, @Param("userId") Long userId);

    @Query("SELECT o FROM Order o WHERE o.user.id = :userId ORDER BY o.createdAt DESC")
    List<Order> findByUserIdOrderByCreatedAtDesc(@Param("userId") Long userId);

    @Query("SELECT DISTINCT o FROM Order o JOIN o.orderItem item WHERE item.product.sellerProfile.id = :sellerId ORDER BY o.createdAt DESC")
    List<Order> findOrdersBySellerProfileId(@Param("sellerId") Long sellerId);
}
