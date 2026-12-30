package com.edcode.edkart.repository;

import com.edcode.edkart.entity.SellerProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface SellerProfileRepository extends JpaRepository<SellerProfile, Long>, JpaSpecificationExecutor<SellerProfile> {
    Optional<SellerProfile> findByUserId(Long userId);
    Optional<SellerProfile> findByBusinessEmail(String businessEmail);
    Optional<SellerProfile> findByBusinessName(String businessName);
}
