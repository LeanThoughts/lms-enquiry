package pfs.lms.enquiry.covenant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import pfs.lms.enquiry.covenant.CovenantDtos.AccessDto;
import pfs.lms.enquiry.domain.User;
import pfs.lms.enquiry.exception.LmsException;
import pfs.lms.enquiry.repository.UserRepository;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Write access uses the {@code LoanContracts.Covenants.Edit} Entra permission when present in the security
 * context (falling back to {@code LoanContracts.Collaterals.Edit} until the covenants app role exists);
 * otherwise the roles in {@code covenant.write-roles} (default ZLM023, ZLM018, ZLM035) apply.
 * {@code covenant.authorization.enabled=false} gives every user write access (local testing).
 */
@Service
public class CovenantAuthorizationService {

    private static final Logger log = LoggerFactory.getLogger(CovenantAuthorizationService.class);
    private static final List<String> EDIT_AUTHORITIES =
            List.of("LoanContracts.Covenants.Edit", "LoanContracts.Collaterals.Edit");

    private final UserRepository userRepository;
    private final boolean enabled;
    private final List<String> writeRoles;

    public CovenantAuthorizationService(UserRepository userRepository,
                                        @Value("${covenant.authorization.enabled:true}") boolean enabled,
                                        @Value("${covenant.write-roles:ZLM023,ZLM018,ZLM035}") String writeRoles) {
        this.userRepository = userRepository;
        this.enabled = enabled;
        this.writeRoles = Arrays.stream(writeRoles.split(","))
                .map(String::trim)
                .filter(role -> !role.isEmpty())
                .collect(Collectors.toList());
    }

    public AccessDto getAccess(String principalName) {
        User user = principalName == null ? null : userRepository.findByEmail(principalName);
        String role = user != null ? user.getRole() : null;
        boolean canWrite = !enabled || hasEditAuthority()
                || (user != null && user.isStatus() && role != null && writeRoles.contains(role.trim()));
        return new AccessDto(canWrite, principalName, role, writeRoles);
    }

    private static boolean hasEditAuthority() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            return false;
        }
        for (GrantedAuthority authority : authentication.getAuthorities()) {
            if (EDIT_AUTHORITIES.contains(authority.getAuthority())) {
                return true;
            }
        }
        return false;
    }

    public void checkWriteAccess(String principalName) {
        if (!getAccess(principalName).canWrite) {
            log.warn("Covenants Management write access denied for {}", principalName);
            throw new LmsException("You are not authorised to create, change or delete covenants (display only).",
                    HttpStatus.FORBIDDEN);
        }
    }
}
