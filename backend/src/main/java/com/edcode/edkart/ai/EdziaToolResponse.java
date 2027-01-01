package com.edcode.edkart.ai;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Strict truthful response contract returned by every EDZIA/MCP tool and router call.
 * EDZIA may only report success when status equals {@link Status#SUCCESS} from an actual
 * tool execution in the current turn.
 */
public class EdziaToolResponse {

    public enum Status {
        SUCCESS,
        EMPTY_SOURCE,
        NOT_FOUND,
        OUT_OF_STOCK,
        FORBIDDEN,
        CONFIRMATION_REQUIRED,
        ERROR
    }

    private final Status status;
    private final String tool;
    private final String message;
    private final Map<String, Object> data;
    private final boolean requiresConfirmation;
    private final String dataSource;
    private final boolean evictsCache;

    public EdziaToolResponse(
            Status status,
            String tool,
            String message,
            Map<String, Object> data,
            boolean requiresConfirmation,
            String dataSource,
            boolean evictsCache) {
        this.status = status;
        this.tool = tool;
        this.message = message;
        this.data = data == null ? Collections.emptyMap() : new LinkedHashMap<>(data);
        this.requiresConfirmation = requiresConfirmation;
        this.dataSource = dataSource;
        this.evictsCache = evictsCache;
    }

    public static EdziaToolResponse success(String tool, String message, Map<String, Object> data) {
        return new EdziaToolResponse(Status.SUCCESS, tool, message, data, false, "RDS_DIRECT", false);
    }

    public static EdziaToolResponse emptySource(String tool, String message, Map<String, Object> data) {
        return new EdziaToolResponse(Status.EMPTY_SOURCE, tool, message, data, false, "RDS_DIRECT", false);
    }

    public static EdziaToolResponse notFound(String tool, String message) {
        return new EdziaToolResponse(Status.NOT_FOUND, tool, message, Collections.emptyMap(), false, "RDS_DIRECT", false);
    }

    public static EdziaToolResponse outOfStock(String tool, String message, Map<String, Object> data) {
        return new EdziaToolResponse(Status.OUT_OF_STOCK, tool, message, data, false, "RDS_DIRECT", false);
    }

    public static EdziaToolResponse forbidden(String tool, String message) {
        return new EdziaToolResponse(Status.FORBIDDEN, tool, message, Collections.emptyMap(), false, "RDS_DIRECT", false);
    }

    public static EdziaToolResponse confirmationRequired(String tool, String message, Map<String, Object> data) {
        return new EdziaToolResponse(Status.CONFIRMATION_REQUIRED, tool, message, data, true, "RDS_DIRECT", false);
    }

    public static EdziaToolResponse error(String tool, String message) {
        return new EdziaToolResponse(Status.ERROR, tool, message, Collections.emptyMap(), false, "RDS_DIRECT", false);
    }

    public Status getStatus() { return status; }
    public String getTool() { return tool; }
    public String getMessage() { return message; }
    public Map<String, Object> getData() { return data; }
    public boolean isRequiresConfirmation() { return requiresConfirmation; }
    public String getDataSource() { return dataSource; }
    public boolean isEvictsCache() { return evictsCache; }

    public Map<String, Object> toMap() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("status", status.name());
        out.put("tool", tool);
        out.put("message", message);
        out.put("requiresConfirmation", requiresConfirmation);
        out.put("dataSource", dataSource);
        out.put("evictsCache", evictsCache);
        out.put("data", data);
        return out;
    }
}
