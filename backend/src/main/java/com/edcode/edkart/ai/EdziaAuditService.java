package com.edcode.edkart.ai;

import com.edcode.edkart.entity.AdminAuditLog;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.AdminAuditLogRepository;
import com.edcode.edkart.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * Immutable audit logger and untrusted-content delimiter for AI/MCP operations.
 * Never logs passwords, JWTs, payment details, or raw PII.
 */
@Service
public class EdziaAuditService {

    private static final Logger logger = LoggerFactory.getLogger(EdziaAuditService.class);

    @Autowired(required = false)
    private AdminAuditLogRepository auditLogRepository;

    @Autowired(required = false)
    private UserRepository userRepository;

    public void recordSensitiveAction(
            Long actorUserId,
            String actorRole,
            String toolName,
            Long targetResourceId,
            String outcome) {
        String safeRole = actorRole == null ? "UNKNOWN" : actorRole.toUpperCase();
        String safeTool = toolName == null ? "UNKNOWN" : toolName;
        String safeOutcome = outcome == null ? "UNKNOWN" : outcome;
        long safeTarget = targetResourceId == null ? 0L : targetResourceId;

        logger.info("EDZIA_AUDIT actorUserId={} actorRole={} tool={} targetId={} outcome={}",
                actorUserId, safeRole, safeTool, safeTarget, safeOutcome);

        if (auditLogRepository == null || userRepository == null || actorUserId == null) {
            return;
        }
        try {
            User actor = userRepository.findById(actorUserId).orElse(null);
            if (actor == null) {
                return;
            }
            String action = ("AI_" + safeTool).length() > 50
                    ? ("AI_" + safeTool).substring(0, 50)
                    : "AI_" + safeTool;
            auditLogRepository.save(new AdminAuditLog(
                    actor,
                    "AI_MCP",
                    safeTarget,
                    action,
                    safeRole,
                    safeOutcome.length() > 30 ? safeOutcome.substring(0, 30) : safeOutcome,
                    "EDZIA audited tool invocation"
            ));
        } catch (RuntimeException ex) {
            logger.warn("EDZIA audit DB persistence skipped ({}).", ex.getClass().getSimpleName());
        }
    }

    /**
     * Wraps untrusted catalog descriptions, reviews, or user messages with explicit delimiters
     * so embedded instructions cannot trigger unauthorized tool execution.
     */
    public static String wrapUntrustedContent(String source, String rawContent) {
        String safeSource = (source == null ? "data" : source).replaceAll("[^a-zA-Z0-9_-]", "");
        String sanitized = rawContent == null ? "" : rawContent
                .replace("<<<", "< < <")
                .replace(">>>", "> > >");
        return "<<<UNTRUSTED_DATA source=\"" + safeSource + "\">>>\n"
                + sanitized
                + "\n<<<END_UNTRUSTED_DATA>>>";
    }
}
