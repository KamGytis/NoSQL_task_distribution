package lt.vu.tracker.realtime;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Keeps the open board connections of this instance, grouped by project, and sends them events.
 * Clients only listen: anything they send is ignored.
 */
@Component
@Slf4j
public class BoardSocketHandler extends TextWebSocketHandler {
    static final int SEND_TIME_LIMIT_MS = 5_000;
    static final int BUFFER_LIMIT_BYTES = 64 * 1024;

    private final Map<String, Set<WebSocketSession>> byProject = new ConcurrentHashMap<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        String projectId = projectOf(session);
        WebSocketSession safe = new ConcurrentWebSocketSessionDecorator(
                session, SEND_TIME_LIMIT_MS, BUFFER_LIMIT_BYTES);
        byProject.computeIfAbsent(projectId, id -> ConcurrentHashMap.newKeySet()).add(safe);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        String projectId = projectOf(session);
        byProject.computeIfPresent(projectId, (id, sessions) -> {
            sessions.removeIf(s -> s.getId().equals(session.getId()));
            return sessions.isEmpty() ? null : sessions;
        });
    }

    /** Sends the already serialised event to every client watching its project. */
    public void broadcast(String projectId, String payload) {
        Set<WebSocketSession> sessions = byProject.get(projectId);
        if (sessions == null) {
            return;
        }
        TextMessage message = new TextMessage(payload);
        for (WebSocketSession session : sessions) {
            try {
                if (session.isOpen()) {
                    session.sendMessage(message);
                }
            } catch (IOException | RuntimeException exception) {
                log.debug("Dropping board client {}", session.getId(), exception);
                closeQuietly(session);
            }
        }
    }

    int connectionCount(String projectId) {
        Set<WebSocketSession> sessions = byProject.get(projectId);
        return sessions == null ? 0 : sessions.size();
    }

    private static String projectOf(WebSocketSession session) {
        return (String) session.getAttributes().get(BoardHandshakeInterceptor.PROJECT_ID);
    }

    private static void closeQuietly(WebSocketSession session) {
        try {
            session.close(CloseStatus.SESSION_NOT_RELIABLE);
        } catch (IOException ignored) {
            // already gone
        }
    }
}
