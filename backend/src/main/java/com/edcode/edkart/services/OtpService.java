package com.edcode.edkart.services;

import com.edcode.edkart.entity.EmailOtp;
import com.edcode.edkart.repository.EmailOtpRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class OtpService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int OTP_EXPIRY_MINUTES = 10;
    private static final int MAX_ATTEMPTS = 5;
    private static final int RESEND_COOLDOWN_SECONDS = 30;

    @Autowired
    private EmailOtpRepository otpRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private EmailService emailService;

    @Transactional
    public void generateAndSendOtp(String rawEmail, String purpose) {
        String email = rawEmail.trim().toLowerCase();

        // Rate-limit resend cooldown
        otpRepository.findTopByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc(email, purpose)
                .ifPresent(existing -> {
                    if (existing.getCreatedAt().plusSeconds(RESEND_COOLDOWN_SECONDS).isAfter(LocalDateTime.now())) {
                        throw new RuntimeException("Please wait 30 seconds before requesting another verification code.");
                    }
                });

        // Invalidate previous unconsumed OTPs for same email & purpose
        List<EmailOtp> activeOtps = otpRepository.findByEmailAndPurposeAndUsedFalse(email, purpose);
        for (EmailOtp old : activeOtps) {
            old.setUsed(true);
        }
        otpRepository.saveAll(activeOtps);

        // Generate cryptographically random 6-digit OTP
        String otp = String.format("%06d", 100000 + SECURE_RANDOM.nextInt(900000));
        String hash = passwordEncoder.encode(otp);

        EmailOtp record = new EmailOtp(email, hash, purpose, LocalDateTime.now().plusMinutes(OTP_EXPIRY_MINUTES));
        otpRepository.save(record);

        emailService.sendOtpEmail(email, otp, purpose);
    }

    @Transactional(noRollbackFor = RuntimeException.class)
    public void validateOtpWithoutConsuming(String rawEmail, String otpCode, String purpose) {
        EmailOtp record = getAndCheckOtpRecord(rawEmail, otpCode, purpose);
        if (!passwordEncoder.matches(otpCode.trim(), record.getOtpHash())) {
            handleFailedAttempt(record);
            throw new RuntimeException("Invalid verification code. Please check your email and try again.");
        }
    }

    @Transactional(noRollbackFor = RuntimeException.class)
    public void verifyAndConsumeOtp(String rawEmail, String otpCode, String purpose) {
        EmailOtp record = getAndCheckOtpRecord(rawEmail, otpCode, purpose);
        if (!passwordEncoder.matches(otpCode.trim(), record.getOtpHash())) {
            handleFailedAttempt(record);
            throw new RuntimeException("Invalid verification code. Please check your email and try again.");
        }
        record.setUsed(true);
        otpRepository.save(record);
    }

    private EmailOtp getAndCheckOtpRecord(String rawEmail, String otpCode, String purpose) {
        String email = rawEmail.trim().toLowerCase();
        EmailOtp record = otpRepository.findTopByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc(email, purpose)
                .orElseThrow(() -> new RuntimeException("No active verification code found. Please request a new OTP."));

        if (record.getExpiresAt().isBefore(LocalDateTime.now())) {
            record.setUsed(true);
            otpRepository.save(record);
            throw new RuntimeException("Verification code has expired. Please request a new OTP.");
        }

        if (record.getAttempts() >= MAX_ATTEMPTS) {
            record.setUsed(true);
            otpRepository.save(record);
            throw new RuntimeException("Too many failed OTP attempts. Please request a new verification code.");
        }

        return record;
    }

    private void handleFailedAttempt(EmailOtp record) {
        record.setAttempts(record.getAttempts() + 1);
        if (record.getAttempts() >= MAX_ATTEMPTS) {
            record.setUsed(true);
        }
        otpRepository.save(record);
    }
}
