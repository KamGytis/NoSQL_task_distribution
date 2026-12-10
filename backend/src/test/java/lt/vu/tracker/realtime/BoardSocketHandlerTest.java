package lt.vu.tracker.realtime;

import org.junit.jupiter.api.Test;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class BoardSocketHandlerTest {
    private final BoardSocketHandler handler = new BoardSocketHandler();

    private WebSocketSession session(String id, String projectId) {
        WebSocketSession session = mock(WebSocketSession.class);
        Map<String, Object> attributes = new HashMap<>(Map.of(BoardHandshakeInterceptor.PROJECT_ID, projectId));
        when(session.getId()).thenReturn(id);
        when(session.getAttributes()).thenReturn(attributes);
        when(session.isOpen()).thenReturn(true);
        return session;
    }

    @Test
    void sendsEventsOnlyToClientsOfThatProject() throws Exception {
        WebSocketSession p1 = session("a", "p1");
        WebSocketSession p2 = session("b", "p2");
        handler.afterConnectionEstablished(p1);
        handler.afterConnectionEstablished(p2);

        handler.broadcast("p1", "{\"projectId\":\"p1\"}");

        verify(p1).sendMessage(new TextMessage("{\"projectId\":\"p1\"}"));
        verify(p2, never()).sendMessage(any());
    }

    @Test
    void forgetsClosedConnections() throws Exception {
        WebSocketSession first = session("a", "p1");
        WebSocketSession second = session("b", "p1");
        handler.afterConnectionEstablished(first);
        handler.afterConnectionEstablished(second);

        handler.afterConnectionClosed(first, CloseStatus.NORMAL);
        handler.broadcast("p1", "{}");

        assertThat(handler.connectionCount("p1")).isEqualTo(1);
        verify(first, never()).sendMessage(any());
        verify(second).sendMessage(any());

        handler.afterConnectionClosed(second, CloseStatus.NORMAL);
        assertThat(handler.connectionCount("p1")).isZero();
    }

    @Test
    void aBrokenClientDoesNotStopTheOthers() throws Exception {
        WebSocketSession broken = session("a", "p1");
        WebSocketSession healthy = session("b", "p1");
        doThrow(new java.io.IOException("gone")).when(broken).sendMessage(any());
        handler.afterConnectionEstablished(broken);
        handler.afterConnectionEstablished(healthy);

        handler.broadcast("p1", "{}");

        verify(healthy).sendMessage(any());
        verify(broken).close(CloseStatus.SESSION_NOT_RELIABLE);
    }
}
