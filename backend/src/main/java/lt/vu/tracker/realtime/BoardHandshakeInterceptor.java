package lt.vu.tracker.realtime;

import lombok.RequiredArgsConstructor;
import lt.vu.tracker.model.User;
import lt.vu.tracker.model.enums.ProjectRole;
import lt.vu.tracker.security.CurrentUser;
import lt.vu.tracker.service.PermissionService;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lets a logged-in user open a board connection only for a project they can read. Spring Security has
 * already rejected anonymous requests; this adds the same per-project check the REST endpoints make.
 */
@Component
@RequiredArgsConstructor
public class BoardHandshakeInterceptor implements HandshakeInterceptor {
    public static final String PROJECT_ID = "projectId";
    private static final Pattern PATH = Pattern.compile("^/api/v1/projects/([^/]+)/board/live$");

    private final CurrentUser currentUser;
    private final PermissionService permissions;

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                   WebSocketHandler handler, Map<String, Object> attributes) {
        Matcher matcher = PATH.matcher(request.getURI().getPath());
        if (!matcher.matches()) {
            response.setStatusCode(HttpStatus.NOT_FOUND);
            return false;
        }
        try {
            User user = currentUser.get();
            permissions.requireRole(matcher.group(1), user.getId(), ProjectRole.VIEWER);
        } catch (ResponseStatusException exception) {
            response.setStatusCode(exception.getStatusCode());
            return false;
        }
        attributes.put(PROJECT_ID, matcher.group(1));
        return true;
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
                               WebSocketHandler handler, Exception exception) {
        // nothing to clean up
    }
}
