package pfs.lms.enquiry.covenant;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import pfs.lms.enquiry.config.ApiController;
import pfs.lms.enquiry.covenant.CovenantDtos.AccessDto;
import pfs.lms.enquiry.covenant.CovenantDtos.AddFromMasterListRequest;
import pfs.lms.enquiry.covenant.CovenantDtos.HeaderDto;
import pfs.lms.enquiry.covenant.CovenantDtos.ItemDto;
import pfs.lms.enquiry.covenant.CovenantDtos.PageDto;
import pfs.lms.enquiry.covenant.CovenantDtos.TypeDto;
import pfs.lms.enquiry.covenant.CovenantDtos.ValueDto;
import pfs.lms.enquiry.exception.LmsException;

import javax.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * REST API of Covenants Management, under /api (from {@link ApiController}). Every signed-in user may read;
 * creating, changing and deleting need a write role (see {@link CovenantAuthorizationService}). The data lives
 * in SAP; nothing here is persisted in the portal.
 *
 * <pre>
 * GET    /api/covenants/access                     who may write
 * GET    /api/covenants/types                      master list (ZCOV_TYPE)
 * GET    /api/covenants/values/{domain}            value list of a domain (ZCOV_OPERATOR, …)
 * GET    /api/covenants/loans/{ranl}               header + items + penal total
 * GET    /api/covenants/loan-applications/{id}      the same for a portal loan application (+ loan summary)
 * POST   /api/covenants/loans/{ranl}/items         create one covenant
 * POST   /api/covenants/loans/{ranl}/from-master-list   {covTypes:[…]} → created items
 * PUT    /api/covenants/loans/{ranl}/max-penal-charge   {"maxPenalChgPct": 5.00}
 * GET    /api/covenants/items/{covId}
 * PUT    /api/covenants/items/{covId}
 * DELETE /api/covenants/items/{covId}
 * </pre>
 */
@ApiController
public class CovenantController {

    private final CovenantService service;
    private final CovenantAuthorizationService authorization;

    public CovenantController(CovenantService service, CovenantAuthorizationService authorization) {
        this.service = service;
        this.authorization = authorization;
    }

    @GetMapping("/covenants/access")
    public ResponseEntity<AccessDto> access(HttpServletRequest request) {
        return ResponseEntity.ok(authorization.getAccess(currentUser(request)));
    }

    @GetMapping("/covenants/types")
    public ResponseEntity<List<TypeDto>> types(HttpServletRequest request) {
        requireUser(request);
        return ResponseEntity.ok(service.getTypes());
    }

    @GetMapping("/covenants/values/{domain}")
    public ResponseEntity<List<ValueDto>> values(@PathVariable String domain, HttpServletRequest request) {
        requireUser(request);
        return ResponseEntity.ok(service.getValues(domain));
    }

    @GetMapping("/covenants/loans/{ranl}")
    public ResponseEntity<PageDto> page(@PathVariable String ranl, HttpServletRequest request) {
        requireUser(request);
        return ResponseEntity.ok(service.getPage(ranl));
    }

    @GetMapping("/covenants/loan-applications/{loanApplicationId}")
    public ResponseEntity<PageDto> pageByLoanApplication(@PathVariable UUID loanApplicationId, HttpServletRequest request) {
        requireUser(request);
        return ResponseEntity.ok(service.getPageByLoanApplication(loanApplicationId));
    }

    @PostMapping("/covenants/loans/{ranl}/items")
    public ResponseEntity<ItemDto> create(@PathVariable String ranl, @RequestBody ItemDto item,
                                          HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createItem(ranl, item, requireUser(request)));
    }

    @PostMapping("/covenants/loans/{ranl}/from-master-list")
    public ResponseEntity<List<ItemDto>> addFromMasterList(@PathVariable String ranl,
                                                           @RequestBody AddFromMasterListRequest body,
                                                           HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.addFromMasterList(ranl, body == null ? null : body.covTypes, requireUser(request)));
    }

    @PutMapping("/covenants/loans/{ranl}/max-penal-charge")
    public ResponseEntity<HeaderDto> maxPenalCharge(@PathVariable String ranl, @RequestBody Map<String, Object> body,
                                                    HttpServletRequest request) {
        Object value = body == null ? null : body.get("maxPenalChgPct");
        BigDecimal pct = value == null || value.toString().trim().isEmpty() ? null : new BigDecimal(value.toString());
        return ResponseEntity.ok(service.updateMaxPenalCharge(ranl, pct, requireUser(request)));
    }

    @GetMapping("/covenants/items/{covId}")
    public ResponseEntity<ItemDto> item(@PathVariable String covId, HttpServletRequest request) {
        requireUser(request);
        return ResponseEntity.ok(service.getItem(covId));
    }

    @PutMapping("/covenants/items/{covId}")
    public ResponseEntity<ItemDto> update(@PathVariable String covId, @RequestBody ItemDto item,
                                          HttpServletRequest request) {
        return ResponseEntity.ok(service.updateItem(covId, item, requireUser(request)));
    }

    @DeleteMapping("/covenants/items/{covId}")
    public ResponseEntity<Void> delete(@PathVariable String covId, HttpServletRequest request) {
        service.deleteItem(covId, requireUser(request));
        return ResponseEntity.noContent().build();
    }

    private static String requireUser(HttpServletRequest request) {
        String user = currentUser(request);
        if (user == null) {
            throw new LmsException("Please sign in.", HttpStatus.UNAUTHORIZED);
        }
        return user;
    }

    private static String currentUser(HttpServletRequest request) {
        return request.getUserPrincipal() != null ? request.getUserPrincipal().getName() : null;
    }
}
