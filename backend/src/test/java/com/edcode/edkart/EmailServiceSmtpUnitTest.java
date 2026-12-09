package com.edcode.edkart;

import com.edcode.edkart.services.EmailService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EmailServiceSmtpUnitTest {

    @Test
    void testSmtpOtpDeliveryUsesJavaMailSenderWhenConfigured() throws Exception {
        EmailService service = new EmailService();
        JavaMailSender mockMailSender = mock(JavaMailSender.class);
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mockMailSender.createMimeMessage()).thenReturn(mimeMessage);

        ReflectionTestUtils.setField(service, "mailSender", mockMailSender);
        ReflectionTestUtils.setField(service, "smtpEnabled", true);
        ReflectionTestUtils.setField(service, "mailHost", "smtp.gmail.com");
        ReflectionTestUtils.setField(service, "mailUsername", "esakkidurai5600@gmail.com");
        ReflectionTestUtils.setField(service, "mailPassword", "abcdefghijklmnop");
        ReflectionTestUtils.setField(service, "smtpFromEmail", "esakkidurai5600@gmail.com");

        assertTrue(service.isSmtpConfigured());
        service.sendOtpEmail("esakkidurai5600+user1@gmail.com", "654321", "FORGOT_PASSWORD");

        verify(mockMailSender).send(mimeMessage);
        assertTrue(mimeMessage.getSubject().contains("654321"));
    }

    @Test
    void testSmtpNotConfiguredWhenCredentialsBlank() {
        EmailService service = new EmailService();
        ReflectionTestUtils.setField(service, "smtpEnabled", true);
        ReflectionTestUtils.setField(service, "mailHost", "smtp.gmail.com");
        ReflectionTestUtils.setField(service, "mailUsername", "");
        ReflectionTestUtils.setField(service, "mailPassword", "");

        assertFalse(service.isSmtpConfigured());
    }
}
