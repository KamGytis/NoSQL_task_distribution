package lt.vu.tracker.service;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
public class ElasticsearchGateway {
    static final String MAPPING_RESOURCE = "elasticsearch/issues-index.json";

    private final HttpClient http;
    private final JsonMapper json;
    private final String base;
    private final String index;
    private volatile boolean indexReady;

    public ElasticsearchGateway(
            @Qualifier("searchHttpClient") HttpClient http,
            JsonMapper json,
            @Value("${search.url}") String base,
            @Value("${search.index}") String index
    ) {
        if (!index.matches("[a-z0-9][a-z0-9_-]*")) {
            throw new IllegalArgumentException("Invalid search index name");
        }
        this.http = http;
        this.json = json;
        this.base = base.replaceAll("/+$", "");
        this.index = index;
    }

    public void index(String id, long version, Map<String, Object> document) {
        String encodedId = URLEncoder.encode(id, StandardCharsets.UTF_8);
        String path = "/_doc/" + encodedId
                + "?version_type=external_gte&version=" + version;

        request("PUT", path, document, true);
    }

    public List<String> search(Map<String, Object> body) {
        String response = request("POST", "/_search", body, false);

        try {
            var root = json.readTree(response);

            if (root.path("timed_out").asBoolean()
                    || root.path("_shards").path("failed").asInt() > 0
                    || !root.path("hits").path("hits").isArray()) {
                throw unavailable();
            }

            List<String> ids = new ArrayList<>();
            for (var hit : root.path("hits").path("hits")) {
                ids.add(hit.path("_id").asText());
            }
            return ids;
        } catch (JacksonException exception) {
            throw unavailable();
        }
    }

    public void refresh() {
        request("POST", "/_refresh", null, false);
    }

    /**
     * Creates the issue index with its mapping when it does not exist yet. Without the mapping,
     * the first indexed document would create the index with guessed field types, and searches
     * that rely on key.exact and the search_as_you_type title would fail.
     */
    public void ensureIndex() {
        if (indexReady) {
            return;
        }
        HttpResponse<String> existing = send("HEAD", "", null);
        if (existing.statusCode() == 404) {
            HttpResponse<String> created = send("PUT", "", loadMapping());
            boolean createdMeanwhile = created.statusCode() == 400
                    && created.body().contains("resource_already_exists_exception");
            if (!isSuccess(created) && !createdMeanwhile) {
                throw unavailable();
            }
        } else if (!isSuccess(existing)) {
            throw unavailable();
        }
        indexReady = true;
    }

    private String request(
            String method,
            String path,
            Map<String, Object> body,
            boolean allowVersionConflict
    ) {
        String payload;
        try {
            payload = body == null ? null : json.writeValueAsString(body);
        } catch (JacksonException exception) {
            throw unavailable();
        }
        HttpResponse<String> response = send(method, path, payload);

        if (allowVersionConflict
                && response.statusCode() == 409
                && response.body().contains("version_conflict_engine_exception")) {
            return response.body();
        }
        if (!isSuccess(response)) {
            throw unavailable();
        }
        return response.body();
    }

    private HttpResponse<String> send(String method, String path, String body) {
        try {
            HttpRequest request = HttpRequest.newBuilder(
                            URI.create(base + "/" + index + path)
                    )
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json")
                    .method(method, body == null
                            ? HttpRequest.BodyPublishers.noBody()
                            : HttpRequest.BodyPublishers.ofString(body))
                    .build();

            return http.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (IOException exception) {
            throw unavailable();
        }
    }

    private static boolean isSuccess(HttpResponse<String> response) {
        return response.statusCode() >= 200 && response.statusCode() < 300;
    }

    private static String loadMapping() {
        try (InputStream in = new ClassPathResource(MAPPING_RESOURCE).getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException exception) {
            throw new IllegalStateException("Missing " + MAPPING_RESOURCE, exception);
        }
    }

    private ResponseStatusException unavailable() {
        return new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Search is temporarily unavailable"
        );
    }
}