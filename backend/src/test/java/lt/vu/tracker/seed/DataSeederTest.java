package lt.vu.tracker.seed;

import lt.vu.tracker.model.Comment;
import lt.vu.tracker.model.Invitation;
import lt.vu.tracker.model.Issue;
import lt.vu.tracker.model.IssueHistory;
import lt.vu.tracker.model.Notification;
import lt.vu.tracker.model.Project;
import lt.vu.tracker.model.Sprint;
import lt.vu.tracker.model.User;
import lt.vu.tracker.model.Worklog;
import lt.vu.tracker.model.enums.HistoryAction;
import lt.vu.tracker.model.enums.ProjectRole;
import lt.vu.tracker.model.enums.SprintStatus;
import lt.vu.tracker.repository.CommentRepository;
import lt.vu.tracker.repository.InvitationRepository;
import lt.vu.tracker.repository.IssueHistoryRepository;
import lt.vu.tracker.repository.IssueRepository;
import lt.vu.tracker.repository.NotificationRepository;
import lt.vu.tracker.repository.ProjectRepository;
import lt.vu.tracker.repository.SprintRepository;
import lt.vu.tracker.repository.UserRepository;
import lt.vu.tracker.repository.WorklogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BiConsumer;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class DataSeederTest {
    private static final Instant NOW = Instant.parse("2026-12-10T12:00:00Z");

    private final UserRepository users = mock(UserRepository.class);
    private final ProjectRepository projects = mock(ProjectRepository.class);
    private final SprintRepository sprints = mock(SprintRepository.class);
    private final IssueRepository issues = mock(IssueRepository.class);
    private final IssueHistoryRepository history = mock(IssueHistoryRepository.class);
    private final CommentRepository comments = mock(CommentRepository.class);
    private final WorklogRepository worklogs = mock(WorklogRepository.class);
    private final NotificationRepository notifications = mock(NotificationRepository.class);
    private final InvitationRepository invitations = mock(InvitationRepository.class);
    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    @SuppressWarnings("unchecked")
    private final ValueOperations<String, String> values = mock(ValueOperations.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);

    private final DataSeeder seeder = new DataSeeder(users, projects, sprints, issues, history, comments,
            worklogs, notifications, invitations, redis, encoder);

    private final AtomicInteger ids = new AtomicInteger();

    @BeforeEach
    void setUp() {
        seeder.useClock(Clock.fixed(NOW, ZoneOffset.UTC));
        when(redis.opsForValue()).thenReturn(values);
        when(encoder.encode(DemoData.PASSWORD)).thenReturn("hash");
        when(users.insert(any(User.class))).thenAnswer(withId(User::setId));
        when(projects.insert(any(Project.class))).thenAnswer(withId(Project::setId));
        when(sprints.insert(any(Sprint.class))).thenAnswer(withId(Sprint::setId));
        when(issues.insert(any(Issue.class))).thenAnswer(withId(Issue::setId));
        when(comments.insert(any(Comment.class))).thenAnswer(withId(Comment::setId));
    }

    private <T> org.mockito.stubbing.Answer<T> withId(BiConsumer<T, String> setId) {
        return invocation -> {
            T entity = invocation.getArgument(0);
            setId.accept(entity, "id" + ids.incrementAndGet());
            return entity;
        };
    }

    @Test
    void skipsWhenTheDemoUsersExist() {
        when(users.existsByEmail("ruta@demo.lt")).thenReturn(true);

        seeder.run(null);

        verify(users, never()).insert(any(User.class));
        verifyNoInteractions(projects, issues, history);
    }

    @Test
    void skipsWhenADemoProjectKeyIsTaken() {
        when(projects.existsByKey("MOB")).thenReturn(true);

        seeder.run(null);

        verify(users, never()).insert(any(User.class));
        verify(projects, never()).insert(any(Project.class));
    }

    @Test
    void seedsTheWholeTeamAndContinuesIssueNumbering() {
        seeder.run(null);

        verify(users, times(DemoData.PEOPLE.size())).insert(any(User.class));
        verify(projects, times(DemoData.PROJECTS.size())).insert(any(Project.class));
        verify(invitations, times(DemoData.INVITATIONS.size())).insert(any(Invitation.class));
        for (DemoData.ProjectSeed project : DemoData.PROJECTS) {
            verify(values).set("tracker:issue-counter:" + project.key(), String.valueOf(project.issues().size()));
        }

        var captured = ArgumentCaptor.forClass(Issue.class);
        verify(issues, times(DemoData.PROJECTS.stream().mapToInt(p -> p.issues().size()).sum()))
                .insert(captured.capture());
        assertThat(captured.getAllValues()).extracting(Issue::getKey).contains("SHOP-1", "SHOP-14", "OPS-5")
                .doesNotHaveDuplicates();
    }

    @Test
    void everySprintStateIsPresentWithOneActiveSprintPerProject() {
        seeder.run(null);

        var captured = ArgumentCaptor.forClass(Sprint.class);
        verify(sprints, atLeastOnce()).insert(captured.capture());
        Map<String, List<Sprint>> byProject = captured.getAllValues().stream()
                .collect(Collectors.groupingBy(Sprint::getProjectId));
        assertThat(byProject).hasSize(DemoData.PROJECTS.size());
        byProject.values().forEach(list -> assertThat(list)
                .filteredOn(s -> s.getStatus() == SprintStatus.ACTIVE).hasSize(1));
        assertThat(captured.getAllValues()).extracting(Sprint::getStatus)
                .contains(SprintStatus.PLANNED, SprintStatus.ACTIVE, SprintStatus.COMPLETED);
    }

    @Test
    void historyIsInThePastAndInOrderForEveryIssue() {
        seeder.run(null);

        var captured = ArgumentCaptor.forClass(IssueHistory.class);
        verify(history, atLeastOnce()).insert(captured.capture());
        List<IssueHistory> entries = captured.getAllValues();

        assertThat(entries).allSatisfy(e -> {
            assertThat(e.getCreatedAt()).isBefore(NOW);
            assertThat(e.getAnalyticsExported()).isNull();
            assertThat(e.getSearchIndexed()).isNull();
        });
        entries.stream().collect(Collectors.groupingBy(IssueHistory::getIssueId)).values().forEach(perIssue -> {
            assertThat(perIssue.getFirst().getAction()).isEqualTo(HistoryAction.CREATED);
            assertThat(perIssue).isSortedAccordingTo(Comparator.comparing(IssueHistory::getCreatedAt));
        });
        assertThat(entries).extracting(IssueHistory::getAction).contains(HistoryAction.TRANSITIONED);
    }

    @Test
    void mentionsBecomeNotificationsForThePersonMentioned() {
        seeder.run(null);

        var comment = ArgumentCaptor.forClass(Comment.class);
        verify(comments, atLeastOnce()).insert(comment.capture());
        Comment mention = comment.getAllValues().stream()
                .filter(c -> c.getText().startsWith("@egle@demo.lt")).findFirst().orElseThrow();
        assertThat(mention.getMentions()).hasSize(1);

        var notification = ArgumentCaptor.forClass(Notification.class);
        verify(notifications, atLeastOnce()).insert(notification.capture());
        assertThat(notification.getAllValues())
                .anyMatch(n -> mention.getId().equals(n.getCommentId())
                        && n.getUserId().equals(mention.getMentions().getFirst()))
                .noneMatch(n -> n.getUserId().equals(n.getActorId()));
        verify(worklogs, atLeastOnce()).insert(any(Worklog.class));
    }

    @Test
    void demoDataIsConsistent() {
        Set<String> handles = DemoData.PEOPLE.stream().map(DemoData.Person::handle).collect(Collectors.toSet());
        for (DemoData.ProjectSeed project : DemoData.PROJECTS) {
            assertThat(handles).containsAll(project.members().keySet());
            assertThat(project.members().values().iterator().next()).isEqualTo(ProjectRole.ADMIN);
            for (DemoData.IssueSeed issue : project.issues()) {
                assertThat(issue.sprint()).isBetween(0, project.sprintNames().size());
                assertThat(issue.createdDaysAgo()).isPositive().isLessThanOrEqualTo(project.createdDaysAgo());
                if (issue.assignee() != null) {
                    assertThat(project.members().get(issue.assignee()))
                            .as("%s assignee", issue.title()).isIn(ProjectRole.ADMIN, ProjectRole.MEMBER);
                }
            }
            for (DemoData.CommentSeed comment : project.comments()) {
                DemoData.IssueSeed issue = project.issues().get(comment.issue() - 1);
                assertThat(comment.daysAgo()).isLessThan(issue.createdDaysAgo());
                assertThat(project.members()).containsKey(comment.author());
            }
        }
    }
}
