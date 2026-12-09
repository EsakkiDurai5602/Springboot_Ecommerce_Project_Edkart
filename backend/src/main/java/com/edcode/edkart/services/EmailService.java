package com.edcode.edkart.services;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.ses.SesClient;
import software.amazon.awssdk.services.ses.SesClientBuilder;
import software.amazon.awssdk.services.ses.model.*;

@Service
public class EmailService {

    private static final Logger logger = LoggerFactory.getLogger(EmailService.class);

    @Value("${aws.ses.enabled:false}")
    private boolean sesEnabled;

    @Value("${aws.ses.region:ap-south-1}")
    private String sesRegion;

    @Value("${aws.ses.from-email:}")
    private String fromEmail;

    @Value("${aws.access-key:}")
    private String awsAccessKey;

    @Value("${aws.secret-key:}")
    private String awsSecretKey;

    private SesClient buildSesClient() {
        SesClientBuilder builder = SesClient.builder()
                .region(Region.of(sesRegion));

        if (awsAccessKey != null && !awsAccessKey.isBlank()
                && awsSecretKey != null && !awsSecretKey.isBlank()) {
            builder.credentialsProvider(StaticCredentialsProvider.create(
                    AwsBasicCredentials.create(awsAccessKey.trim(), awsSecretKey.trim())
            ));
        } else {
            // Automatically uses EC2 Instance Profile / IAM Role in AWS production
            builder.credentialsProvider(DefaultCredentialsProvider.create());
        }
        return builder.build();
    }

    public boolean isSesConfigured() {
        return sesEnabled && fromEmail != null && !fromEmail.isBlank();
    }

    public void sendOtpEmail(String toEmail, String otpCode, String purpose) {
        String actionLabel = "FORGOT_PASSWORD".equals(purpose)
                ? "Reset Your EdKart Password"
                : "Verify Your EdKart Account";

        String subject = String.format("EdKart Security Code: %s (%s)", otpCode, actionLabel);
        String textBody = String.format(
                "Hello,%n%nYour EdKart verification code for %s is: %s%n%n" +
                "This code expires in 10 minutes. Never share this code with anyone.%n" +
                "If you did not request this, you can safely ignore this email.%n%n— EdKart Security Team",
                actionLabel, otpCode
        );

        String htmlBody = String.format("""
                <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
                  <div style="background:linear-gradient(135deg,#4f46e5,#10b981);padding:18px 24px;border-radius:12px;color:#ffffff;">
                    <h2 style="margin:0;font-size:20px;">EdKart Security Verification</h2>
                    <p style="margin:4px 0 0;font-size:12px;opacity:0.9;">%s</p>
                  </div>
                  <div style="padding:24px 8px;">
                    <p style="color:#334155;font-size:14px;line-height:1.6;">Use the one-time verification code below to complete your request. This code is valid for <strong>10 minutes</strong>.</p>
                    <div style="margin:24px 0;padding:18px;text-align:center;background:#f8fafc;border:1px dashed #6366f1;border-radius:12px;">
                      <span style="font-family:monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#312e81;">%s</span>
                    </div>
                    <p style="color:#64748b;font-size:12px;">For your protection, never share this OTP with anyone. EdKart staff will never ask for this code.</p>
                  </div>
                </div>
                """, actionLabel, otpCode);

        if (!isSesConfigured()) {
            logger.warn("[SES FALLBACK - AWS_SES_ENABLED=false or from-email unset] Simulated OTP email to {} for {}: OTP={}",
                    toEmail, purpose, otpCode);
            return;
        }

        try (SesClient client = buildSesClient()) {
            SendEmailRequest request = SendEmailRequest.builder()
                    .source(fromEmail.trim())
                    .destination(Destination.builder().toAddresses(toEmail).build())
                    .message(Message.builder()
                            .subject(Content.builder().charset("UTF-8").data(subject).build())
                            .body(Body.builder()
                                    .html(Content.builder().charset("UTF-8").data(htmlBody).build())
                                    .text(Content.builder().charset("UTF-8").data(textBody).build())
                                    .build())
                            .build())
                    .build();

            SendEmailResponse response = client.sendEmail(request);
            logger.info("Sent Amazon SES OTP email to {} (MessageId: {})", toEmail, response.messageId());
        } catch (SesException ex) {
            logger.error("Amazon SES failed to send email to {}: {}", toEmail, ex.awsErrorDetails().errorMessage(), ex);
            throw new RuntimeException("Failed to send verification email via Amazon SES: " + ex.awsErrorDetails().errorMessage());
        } catch (Exception ex) {
            logger.error("Unexpected error sending email via Amazon SES to {}: {}", toEmail, ex.getMessage(), ex);
            throw new RuntimeException("Email delivery service temporarily unavailable. Please verify AWS SES configuration.");
        }
    }
}
