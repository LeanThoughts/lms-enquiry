package pfs.lms.enquiry.covenant;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import pfs.lms.enquiry.covenant.CovenantDtos.HeaderDto;
import pfs.lms.enquiry.covenant.CovenantDtos.ItemDto;
import pfs.lms.enquiry.covenant.CovenantDtos.TypeDto;
import pfs.lms.enquiry.covenant.CovenantDtos.ValueDto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Converts between the OData V2 JSON of ZPFS_LMS_COVENANT_SRV and the portal DTOs.
 * <ul>
 *   <li>Edm.DateTime arrives as {@code /Date(1735689600000)/} (midnight UTC for a DATS field) and is sent back the
 *       same way.</li>
 *   <li>Edm.Time arrives as {@code PT09H12M00S}.</li>
 *   <li>Edm.Decimal arrives as a string ("0.50"); SAP's initial values (0, '', 00000000) become null where the UI
 *       would otherwise show a meaningless zero or 1 Jan 0001.</li>
 * </ul>
 * Pure functions; no Spring, so it is unit-tested without a context.
 */
public final class CovenantMapper {

    private static final Pattern ODATA_DATE = Pattern.compile("/Date\\((-?\\d+)(?:[+-]\\d+)?\\)/");
    private static final Pattern ODATA_TIME = Pattern.compile("PT(\\d+)H(\\d+)M(\\d+)S");
    private static final DateTimeFormatter TIMESTAMP_FORMAT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final ObjectMapper objectMapper;

    public CovenantMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    // ---------------------------------------------------------------- SAP → DTO

    public HeaderDto toHeader(JsonNode n) {
        HeaderDto h = new HeaderDto();
        h.bukrs = text(n, "Bukrs");
        h.ranl = text(n, "Ranl");
        h.maxPenalChgPct = decimal(n, "MaxPenalChgPct");
        h.lastPenalChgPostDate = date(n, "LastPenalChgPostDate");
        h.workflowStatus = text(n, "WorkflowStatus");
        h.workflowStatusDesc = text(n, "WorkflowStatusDesc");
        h.wfInitiator = text(n, "WfInitiator");
        h.wfInitiatorName = text(n, "WfInitiatorName");
        h.wfInitiatedAt = dateTime(date(n, "WfInitiatedOnDate"), time(n, "WfInitiatedAtTime"));
        h.wfApprover = text(n, "WfApprover");
        h.wfApproverName = text(n, "WfApproverName");
        h.wfApprovedAt = dateTime(date(n, "WfApprovedOnDate"), time(n, "WfApprovedAtTime"));
        h.createdBy = text(n, "CreatedBy");
        h.createdAt = dateTime(date(n, "CreatedOnDate"), time(n, "CreatedAtTime"));
        h.changedBy = text(n, "ChangedBy");
        h.changedAt = dateTime(date(n, "ChangedOnDate"), time(n, "ChangedAtTime"));
        h.sourceofentry = text(n, "Sourceofentry");
        h.exists = h.ranl != null && !h.ranl.isEmpty();
        return h;
    }

    public ItemDto toItem(JsonNode n) {
        ItemDto i = new ItemDto();
        i.covId = guid(text(n, "CovId"));
        i.serialNo = text(n, "SerialNo");
        i.bukrs = text(n, "Bukrs");
        i.ranl = text(n, "Ranl");
        i.covCategory = text(n, "CovCategory");
        i.covCategoryDesc = text(n, "CovCategoryDesc");
        i.covType = text(n, "CovType");
        i.covTypeDesc = text(n, "CovTypeDesc");
        i.covValueType = text(n, "CovValueType");
        i.covKeyFigure = text(n, "CovKeyFigure");
        i.covKeyFigureDesc = text(n, "CovKeyFigureDesc");
        i.contractConseqType = text(n, "ContractConseqType");
        i.contractConseqTypeDesc = text(n, "ContractConseqTypeDesc");
        i.validFrom = date(n, "ValidFrom");
        i.validTo = date(n, "ValidTo");
        i.covenantOperator = text(n, "CovenantOperator");
        i.covenantValText = text(n, "CovenantValText");
        i.covenantValPctFrom = decimal(n, "CovenantValPctFrom");
        i.covenantValPctTo = decimal(n, "CovenantValPctTo");
        i.covenantValAmtFrom = decimal(n, "CovenantValAmtFrom");
        i.covenantValAmtTo = decimal(n, "CovenantValAmtTo");
        i.covenantValRatingAgency = text(n, "CovenantValRatingAgency");
        i.covenantValRatingFrom = text(n, "CovenantValRatingFrom");
        i.covenantValRatingTo = text(n, "CovenantValRatingTo");
        i.covenantValBoolean = bool(n, "CovenantValBoolean");
        i.currency = text(n, "Currency");
        i.lastMonitoringDate = date(n, "LastMonitoringDate");
        i.nextMonitoringDate = date(n, "NextMonitoringDate");
        i.monitoringFrequency = text(n, "MonitoringFrequency");
        i.monitoringPeriod = text(n, "MonitoringPeriod");
        i.monitoringPeriodDesc = text(n, "MonitoringPeriodDesc");
        i.penalChgPct = decimal(n, "PenalChgPct");
        i.remarks = text(n, "Remarks");
        i.longRemarks = text(n, "LongRemarks");
        i.covenantValueFrom = text(n, "CovenantValueFrom");
        i.covenantValueTo = text(n, "CovenantValueTo");
        i.createdBy = text(n, "CreatedBy");
        i.createdAt = timestamp(n, "CreatedAt");
        i.changedBy = text(n, "ChangedBy");
        i.changedAt = timestamp(n, "ChangedAt");
        i.sourceofentry = text(n, "Sourceofentry");
        return i;
    }

    public List<ItemDto> toItems(JsonNode results) {
        List<ItemDto> items = new ArrayList<>();
        if (results != null && results.isArray()) {
            for (JsonNode n : results) {
                items.add(toItem(n));
            }
        }
        return items;
    }

    public TypeDto toType(JsonNode n) {
        TypeDto t = new TypeDto();
        t.covType = text(n, "CovType");
        t.covTypeDesc = text(n, "CovTypeDesc");
        t.covValueType = text(n, "CovValueType");
        t.covValueTypeDesc = text(n, "CovValueTypeDesc");
        t.covCategory = text(n, "CovCategory");
        t.covCategoryDesc = text(n, "CovCategoryDesc");
        t.contractConseqType = text(n, "ContractConseqType");
        t.contractConseqTypeDesc = text(n, "ContractConseqTypeDesc");
        t.covKeyFigure = text(n, "CovKeyFigure");
        t.covKeyFigureDesc = text(n, "CovKeyFigureDesc");
        return t;
    }

    public ValueDto toValue(JsonNode n) {
        return new ValueDto(text(n, "Domain"), text(n, "Code"), text(n, "Description"));
    }

    /**
     * Unwraps OData V2 JSON: {@code {"d": {"results": [...]}}} → the array, {@code {"d": {...}}} → the entity,
     * and an already unwrapped node such as an expanded navigation {@code {"results": [...]}} → the array.
     */
    public JsonNode results(JsonNode body) {
        if (body == null || body.isNull() || body.isMissingNode()) {
            return objectMapper.createArrayNode();
        }
        JsonNode node = body.has("d") ? body.get("d") : body;
        if (node == null || node.isNull()) {
            return objectMapper.createArrayNode();
        }
        JsonNode results = node.get("results");
        return results != null && results.isArray() ? results : node;
    }

    // ---------------------------------------------------------------- DTO → SAP

    /** Body of POST/PUT CovenantItemSet: the writable properties only. */
    public ObjectNode itemPayload(ItemDto i) {
        ObjectNode o = objectMapper.createObjectNode();
        put(o, "Bukrs", i.bukrs);
        put(o, "Ranl", i.ranl);
        put(o, "CovCategory", i.covCategory);
        put(o, "CovType", i.covType);
        put(o, "CovKeyFigure", i.covKeyFigure);
        put(o, "ContractConseqType", i.contractConseqType);
        putDate(o, "ValidFrom", i.validFrom);
        putDate(o, "ValidTo", i.validTo);
        put(o, "CovenantOperator", i.covenantOperator);
        put(o, "CovenantValText", i.covenantValText);
        putDecimal(o, "CovenantValPctFrom", i.covenantValPctFrom);
        putDecimal(o, "CovenantValPctTo", i.covenantValPctTo);
        putDecimal(o, "CovenantValAmtFrom", i.covenantValAmtFrom);
        putDecimal(o, "CovenantValAmtTo", i.covenantValAmtTo);
        put(o, "CovenantValRatingAgency", i.covenantValRatingAgency);
        put(o, "CovenantValRatingFrom", i.covenantValRatingFrom);
        put(o, "CovenantValRatingTo", i.covenantValRatingTo);
        o.put("CovenantValBoolean", Boolean.TRUE.equals(i.covenantValBoolean));
        put(o, "Currency", i.currency);
        putDate(o, "LastMonitoringDate", i.lastMonitoringDate);
        putDate(o, "NextMonitoringDate", i.nextMonitoringDate);
        put(o, "MonitoringFrequency", i.monitoringFrequency);
        put(o, "MonitoringPeriod", i.monitoringPeriod);
        putDecimal(o, "PenalChgPct", i.penalChgPct);
        put(o, "Remarks", i.remarks);
        o.put("LongRemarks", i.longRemarks == null ? "" : i.longRemarks);
        return o;
    }

    /** Body of PUT CovenantHeaderSet: workflow write-back and the penal cap. */
    public ObjectNode headerPayload(HeaderDto h) {
        ObjectNode o = objectMapper.createObjectNode();
        put(o, "Bukrs", h.bukrs);
        put(o, "Ranl", h.ranl);
        putDecimal(o, "MaxPenalChgPct", h.maxPenalChgPct);
        putDate(o, "LastPenalChgPostDate", h.lastPenalChgPostDate);
        put(o, "WorkflowStatus", h.workflowStatus);
        put(o, "WfInitiator", h.wfInitiator);
        putDate(o, "WfInitiatedOnDate", h.wfInitiatedAt == null ? null : h.wfInitiatedAt.toLocalDate());
        putTime(o, "WfInitiatedAtTime", h.wfInitiatedAt == null ? null : h.wfInitiatedAt.toLocalTime());
        put(o, "WfApprover", h.wfApprover);
        putDate(o, "WfApprovedOnDate", h.wfApprovedAt == null ? null : h.wfApprovedAt.toLocalDate());
        putTime(o, "WfApprovedAtTime", h.wfApprovedAt == null ? null : h.wfApprovedAt.toLocalTime());
        return o;
    }

    // ---------------------------------------------------------------- field helpers

    static String text(JsonNode n, String field) {
        JsonNode v = n == null ? null : n.get(field);
        if (v == null || v.isNull()) {
            return null;
        }
        String s = v.asText();
        return s.isEmpty() ? null : s;
    }

    static BigDecimal decimal(JsonNode n, String field) {
        String s = text(n, field);
        if (s == null) {
            return null;
        }
        try {
            return new BigDecimal(s.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    static Boolean bool(JsonNode n, String field) {
        JsonNode v = n == null ? null : n.get(field);
        if (v == null || v.isNull()) {
            return null;
        }
        if (v.isBoolean()) {
            return v.asBoolean();
        }
        String s = v.asText().trim();
        return "X".equalsIgnoreCase(s) || "true".equalsIgnoreCase(s);
    }

    /** {@code /Date(ms)/} → the calendar date (UTC); SAP's initial date is sent as null or 1 Jan 0001 → null. */
    static LocalDate date(JsonNode n, String field) {
        Instant instant = instant(text(n, field));
        if (instant == null) {
            return null;
        }
        LocalDate d = LocalDateTime.ofInstant(instant, ZoneOffset.UTC).toLocalDate();
        return d.getYear() <= 1 ? null : d;
    }

    /**
     * A SAP TIMESTAMP field. The service sends it as a digit string {@code yyyymmddhhmmss} ("0" or blank when
     * the record has none); {@code /Date(ms)/} is accepted too in case the property is ever typed as DateTime.
     */
    static LocalDateTime timestamp(JsonNode n, String field) {
        String s = text(n, field);
        if (s == null) {
            return null;
        }
        s = s.trim();
        if (s.matches("\\d{14}")) {
            try {
                return LocalDateTime.parse(s, TIMESTAMP_FORMAT);
            } catch (DateTimeParseException e) {
                return null;
            }
        }
        if (s.matches("\\d+")) {
            return null; // "0" or a truncated value: no timestamp
        }
        Instant instant = instant(s);
        if (instant == null) {
            return null;
        }
        LocalDateTime t = LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
        return t.getYear() <= 1 ? null : t;
    }

    static LocalTime time(JsonNode n, String field) {
        String s = text(n, field);
        if (s == null) {
            return null;
        }
        Matcher m = ODATA_TIME.matcher(s.trim());
        if (!m.matches()) {
            return null;
        }
        return LocalTime.of(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)));
    }

    static LocalDateTime dateTime(LocalDate date, LocalTime time) {
        if (date == null) {
            return null;
        }
        return LocalDateTime.of(date, time == null ? LocalTime.MIDNIGHT : time);
    }

    static Instant instant(String odataDate) {
        if (odataDate == null) {
            return null;
        }
        Matcher m = ODATA_DATE.matcher(odataDate.trim());
        if (!m.matches()) {
            return null;
        }
        return Instant.ofEpochMilli(Long.parseLong(m.group(1)));
    }

    /** SAP may render Edm.Guid with or without the {@code guid'…'} wrapper; keep the bare value. */
    static String guid(String s) {
        if (s == null) {
            return null;
        }
        String t = s.trim();
        if (t.startsWith("guid'") && t.endsWith("'")) {
            t = t.substring(5, t.length() - 1);
        }
        return t;
    }

    private static void put(ObjectNode o, String field, String value) {
        o.put(field, value == null ? "" : value);
    }

    private static void putDecimal(ObjectNode o, String field, BigDecimal value) {
        o.put(field, value == null ? "0" : value.toPlainString());
    }

    private static void putDate(ObjectNode o, String field, LocalDate value) {
        if (value == null) {
            o.putNull(field);
        } else {
            long ms = value.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli();
            o.put(field, "/Date(" + ms + ")/");
        }
    }

    private static void putTime(ObjectNode o, String field, LocalTime value) {
        LocalTime t = value == null ? LocalTime.MIDNIGHT : value;
        o.put(field, String.format("PT%02dH%02dM%02dS", t.getHour(), t.getMinute(), t.getSecond()));
    }
}
