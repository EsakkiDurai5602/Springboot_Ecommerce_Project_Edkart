package com.edcode.edkart.repository;

import com.edcode.edkart.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {
    List<Product> findBySellerProfileId(Long sellerProfileId);
    List<Product> findBySellerProfileIdAndStatus(Long sellerProfileId, String status);
    List<Product> findBySellerProfileIdAndStockLessThanEqual(Long sellerProfileId, Integer threshold);
    List<Product> findByStatus(String status);
}
