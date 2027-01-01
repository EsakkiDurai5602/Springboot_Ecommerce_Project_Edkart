package com.edcode.edkart.repository;

import com.edcode.edkart.entity.Product;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {
    List<Product> findBySellerProfileId(Long sellerProfileId);
    List<Product> findBySellerProfileIdAndStatus(Long sellerProfileId, String status);
    List<Product> findBySellerProfileIdAndStockLessThanEqual(Long sellerProfileId, Integer threshold);
    List<Product> findByStatus(String status);
    Page<Product> findByStatusIgnoreCase(String status, Pageable pageable);
    long countByStatusIgnoreCase(String status);
    long countByStatusIgnoreCaseAndEmbeddingV2IsNotNullAndEmbeddingV2ModelAndEmbeddingV2Dims(
            String status, String model, Integer dims);
    List<Product> findByStatusIgnoreCaseAndEmbeddingV2IsNotNullAndEmbeddingV2ModelAndEmbeddingV2Dims(
            String status, String model, Integer dims);
    Optional<Product> findByNameIgnoreCase(String name);

    @Query("SELECT DISTINCT p.category FROM Product p WHERE p.category IS NOT NULL AND p.category <> '' ORDER BY p.category")
    List<String> findDistinctCategories();

    @Query("SELECT DISTINCT p.brand FROM Product p WHERE p.brand IS NOT NULL AND p.brand <> '' ORDER BY p.brand")
    List<String> findDistinctBrands();

    @Query("SELECT DISTINCT p.subcategory FROM Product p WHERE p.subcategory IS NOT NULL AND p.subcategory <> '' ORDER BY p.subcategory")
    List<String> findDistinctSubcategories();

    @Modifying(flushAutomatically = true)
    @Query("UPDATE Product p SET p.stock = p.stock - :qty, " +
           "p.status = CASE WHEN (p.stock - :qty) = 0 THEN 'OUT_OF_STOCK' ELSE p.status END " +
           "WHERE p.id = :id AND p.stock >= :qty")
    int decrementStockAtomically(@Param("id") Long id, @Param("qty") int qty);
}
