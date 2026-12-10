package lt.vu.tracker.realtime;

import lt.vu.tracker.model.User;
import lt.vu.tracker.model.enums.ProjectRole;
import lt.vu.tracker.security.CurrentUser;
import lt.vu.tracker.service.PermissionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.HashMap;
import java.util.Map;

import static lt.vu.tracker.TestData.user;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class BoardHandshakeInterceptorTest {
    private final CurrentUser currentUser = mock(CurrentUser.class);
    private final PermissionService permissions = mock(PermissionService.class);
    private final BoardHandshakeInterceptor interceptor = new BoardHandshakeInterceptor(currentUser, permissions);
    private final ServerHttpResponse response = mock(ServerHttpResponse.class);
    private final Map<String, Object> attributes = new HashMap<>();
    private final User alice = user("u1", "alice@test.lt");

    @BeforeEach
    void setUp() {
        when(currentUser.get()).thenReturn(alice);
    }

    private boolean handshake(String path) {
        ServerHttpRequest request = mock(ServerHttpRequest.class);
        when(request.getURI()).thenReturn(URI.create("http://localhost:8080" + path));
        return interceptor.beforeHandshake(request, response, null, attributes);
    }

    @Test
    void membersMayWatchTheBoard() {
        assertThat(handshake("/api/v1/projects/p1/board/live")).isTrue();

        verify(permissions).requireRole("p1", "u1", ProjectRole.VIEWER);
        assertThat(attributes).containsEntry(BoardHandshakeInterceptor.PROJECT_ID, "p1");
    }

    @Test
    void nonMembersAreRefusedWithTheSameStatusAsTheRestApi() {
        doThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"))
                .when(permissions).requireRole("p2", "u1", ProjectRole.VIEWER);

        assertThat(handshake("/api/v1/projects/p2/board/live")).isFalse();

        verify(response).setStatusCode(HttpStatus.NOT_FOUND);
        assertThat(attributes).isEmpty();
    }

    @Test
    void unexpectedPathsAreRefused() {
        assertThat(handshake("/api/v1/projects/p1/board/live/extra")).isFalse();

        verify(response).setStatusCode(HttpStatus.NOT_FOUND);
        verifyNoInteractions(permissions);
    }
}
