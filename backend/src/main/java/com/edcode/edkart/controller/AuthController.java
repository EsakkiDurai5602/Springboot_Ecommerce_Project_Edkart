package com.edcode.edkart.controller;

import com.edcode.edkart.dto.AuthResponse;
import com.edcode.edkart.dto.LoginRequest;
import com.edcode.edkart.dto.OtpDtos;
import com.edcode.edkart.dto.RegisterRequest;
import com.edcode.edkart.dto.UserDto;
import com.edcode.edkart.services.AuthService;
import com.edcode.edkart.services.EmailService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private AuthService authService;

    @Autowired
    private EmailService emailService;

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse response = authService.login(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/signup/send-otp")
    public ResponseEntity<Map<String, Object>> sendSignupOtp(@Valid @RequestBody OtpDtos.EmailRequest request) {
        authService.sendSignupOtp(request.getEmail());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "sesEnabled", emailService.isSesConfigured(),
                "message", emailService.isSesConfigured()
                        ? "Verification OTP sent to your email address via Amazon SES."
                        : "Verification OTP generated (check server console if Amazon SES is not yet enabled)."
        ));
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse response = authService.register(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/forgot-password/send-otp")
    public ResponseEntity<Map<String, Object>> sendForgotPasswordOtp(@Valid @RequestBody OtpDtos.EmailRequest request) {
        authService.sendForgotPasswordOtp(request.getEmail());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "sesEnabled", emailService.isSesConfigured(),
                "message", "If an account exists for that email address, a 6-digit OTP has been sent."
        ));
    }

    @PostMapping("/forgot-password/verify-otp")
    public ResponseEntity<Map<String, Object>> verifyForgotPasswordOtp(@Valid @RequestBody OtpDtos.VerifyOtpRequest request) {
        authService.verifyForgotPasswordOtp(request.getEmail(), request.getOtp());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "OTP verified. You may now set your new password."
        ));
    }

    @PostMapping("/forgot-password/reset")
    public ResponseEntity<Map<String, Object>> resetPassword(@Valid @RequestBody OtpDtos.ResetPasswordRequest request) {
        authService.resetPassword(request.getEmail(), request.getOtp(), request.getNewPassword());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Password updated successfully. You can now sign in with your new password."
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<UserDto> getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(401).build();
        }
        String email = authentication.getName();
        UserDto userDto = authService.getCurrentUser(email);
        return ResponseEntity.ok(userDto);
    }
}
