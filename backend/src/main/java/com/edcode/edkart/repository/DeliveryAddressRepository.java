package com.edcode.edkart.repository;

import com.edcode.edkart.entity.DeliveryAddress;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface DeliveryAddressRepository extends JpaRepository<DeliveryAddress, Long> {
    List<DeliveryAddress> findByUserIdOrderByIsDefaultDescUpdatedAtDesc(Long userId);
    Optional<DeliveryAddress> findByIdAndUserId(Long id, Long userId);
    long countByUserId(Long userId);
}
