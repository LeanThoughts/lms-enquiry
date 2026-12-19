package pfs.lms.enquiry.covenant;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResponseErrorHandler;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriUtils;
import pfs.lms.enquiry.exception.LmsException;
import pfs.lms.enquiry.sapintegrationservice.SapRestTemplates;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;

/**
 * HTTP access to the Gateway service ZPFS_LMS_COVENANT_SRV. Knows URLs, authentication, CSRF and SAP's error
 * format; knows nothing about the DTOs (that is {@link CovenantMapper}). Every call goes through
 * {@link SapRestTemplates#logged()} and therefore into the SAP HTTP log.
 * <p>
 * Writes (POST/PUT/DELETE) first fetch a CSRF token with a GET on {@code $metadata} and replay the token with the
 * session cookies of that GET, as Gateway requires. A failed SAP call surfaces as {@link LmsException} with the
 * message SAP returned ({@code error.message.value}): 404 → NOT_FOUND, 400/409 → BAD_REQUEST, everything else →
 * BAD_GATEWAY.
 */
@Component
public class CovenantSapClient {

    private static final Logger log = LoggerFactory.getLogger(CovenantSapClient.class);

    private final String baseUrl;
    private final String serviceUri;
    private final String client;
    private final String authorization;
    private final ObjectMapper objectMapper;

    public CovenantSapClient(@Value("${sap.baseUrl}") String baseUrl,
                             @Value("${covenant.sap.serviceUri:/sap/opu/odata/sap/ZPFS_LMS_COVENANT_SRV}") String serviceUri,
                             @Value("${sap.client:}") String client,
                             @Value("${sap.userName}") String userName,
                             @Value("${sap.password}") String password,
                             ObjectMapper objectMapper) {
        this.baseUrl = stripTrailingSlash(baseUrl);
        this.serviceUri = stripTrailingSlash(serviceUri.startsWith("/") ? serviceUri : "/" + serviceUri);
        this.client = client == null ? "" : client.trim();
        this.authorization = "Basic " + Base64.getEncoder()
                .encodeToString((userName + ":" + password).getBytes(StandardCharsets.US_ASCII));
        this.objectMapper = objectMapper;
    }

    // ---------------------------------------------------------------- reads

    /** CovenantHeaderSet(Bukrs,Ranl)?$expand=Covenants — header with its items; null when SAP has no header. */
    public JsonNode readHeaderWithItems(String bukrs, String ranl) {
        String path = "/CovenantHeaderSet(" + headerKey(bukrs, ranl) + ")";
        ResponseEntity<String> response = exchange(HttpMethod.GET, path, "$expand=Covenants", null, null);
        if (response.getStatusCode() == HttpStatus.NOT_FOUND) {
            return null;
        }
        return body(response, "reading the covenants of loan " + ranl);
    }

    /** CovenantItemSet(guid'…') — one covenant. */
    public JsonNode readItem(String covId) {
        ResponseEntity<String> response = exchange(HttpMethod.GET, "/CovenantItemSet(" + itemKey(covId) + ")", null, null, null);
        return body(response, "reading covenant " + covId);
    }

    /** CovenantTypeSet — the master list. */
    public JsonNode readTypes() {
        ResponseEntity<String> response = exchange(HttpMethod.GET, "/CovenantTypeSet", null, null, null);
        return body(response, "reading the covenant types");
    }

    /** ValueListSet?$filter=Domain eq '…' — the values of one domain (ZCOV_OPERATOR, ZCOV_CATEGORY, …). */
    public JsonNode readValues(String domain) {
        String filter = "$filter=" + UriUtils.encodeQueryParam("Domain eq '" + domain + "'", StandardCharsets.UTF_8);
        ResponseEntity<String> response = exchange(HttpMethod.GET, "/ValueListSet", filter, null, null);
        return body(response, "reading the values of " + domain);
    }

    // ---------------------------------------------------------------- writes

    public JsonNode createItem(JsonNode payload) {
        Csrf csrf = fetchCsrf();
        ResponseEntity<String> response = exchange(HttpMethod.POST, "/CovenantItemSet", null, payload, csrf);
        return body(response, "creating the covenant");
    }

    public JsonNode updateItem(String covId, JsonNode payload) {
        Csrf csrf = fetchCsrf();
        ResponseEntity<String> response = exchange(HttpMethod.PUT, "/CovenantItemSet(" + itemKey(covId) + ")", null, payload, csrf);
        check(response, "changing covenant " + covId);
        // Gateway answers a PUT with 204 No Content: read the item back for the caller
        return readItem(covId);
    }

    public void deleteItem(String covId) {
        Csrf csrf = fetchCsrf();
        ResponseEntity<String> response = exchange(HttpMethod.DELETE, "/CovenantItemSet(" + itemKey(covId) + ")", null, null, csrf);
        check(response, "deleting covenant " + covId);
    }

    public JsonNode createHeader(JsonNode payload) {
        Csrf csrf = fetchCsrf();
        ResponseEntity<String> response = exchange(HttpMethod.POST, "/CovenantHeaderSet", null, payload, csrf);
        return body(response, "creating the covenant header");
    }

    public void updateHeader(String bukrs, String ranl, JsonNode payload) {
        Csrf csrf = fetchCsrf();
        ResponseEntity<String> response = exchange(HttpMethod.PUT, "/CovenantHeaderSet(" + headerKey(bukrs, ranl) + ")", null, payload, csrf);
        check(response, "changing the covenant header of loan " + ranl);
    }

    // ---------------------------------------------------------------- plumbing

    /** Token and cookies from a GET $metadata with X-CSRF-Token: Fetch. */
    Csrf fetchCsrf() {
        HttpHeaders headers = baseHeaders();
        headers.set("X-CSRF-Token", "Fetch");
        headers.setAccept(List.of(MediaType.ALL)); // $metadata is XML only: Accept: application/json gives 406
        ResponseEntity<String> response;
        try {
            response = restTemplate().exchange(uri("/$metadata", null, false), HttpMethod.GET, new HttpEntity<>(headers), String.class);
        } catch (RestClientException e) {
            throw unreachable(e);
        }
        if (!response.getStatusCode().is2xxSuccessful()) {
            throw error(response, "fetching the CSRF token");
        }
        String token = response.getHeaders().getFirst("X-CSRF-Token");
        if (token == null || token.isEmpty()) {
            throw new LmsException("SAP did not return a CSRF token.", HttpStatus.BAD_GATEWAY);
        }
        return new Csrf(token, response.getHeaders().get(HttpHeaders.SET_COOKIE));
    }

    private ResponseEntity<String> exchange(HttpMethod method, String path, String query, JsonNode payload, Csrf csrf) {
        HttpHeaders headers = baseHeaders();
        if (payload != null) {
            headers.setContentType(MediaType.APPLICATION_JSON);
        }
        if (csrf != null) {
            headers.set("X-CSRF-Token", csrf.token);
            if (csrf.cookies != null) {
                for (String cookie : csrf.cookies) {
                    // only the name=value part of each Set-Cookie
                    headers.add(HttpHeaders.COOKIE, cookie.split(";", 2)[0]);
                }
            }
        }
        HttpEntity<String> entity = new HttpEntity<>(payload == null ? null : payload.toString(), headers);
        URI uri = uri(path, query, method == HttpMethod.GET);
        try {
            return restTemplate().exchange(uri, method, entity, String.class);
        } catch (RestClientException e) {
            throw unreachable(e);
        }
    }

    private HttpHeaders baseHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.AUTHORIZATION, authorization);
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        headers.set("X-Requested-With", "XMLHttpRequest");
        if (!client.isEmpty()) {
            headers.add(HttpHeaders.COOKIE, "sap-usercontext=sap-client=" + client);
        }
        return headers;
    }

    /**
     * Service URL of a path. {@code $format=json} only on reads: Gateway rejects system query options on
     * POST/PUT/DELETE and on $metadata (JSON is asked for through the Accept header anyway).
     */
    private URI uri(String path, String query, boolean read) {
        StringBuilder sb = new StringBuilder(baseUrl).append(serviceUri).append(path);
        String separator = "?";
        if (query != null && !query.isEmpty()) {
            sb.append(separator).append(query);
            separator = "&";
        }
        if (read) {
            sb.append(separator).append("$format=json");
            separator = "&";
        }
        if (!client.isEmpty()) {
            sb.append(separator).append("sap-client=").append(client);
        }
        return URI.create(sb.toString());
    }

    private RestTemplate restTemplate() {
        RestTemplate template = SapRestTemplates.logged();
        template.setErrorHandler(new ResponseErrorHandler() {
            @Override
            public boolean hasError(org.springframework.http.client.ClientHttpResponse response) throws IOException {
                return false; // statuses are handled by the caller so SAP's message can be read
            }

            @Override
            public void handleError(org.springframework.http.client.ClientHttpResponse response) {
            }
        });
        return template;
    }

    private JsonNode body(ResponseEntity<String> response, String what) {
        check(response, what);
        try {
            return response.getBody() == null ? objectMapper.createObjectNode() : objectMapper.readTree(response.getBody());
        } catch (IOException e) {
            throw new LmsException("SAP returned an unreadable answer while " + what + ".", HttpStatus.BAD_GATEWAY);
        }
    }

    private void check(ResponseEntity<String> response, String what) {
        if (!response.getStatusCode().is2xxSuccessful()) {
            throw error(response, what);
        }
    }

    private LmsException error(ResponseEntity<String> response, String what) {
        HttpStatus status = response.getStatusCode();
        String sapMessage = sapMessage(response.getBody());
        String message = sapMessage != null ? sapMessage
                : "SAP answered " + status.value() + " while " + what + ".";
        log.warn("Covenants: SAP {} while {}: {}", status.value(), what, message);
        HttpStatus mapped;
        if (status == HttpStatus.NOT_FOUND) {
            mapped = HttpStatus.NOT_FOUND;
        } else if (status == HttpStatus.BAD_REQUEST || status == HttpStatus.CONFLICT) {
            mapped = HttpStatus.BAD_REQUEST;
        } else if (status == HttpStatus.UNAUTHORIZED || status == HttpStatus.FORBIDDEN) {
            mapped = HttpStatus.BAD_GATEWAY; // the portal's SAP user lacks the service authorisation
        } else {
            mapped = HttpStatus.BAD_GATEWAY;
        }
        return new LmsException(message, mapped);
    }

    private LmsException unreachable(RestClientException e) {
        log.error("Covenants: SAP not reachable at {}: {}", baseUrl, e.getMessage());
        return new LmsException("SAP is not reachable (" + e.getMessage() + ").", HttpStatus.BAD_GATEWAY);
    }

    /** {@code error.message.value} of an OData error body, or null. */
    String sapMessage(String body) {
        if (body == null || body.isEmpty()) {
            return null;
        }
        try {
            JsonNode error = objectMapper.readTree(body).path("error");
            String value = error.path("message").path("value").asText(null);
            if (value != null && !value.isEmpty()) {
                return value.trim();
            }
        } catch (IOException ignored) {
            // not JSON (e.g. an HTML error page): fall through
        }
        return null;
    }

    static String headerKey(String bukrs, String ranl) {
        return "Bukrs='" + encodeKey(bukrs) + "',Ranl='" + encodeKey(ranl) + "'";
    }

    static String itemKey(String covId) {
        return "guid'" + encodeKey(covId) + "'";
    }

    private static String encodeKey(String value) {
        return UriUtils.encodePathSegment(value == null ? "" : value.replace("'", "''"), StandardCharsets.UTF_8);
    }

    private static String stripTrailingSlash(String s) {
        String t = s == null ? "" : s.trim();
        while (t.endsWith("/")) {
            t = t.substring(0, t.length() - 1);
        }
        return t;
    }

    static final class Csrf {
        final String token;
        final List<String> cookies;

        Csrf(String token, List<String> cookies) {
            this.token = token;
            this.cookies = cookies;
        }
    }
}
