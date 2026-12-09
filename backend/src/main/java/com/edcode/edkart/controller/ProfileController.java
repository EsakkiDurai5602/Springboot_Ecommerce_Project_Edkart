package com.edcode.edkart.controller;

import com.edcode.edkart.dto.ProfilePasswordChangeRequest;
import com.edcode.edkart.security.CustomUserPrincipal;
import com.edcode.edkart.services.AuthService;
import com.edcode.edkart.services.EmailService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/profile")
@PreAuthorize("isAuthenticated()")
public class ProfileController {
    @Autowired
    private AuthService authService;

    @Autowired
    private EmailService emailService;

    @PostMapping("/password/send-otp")
    public ResponseEntity<Map<String, Object>> sendPasswordChangeOtp(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        authService.sendProfilePasswordOtp(principal.getId());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "sesEnabled", emailService.isSesConfigured(),
                "message", "A verification code has been sent to your account email."
        ));
    }

    @PutMapping("/password")
    public ResponseEntity<Map<String, Object>> changePassword(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody ProfilePasswordChangeRequest request) {
        authService.changeProfilePassword(principal.getId(), request.getOtp(), request.getNewPassword());
        return ResponseEntity.ok(Map.of("success", true, "message", "Your password has been updated."));
    }
}
