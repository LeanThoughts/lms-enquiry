package pfs.lms.enquiry.covenant;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import pfs.lms.enquiry.covenant.CovenantDtos.HeaderDto;
import pfs.lms.enquiry.covenant.CovenantDtos.ItemDto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** OData V2 JSON of ZPFS_LMS_COVENANT_SRV ↔ DTOs, without Spring. */
class CovenantMapperTest {

    private final ObjectMapper om = new ObjectMapper();
    private final CovenantMapper mapper = new CovenantMapper(om);

    @Test
    void readsHeaderWithExpandedItems() throws Exception {
        String json = "{\"d\":{\"__metadata\":{},\"Bukrs\":\"PFS\",\"Ranl\":\"0000020000231\","
                + "\"MaxPenalChgPct\":\"5.00\",\"LastPenalChgPostDate\":null,\"WorkflowStatus\":\"2\","
                + "\"WorkflowStatusDesc\":\"Approved\",\"WfInitiator\":\"SKHAN\",\"WfInitiatedOnDate\":\"/Date(1765670400000)/\","
                + "\"WfInitiatedAtTime\":\"PT10H41M05S\",\"WfApprover\":\"\",\"WfApprovedOnDate\":null,\"WfApprovedAtTime\":\"PT00H00M00S\","
                + "\"Covenants\":{\"results\":[{\"CovId\":\"005056A7-1234-1EEF-9FE4-ABCDEF012345\",\"SerialNo\":\"0002\","
                + "\"CovType\":\"COV002\",\"CovTypeDesc\":\"DSCR\",\"CovValueType\":\"Fixed percentage\","
                + "\"ValidFrom\":\"/Date(1735689600000)/\",\"ValidTo\":null,\"CovenantValPctFrom\":\"1.25\","
                + "\"CovenantValBoolean\":false,\"PenalChgPct\":\"0.500\",\"LongRemarks\":\"line 1\\nline 2\","
                + "\"CreatedAt\":\"20251214104105\",\"ChangedAt\":\"0 \"}]}}}";
        JsonNode d = mapper.results(om.readTree(json));

        HeaderDto h = mapper.toHeader(d);
        assertEquals("PFS", h.bukrs);
        assertEquals(new BigDecimal("5.00"), h.maxPenalChgPct);
        assertNull(h.lastPenalChgPostDate);
        assertEquals("2", h.workflowStatus);
        assertEquals(LocalDateTime.of(2025, 12, 14, 10, 41, 5), h.wfInitiatedAt);
        assertNull(h.wfApprover);
        assertNull(h.wfApprovedAt);

        ItemDto i = mapper.toItems(mapper.results(d.path("Covenants"))).get(0);
        assertEquals("005056A7-1234-1EEF-9FE4-ABCDEF012345", i.covId);
        assertEquals("0002", i.serialNo);
        assertEquals(LocalDate.of(2025, 1, 1), i.validFrom);
        assertNull(i.validTo);
        assertEquals(new BigDecimal("1.25"), i.covenantValPctFrom);
        assertEquals(Boolean.FALSE, i.covenantValBoolean);
        assertEquals(new BigDecimal("0.500"), i.penalChgPct);
        assertEquals("line 1\nline 2", i.longRemarks);
        assertEquals(LocalDateTime.of(2025, 12, 14, 10, 41, 5), i.createdAt);
        assertNull(i.changedAt);
    }

    @Test
    void unwrapsExpandedNavigationWithoutDWrapper() throws Exception {
        JsonNode body = om.readTree("{\"d\":{\"Ranl\":\"1\",\"Covenants\":{\"results\":[{\"CovId\":\"A\"},{\"CovId\":\"B\"}]}}}");
        JsonNode d = mapper.results(body);
        assertEquals("1", d.get("Ranl").asText());
        assertEquals(2, mapper.toItems(mapper.results(d.path("Covenants"))).size());
        assertEquals(0, mapper.toItems(mapper.results(d.path("Missing"))).size());
    }

    @Test
    void timestampsComeAsDigitStringsOrODataDates() {
        ObjectNode n = om.createObjectNode().put("A", "20261219170000").put("B", "0").put("C", "/Date(1765708865000)/").put("D", "");
        assertEquals(LocalDateTime.of(2026, 12, 19, 17, 0, 0), CovenantMapper.timestamp(n, "A"));
        assertNull(CovenantMapper.timestamp(n, "B"));
        assertEquals(LocalDateTime.of(2025, 12, 14, 10, 41, 5), CovenantMapper.timestamp(n, "C"));
        assertNull(CovenantMapper.timestamp(n, "D"));
    }

    @Test
    void stripsGuidWrapperAndTreatsYearOneAsNull() {
        assertEquals("ABC", CovenantMapper.guid("guid'ABC'"));
        assertEquals("ABC", CovenantMapper.guid("ABC"));
        ObjectNode n = om.createObjectNode().put("ValidTo", "/Date(-62135596800000)/"); // 0001-01-01
        assertNull(CovenantMapper.date(n, "ValidTo"));
    }

    @Test
    void writesItemPayloadInODataFormat() {
        ItemDto i = new ItemDto();
        i.bukrs = "PFS";
        i.ranl = "20000231";
        i.covType = "COV026";
        i.validFrom = LocalDate.of(2025, 1, 1);
        i.covenantValPctFrom = new BigDecimal("10.5");
        i.covenantValBoolean = null;
        i.longRemarks = null;

        ObjectNode o = mapper.itemPayload(i);
        assertEquals("/Date(1735689600000)/", o.get("ValidFrom").asText());
        assertTrue(o.get("ValidTo").isNull());
        assertEquals("10.5", o.get("CovenantValPctFrom").asText());
        assertEquals("0", o.get("PenalChgPct").asText());
        assertFalse(o.get("CovenantValBoolean").asBoolean());
        assertEquals("", o.get("LongRemarks").asText());
        assertFalse(o.has("CovId"), "keys and read-only fields are not sent");
        assertFalse(o.has("CreatedAt"));
    }

    @Test
    void writesHeaderWorkflowFields() {
        HeaderDto h = new HeaderDto();
        h.bukrs = "PFS";
        h.ranl = "20000231";
        h.workflowStatus = "1";
        h.wfInitiator = "SKHAN";
        h.wfInitiatedAt = LocalDateTime.of(2026, 12, 19, 9, 5, 7);
        ObjectNode o = mapper.headerPayload(h);
        assertEquals("1", o.get("WorkflowStatus").asText());
        assertEquals("PT09H05M07S", o.get("WfInitiatedAtTime").asText());
        assertTrue(o.get("WfInitiatedOnDate").asText().startsWith("/Date("));
        assertTrue(o.get("WfApprovedOnDate").isNull());
        assertEquals("PT00H00M00S", o.get("WfApprovedAtTime").asText());
    }

    @Test
    void keysAreEncoded() {
        assertEquals("Bukrs='PFS',Ranl='20000231'", CovenantSapClient.headerKey("PFS", "20000231"));
        assertEquals("guid'005056A7-1234-1EEF-9FE4-ABCDEF012345'",
                CovenantSapClient.itemKey("005056A7-1234-1EEF-9FE4-ABCDEF012345"));
    }
}
