package com.edcode.edkart.dto;

import java.time.LocalDateTime;

/**
 * Public non-sensitive seller storefront DTO safe for Redis caching and public API responses.
 * Excludes owner User entity, email, phone, address, and internal KYC notes.
 */
public class SellerPublicProfileDto {

    private Long id;
    private String businessName;
    private String businessDescription;
    private String verificationStatus;
    private String moderationStatus;
    private LocalDateTime createdAt;

    public SellerPublicProfileDto() {
    }

    public SellerPublicProfileDto(
            Long id,
            String businessName,
            String businessDescription,
            String verificationStatus,
            String moderationStatus,
            LocalDateTime createdAt) {
        this.id = id;
        this.businessName = businessName;
        this.businessDescription = businessDescription;
        this.verificationStatus = verificationStatus;
        this.moderationStatus = moderationStatus;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getBusinessName() {
        return businessName;
    }

    public void setBusinessName(String businessName) {
        this.businessName = businessName;
    }

    public String getBusinessDescription() {
        return businessDescription;
    }

    public void setBusinessDescription(String businessDescription) {
        this.businessDescription = businessDescription;
    }

    public String getVerificationStatus() {
        return verificationStatus;
    }

    public void setVerificationStatus(String verificationStatus) {
        this.verificationStatus = verificationStatus;
    }

    public String getModerationStatus() {
        return moderationStatus;
    }

    public void setModerationStatus(String moderationStatus) {
        this.moderationStatus = moderationStatus;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
