package com.edcode.edkart.repository;

import com.edcode.edkart.entity.AccountReport;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AccountReportRepository extends JpaRepository<AccountReport, Long> {
    List<AccountReport> findAllByOrderByCreatedAtDesc();
    List<AccountReport> findByStatusOrderByCreatedAtDesc(String status);
    List<AccountReport> findByReporterIdOrderByCreatedAtDesc(Long reporterUserId);
    List<AccountReport> findByReportedUserIdOrderByCreatedAtDesc(Long reportedUserId);
    List<AccountReport> findByReportedSellerIdOrderByCreatedAtDesc(Long reportedSellerId);
    long countByReportedUserId(Long reportedUserId);
    long countByReportedSellerId(Long reportedSellerId);
}
