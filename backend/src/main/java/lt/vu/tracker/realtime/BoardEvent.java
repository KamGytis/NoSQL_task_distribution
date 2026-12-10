package lt.vu.tracker.realtime;

/**
 * Something on a project's board or backlog changed. Clients reload what they show; the event only
 * says what happened, so no issue data leaks to anyone who could not read it anyway.
 *
 * @param type    CREATED, UPDATED, TRANSITIONED, DELETED or SPRINT_CHANGED
 * @param actorId the user who made the change, so a client can tell its own changes apart
 */
public record BoardEvent(String projectId, String issueKey, String type, String actorId) {
}
