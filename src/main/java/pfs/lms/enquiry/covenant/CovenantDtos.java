package pfs.lms.enquiry.covenant;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * What the portal UI exchanges with {@link CovenantController}. Covenants live in SAP only
 * (service ZPFS_LMS_COVENANT_SRV); these classes are the JSON shape for the Angular module and carry no
 * persistence. Field names follow the SAP entity properties so the mapping stays obvious.
 */
public final class CovenantDtos {

    private CovenantDtos() {
    }

    /** CovenantHeader: one row per loan (ZCOVENANT_H) with workflow state and resolved names. */
    public static class HeaderDto {
        public String bukrs;
        public String ranl;
        public BigDecimal maxPenalChgPct;
        public LocalDate lastPenalChgPostDate;
        public String workflowStatus;
        public String workflowStatusDesc;
        public String wfInitiator;
        public String wfInitiatorName;
        public LocalDateTime wfInitiatedAt;
        public String wfApprover;
        public String wfApproverName;
        public LocalDateTime wfApprovedAt;
        public String createdBy;
        public LocalDateTime createdAt;
        public String changedBy;
        public LocalDateTime changedAt;
        public String sourceofentry;
        /** True when the header row exists in SAP (a loan without covenants has none yet). */
        public boolean exists;
    }

    /** CovenantItem: one covenant of the loan (ZCOVENANT_I + descriptions + long text). */
    public static class ItemDto {
        public String covId;
        public String serialNo;
        public String bukrs;
        public String ranl;
        public String covCategory;
        public String covCategoryDesc;
        public String covType;
        public String covTypeDesc;
        /** Value type text as SAP returns it (the code is on {@link TypeDto#covValueType}). */
        public String covValueType;
        public String covKeyFigure;
        public String covKeyFigureDesc;
        public String contractConseqType;
        public String contractConseqTypeDesc;
        public LocalDate validFrom;
        public LocalDate validTo;
        public String covenantOperator;
        public String covenantValText;
        public BigDecimal covenantValPctFrom;
        public BigDecimal covenantValPctTo;
        public BigDecimal covenantValAmtFrom;
        public BigDecimal covenantValAmtTo;
        public String covenantValRatingAgency;
        public String covenantValRatingFrom;
        public String covenantValRatingTo;
        public Boolean covenantValBoolean;
        public String currency;
        public LocalDate lastMonitoringDate;
        public LocalDate nextMonitoringDate;
        public String monitoringFrequency;
        public String monitoringPeriod;
        public String monitoringPeriodDesc;
        public BigDecimal penalChgPct;
        public String remarks;
        public String longRemarks;
        /** Display values built by SAP (e.g. "10.00 %", "AAA"). */
        public String covenantValueFrom;
        public String covenantValueTo;
        public String createdBy;
        public LocalDateTime createdAt;
        public String changedBy;
        public LocalDateTime changedAt;
        public String sourceofentry;
    }

    /** CovenantType: master list entry (ZCOV_TYPE with descriptions). */
    public static class TypeDto {
        public String covType;
        public String covTypeDesc;
        public String covValueType;
        public String covValueTypeDesc;
        public String covCategory;
        public String covCategoryDesc;
        public String contractConseqType;
        public String contractConseqTypeDesc;
        public String covKeyFigure;
        public String covKeyFigureDesc;
    }

    /** ValueList: one domain value (code + text). */
    public static class ValueDto {
        public String domain;
        public String code;
        public String description;

        public ValueDto() {
        }

        public ValueDto(String domain, String code, String description) {
            this.domain = domain;
            this.code = code;
            this.description = description;
        }
    }

    /** The portal's loan the covenants belong to (from the loan application; SAP knows only Bukrs/Ranl). */
    public static class LoanDto {
        public String loanApplicationId;
        public String loanContractId;
        public Integer enquiryNo;
        public String projectName;
        public String borrowerName;
        public String borrowerNumber;
        public String functionalStatusDescription;
    }

    /** Everything the covenants page needs in one call. */
    public static class PageDto {
        /** Set when the page was opened by loan application (from Loan Contracts). */
        public LoanDto loan;
        public HeaderDto header;
        public List<ItemDto> items = new ArrayList<>();
        /** Sum of the items' penal charge percentages (what SAP posts if every covenant is breached). */
        public BigDecimal penalChgPctTotal = BigDecimal.ZERO;
    }

    /** Request of "Add from master list": the covenant types to add to the loan. */
    public static class AddFromMasterListRequest {
        public List<String> covTypes = new ArrayList<>();
    }

    /** Whether the signed-in user may change covenants (drives the buttons). */
    public static class AccessDto {
        public boolean canWrite;
        public String user;
        public String role;
        public List<String> writeRoles;

        public AccessDto(boolean canWrite, String user, String role, List<String> writeRoles) {
            this.canWrite = canWrite;
            this.user = user;
            this.role = role;
            this.writeRoles = writeRoles;
        }
    }
}
