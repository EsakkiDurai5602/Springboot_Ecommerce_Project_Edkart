package com.edcode.edkart.controller;

import com.edcode.edkart.dto.AdminAnalyticsDto;
import com.edcode.edkart.services.AdminAnalyticsService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/analytics")
@PreAuthorize("hasRole('ADMIN')")
public class AdminAnalyticsController {
    @Autowired
    private AdminAnalyticsService adminAnalyticsService;

    @GetMapping
    public ResponseEntity<AdminAnalyticsDto> getPlatformAnalytics() {
        return ResponseEntity.ok(adminAnalyticsService.getPlatformAnalytics());
    }
}
