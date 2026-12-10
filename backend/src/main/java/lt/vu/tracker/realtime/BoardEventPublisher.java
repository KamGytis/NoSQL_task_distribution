package lt.vu.tracker.realtime;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Publishes board changes on a Redis channel. Every backend instance listens on it and forwards the
 * event to its own WebSocket clients, so updates reach everyone however many instances run.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class BoardEventPublisher {
    public static final String CHANNEL = "tracker:board-events";

    private final StringRedisTemplate redis;
    private final JsonMapper json;

    /** Never fails the request that made the change: a missed update only means a client reloads later. */
    public void publish(BoardEvent event) {
        try {
            redis.convertAndSend(CHANNEL, json.writeValueAsString(event));
        } catch (DataAccessException | JacksonException exception) {
            log.warn("Could not publish board event for project {}", event.projectId(), exception);
        }
    }
}
