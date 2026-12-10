package lt.vu.tracker.config;

import lombok.RequiredArgsConstructor;
import lt.vu.tracker.realtime.BoardEventPublisher;
import lt.vu.tracker.realtime.BoardHandshakeInterceptor;
import lt.vu.tracker.realtime.BoardSocketHandler;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;

/**
 * Live board updates: clients connect to /api/v1/projects/{projectId}/board/live and receive a small
 * JSON event whenever an issue in that project changes. Events travel through Redis pub/sub.
 */
@Configuration
@EnableWebSocket
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketConfigurer {
    private final BoardSocketHandler handler;
    private final BoardHandshakeInterceptor interceptor;

    /** Browsers send the session cookie with any WebSocket, so only our own frontend may connect. */
    @Value("${realtime.allowed-origins:http://localhost:5173}")
    private String[] allowedOrigins;

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/api/v1/projects/*/board/live")
                .addInterceptors(interceptor)
                .setAllowedOrigins(allowedOrigins);
    }

    @Bean
    RedisMessageListenerContainer boardEventListener(RedisConnectionFactory connections, JsonMapper json) {
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connections);
        container.addMessageListener((message, pattern) -> {
            String payload = new String(message.getBody(), StandardCharsets.UTF_8);
            String projectId = json.readTree(payload).path("projectId").asText();
            handler.broadcast(projectId, payload);
        }, new ChannelTopic(BoardEventPublisher.CHANNEL));
        return container;
    }
}
