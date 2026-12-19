package pfs.lms.enquiry.covenant;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import pfs.lms.enquiry.covenant.CovenantDtos.HeaderDto;
import pfs.lms.enquiry.covenant.CovenantDtos.ItemDto;
import pfs.lms.enquiry.covenant.CovenantDtos.LoanDto;
import pfs.lms.enquiry.domain.LoanApplication;
import pfs.lms.enquiry.domain.Partner;
import pfs.lms.enquiry.repository.LoanApplicationRepository;
import pfs.lms.enquiry.repository.PartnerRepository;
import pfs.lms.enquiry.covenant.CovenantDtos.PageDto;
import pfs.lms.enquiry.covenant.CovenantDtos.TypeDto;
import pfs.lms.enquiry.covenant.CovenantDtos.ValueDto;
import pfs.lms.enquiry.exception.LmsException;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Covenants of a loan: read, create (single or from the master list), change, delete and the workflow
 * write-back on the header — all in SAP through {@link CovenantSapClient}. The portal keeps nothing of its own
 * except the Activiti approval task (see the workflow listener that calls {@link #setWorkflowStatus}).
 * <p>
 * Rules enforced here, not in the UI: write access by role; no change while the header is
 * "Approval in Process"; the total penal charge of all covenants may not exceed the header's cap when a cap is
 * set. Covenant types and value lists change rarely and are cached for {@code covenant.cache-minutes}.
 */
@Service
public class CovenantService {

    private static final Logger log = LoggerFactory.getLogger(CovenantService.class);

    /** Domain ZCOV_WF_STATUS. */
    public static final String WF_NOT_INITIATED = "0";
    public static final String WF_IN_PROCESS = "1";
    public static final String WF_APPROVED = "2";
    public static final String WF_REJECTED = "3";

    private final CovenantSapClient sap;
    private final CovenantMapper mapper;
    private final CovenantAuthorizationService authorization;
    private final LoanApplicationRepository loanApplicationRepository;
    private final PartnerRepository partnerRepository;
    private final ObjectMapper objectMapper;
    private final String companyCode;
    private final Duration cacheTtl;

    private final Map<String, Cached<List<ValueDto>>> valueCache = new ConcurrentHashMap<>();
    private volatile Cached<List<TypeDto>> typeCache;

    public CovenantService(CovenantSapClient sap,
                           CovenantAuthorizationService authorization,
                           LoanApplicationRepository loanApplicationRepository,
                           PartnerRepository partnerRepository,
                           ObjectMapper objectMapper,
                           @Value("${covenant.company-code:PFS}") String companyCode,
                           @Value("${covenant.cache-minutes:30}") long cacheMinutes) {
        this.sap = sap;
        this.mapper = new CovenantMapper(objectMapper);
        this.authorization = authorization;
        this.loanApplicationRepository = loanApplicationRepository;
        this.partnerRepository = partnerRepository;
        this.objectMapper = objectMapper;
        this.companyCode = companyCode;
        this.cacheTtl = Duration.ofMinutes(cacheMinutes);
    }

    // ---------------------------------------------------------------- reads

    /** Header + items of a loan in one SAP call. A loan without covenants gets an empty page (exists=false). */
    public PageDto getPage(String ranl) {
        PageDto page = new PageDto();
        JsonNode body = sap.readHeaderWithItems(companyCode, ranl);
        if (body == null) {
            page.header = emptyHeader(ranl);
            return page;
        }
        JsonNode d = mapper.results(body);
        page.header = mapper.toHeader(d);
        page.header.exists = true;
        page.items = mapper.toItems(mapper.results(d.path("Covenants")));
        page.items.sort(Comparator.comparing((ItemDto i) -> i.serialNo == null ? "" : i.serialNo));
        page.penalChgPctTotal = page.items.stream()
                .map(i -> i.penalChgPct == null ? BigDecimal.ZERO : i.penalChgPct)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return page;
    }

    /**
     * The page for a portal loan application (how Loan Contracts opens it): resolves the SAP contract number
     * from the loan application and adds the loan summary. A loan without a contract number has no covenants yet.
     */
    public PageDto getPageByLoanApplication(UUID loanApplicationId) {
        LoanApplication loanApplication = loanApplicationRepository.findById(loanApplicationId)
                .orElseThrow(() -> new LmsException("Loan application not found.", HttpStatus.NOT_FOUND));
        String ranl = loanApplication.getLoanContractId();
        if (ranl == null || ranl.trim().isEmpty()) {
            throw new LmsException("This loan has no SAP loan contract yet; covenants can be maintained once the contract "
                    + "exists in SAP.", HttpStatus.BAD_REQUEST);
        }
        PageDto page = getPage(ranl.trim());
        page.loan = loanSummary(loanApplication);
        return page;
    }

    private LoanDto loanSummary(LoanApplication loanApplication) {
        LoanDto dto = new LoanDto();
        dto.loanApplicationId = String.valueOf(loanApplication.getId());
        dto.loanContractId = loanApplication.getLoanContractId();
        dto.enquiryNo = Math.toIntExact(loanApplication.getEnquiryNo() != null ? loanApplication.getEnquiryNo().getId() : null);
        dto.projectName = loanApplication.getProjectName();
        dto.borrowerNumber = loanApplication.getbusPartnerNumber();
        dto.functionalStatusDescription = loanApplication.getFunctionalStatusDescription();
        if (loanApplication.getLoanApplicant() != null) {
            Optional<Partner> partner = partnerRepository.findById(loanApplication.getLoanApplicant());
            partner.ifPresent(value -> dto.borrowerName = value.getPartyName1());
        }
        return dto;
    }

    public ItemDto getItem(String covId) {
        return mapper.toItem(mapper.results(sap.readItem(covId)));
    }

    public List<TypeDto> getTypes() {
        Cached<List<TypeDto>> cached = typeCache;
        if (cached == null || cached.expired()) {
            List<TypeDto> types = new ArrayList<>();
            for (JsonNode n : mapper.results(sap.readTypes())) {
                types.add(mapper.toType(n));
            }
            types.sort(Comparator.comparing((TypeDto t) -> t.covType == null ? "" : t.covType));
            cached = new Cached<>(types, cacheTtl);
            typeCache = cached;
        }
        return cached.value;
    }

    public List<ValueDto> getValues(String domain) {
        String key = domain.trim().toUpperCase();
        Cached<List<ValueDto>> cached = valueCache.get(key);
        if (cached == null || cached.expired()) {
            List<ValueDto> values = new ArrayList<>();
            for (JsonNode n : mapper.results(sap.readValues(key))) {
                values.add(mapper.toValue(n));
            }
            cached = new Cached<>(values, cacheTtl);
            valueCache.put(key, cached);
        }
        return cached.value;
    }

    public void clearCaches() {
        typeCache = null;
        valueCache.clear();
    }

    // ---------------------------------------------------------------- writes

    public ItemDto createItem(String ranl, ItemDto item, String user) {
        authorization.checkWriteAccess(user);
        PageDto page = getPage(ranl);
        checkChangeable(page.header);
        if (item.covType == null || item.covType.trim().isEmpty()) {
            throw new LmsException("Choose a covenant type.", HttpStatus.BAD_REQUEST);
        }
        item.bukrs = companyCode;
        item.ranl = ranl;
        checkPenalCap(page, item, null);
        JsonNode created = sap.createItem(mapper.itemPayload(item));
        log.info("Covenants: {} created covenant type {} on loan {}", user, item.covType, ranl);
        return mapper.toItem(mapper.results(created));
    }

    /** "Add from master list": one covenant per type with the type's defaults; values are set afterwards. */
    public List<ItemDto> addFromMasterList(String ranl, List<String> covTypes, String user) {
        authorization.checkWriteAccess(user);
        if (covTypes == null || covTypes.isEmpty()) {
            throw new LmsException("Select at least one covenant type.", HttpStatus.BAD_REQUEST);
        }
        PageDto page = getPage(ranl);
        checkChangeable(page.header);
        List<ItemDto> created = new ArrayList<>();
        for (String covType : covTypes) {
            ObjectNode payload = objectMapper.createObjectNode();
            payload.put("Bukrs", companyCode);
            payload.put("Ranl", ranl);
            payload.put("CovType", covType);
            created.add(mapper.toItem(mapper.results(sap.createItem(payload))));
        }
        log.info("Covenants: {} added {} covenant(s) from the master list to loan {}", user, created.size(), ranl);
        return created;
    }

    public ItemDto updateItem(String covId, ItemDto item, String user) {
        authorization.checkWriteAccess(user);
        ItemDto current = getItem(covId);
        PageDto page = getPage(current.ranl);
        checkChangeable(page.header);
        item.bukrs = current.bukrs;
        item.ranl = current.ranl;
        if (item.covType == null || item.covType.isEmpty()) {
            item.covType = current.covType;
        }
        checkPenalCap(page, item, covId);
        JsonNode saved = sap.updateItem(covId, mapper.itemPayload(item));
        log.info("Covenants: {} changed covenant {} of loan {}", user, covId, current.ranl);
        return mapper.toItem(mapper.results(saved));
    }

    public void deleteItem(String covId, String user) {
        authorization.checkWriteAccess(user);
        ItemDto current = getItem(covId);
        checkChangeable(getPage(current.ranl).header);
        sap.deleteItem(covId);
        log.info("Covenants: {} deleted covenant {} of loan {}", user, covId, current.ranl);
    }

    /** The penal charge cap on the header (MaxPenalChgPct). */
    public HeaderDto updateMaxPenalCharge(String ranl, BigDecimal maxPenalChgPct, String user) {
        authorization.checkWriteAccess(user);
        PageDto page = getPage(ranl);
        checkChangeable(page.header);
        if (!page.header.exists) {
            throw new LmsException("Add a covenant first; the header is created with the first covenant.", HttpStatus.BAD_REQUEST);
        }
        if (maxPenalChgPct != null && maxPenalChgPct.signum() > 0 && page.penalChgPctTotal.compareTo(maxPenalChgPct) > 0) {
            throw new LmsException("The covenants already add up to " + page.penalChgPctTotal.toPlainString()
                    + " %, more than the cap of " + maxPenalChgPct.toPlainString() + " %.", HttpStatus.BAD_REQUEST);
        }
        page.header.maxPenalChgPct = maxPenalChgPct;
        sap.updateHeader(companyCode, ranl, mapper.headerPayload(page.header));
        return getPage(ranl).header;
    }

    /**
     * Workflow write-back used by the approval process: status (ZCOV_WF_STATUS), initiator or approver with
     * the current time. Not role-checked here — the caller (the workflow) has already decided.
     */
    public HeaderDto setWorkflowStatus(String ranl, String status, String initiator, String approver) {
        PageDto page = getPage(ranl);
        if (!page.header.exists) {
            throw new LmsException("Loan " + ranl + " has no covenants to send for approval.", HttpStatus.BAD_REQUEST);
        }
        HeaderDto h = page.header;
        h.workflowStatus = status;
        LocalDateTime now = LocalDateTime.now();
        if (initiator != null) {
            h.wfInitiator = initiator;
            h.wfInitiatedAt = now;
        }
        if (approver != null) {
            h.wfApprover = approver;
            h.wfApprovedAt = now;
        }
        sap.updateHeader(companyCode, ranl, mapper.headerPayload(h));
        log.info("Covenants: loan {} workflow status → {} (initiator {}, approver {})", ranl, status, initiator, approver);
        return getPage(ranl).header;
    }

    // ---------------------------------------------------------------- rules

    private void checkChangeable(HeaderDto header) {
        if (header != null && WF_IN_PROCESS.equals(header.workflowStatus)) {
            throw new LmsException("The covenants are waiting for approval and cannot be changed until the approver "
                    + "approves or rejects them.", HttpStatus.CONFLICT);
        }
    }

    /** Sum of penal charges after the change may not exceed the header cap (when a cap is set). */
    private void checkPenalCap(PageDto page, ItemDto changed, String replacedCovId) {
        BigDecimal cap = page.header == null ? null : page.header.maxPenalChgPct;
        if (cap == null || cap.signum() <= 0) {
            return;
        }
        BigDecimal total = changed.penalChgPct == null ? BigDecimal.ZERO : changed.penalChgPct;
        for (ItemDto i : page.items) {
            if (replacedCovId != null && replacedCovId.equalsIgnoreCase(i.covId)) {
                continue;
            }
            total = total.add(i.penalChgPct == null ? BigDecimal.ZERO : i.penalChgPct);
        }
        if (total.compareTo(cap) > 0) {
            throw new LmsException("Penal charges would add up to " + total.toPlainString()
                    + " %, more than the loan's cap of " + cap.toPlainString() + " %.", HttpStatus.BAD_REQUEST);
        }
    }

    private HeaderDto emptyHeader(String ranl) {
        HeaderDto h = new HeaderDto();
        h.bukrs = companyCode;
        h.ranl = ranl;
        h.workflowStatus = WF_NOT_INITIATED;
        h.workflowStatusDesc = "Not Initiated";
        h.exists = false;
        return h;
    }

    private static final class Cached<T> {
        final T value;
        final Instant until;

        Cached(T value, Duration ttl) {
            this.value = value;
            this.until = Instant.now().plus(ttl);
        }

        boolean expired() {
            return Instant.now().isAfter(until);
        }
    }
}
