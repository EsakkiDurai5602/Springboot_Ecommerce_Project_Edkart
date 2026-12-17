package com.edcode.edkart.repository;

import com.edcode.edkart.entity.PaymentAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentAttemptRepository extends JpaRepository<PaymentAttempt, Long> {
    Optional<PaymentAttempt> findByRazorpayOrderIdAndUserId(String razorpayOrderId, Long userId);

    List<PaymentAttempt> findByUserIdOrderByCreatedAtDesc(Long userId);
}
