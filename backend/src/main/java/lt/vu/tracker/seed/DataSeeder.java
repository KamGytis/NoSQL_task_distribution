package lt.vu.tracker.seed;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import lt.vu.tracker.model.Comment;
import lt.vu.tracker.model.FieldChange;
import lt.vu.tracker.model.Invitation;
import lt.vu.tracker.model.Issue;
import lt.vu.tracker.model.IssueHistory;
import lt.vu.tracker.model.Notification;
import lt.vu.tracker.model.Project;
import lt.vu.tracker.model.ProjectMember;
import lt.vu.tracker.model.Sprint;
import lt.vu.tracker.model.User;
import lt.vu.tracker.model.Worklog;
import lt.vu.tracker.model.enums.HistoryAction;
import lt.vu.tracker.model.enums.InvitationStatus;
import lt.vu.tracker.model.enums.IssueStatus;
import lt.vu.tracker.model.enums.NotificationType;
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
import lt.vu.tracker.seed.DemoData.CommentSeed;
import lt.vu.tracker.seed.DemoData.InvitationSeed;
import lt.vu.tracker.seed.DemoData.IssueSeed;
import lt.vu.tracker.seed.DemoData.Person;
import lt.vu.tracker.seed.DemoData.ProjectSeed;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Fills an empty database with the demo team from {@link DemoData}, so every page has something to show.
 * Runs at startup only when seed.enabled is true, and does nothing when the demo users already exist.
 *
 * History entries are written with past timestamps and left unexported, so the analytics exporter and
 * the search indexer pick them up like any other change: reports show six weeks of activity and the
 * issues become searchable a few seconds after startup.
 */
@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "seed.enabled", havingValue = "true")
public class DataSeeder implements ApplicationRunner {
    private static final Pattern MENTION = Pattern.compile("@([a-z]+)" + Pattern.quote(DemoData.EMAIL_DOMAIN));
    private static final int[] WORKLOG_MINUTES = {30, 45, 60, 90, 120, 180, 240};

    private final UserRepository users;
    private final ProjectRepository projects;
    private final SprintRepository sprints;
    private final IssueRepository issues;
    private final IssueHistoryRepository history;
    private final CommentRepository comments;
    private final WorklogRepository worklogs;
    private final NotificationRepository notifications;
    private final InvitationRepository invitations;
    private final StringRedisTemplate redis;
    private final PasswordEncoder passwordEncoder;
    private Clock clock = Clock.systemUTC();

    /** Lets tests fix the time the demo timeline is built around. */
    void useClock(Clock clock) {
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (users.existsByEmail(DemoData.PEOPLE.getFirst().email())) {
            log.info("Demo data already present, skipping the seed");
            return;
        }
        if (DemoData.PROJECTS.stream().anyMatch(p -> projects.existsByKey(p.key()))) {
            log.warn("A project with a demo key already exists, skipping the seed");
            return;
        }
        seed();
    }

    void seed() {
        Instant now = clock.instant().truncatedTo(ChronoUnit.MINUTES);
        Map<String, User> people = createPeople(now);
        Map<String, Project> created = new HashMap<>();
        int issueCount = 0;

        for (ProjectSeed seed : DemoData.PROJECTS) {
            Project project = createProject(seed, people, now);
            created.put(seed.key(), project);
            issueCount += createIssues(seed, project, people, now);
        }
        for (InvitationSeed seed : DemoData.INVITATIONS) {
            createInvitation(seed, created.get(seed.project()), people, now);
        }

        log.info("Seeded demo data: {} users, {} projects, {} issues. Log in as {} with password {}",
                people.size(), created.size(), issueCount,
                DemoData.PEOPLE.getFirst().email(), DemoData.PASSWORD);
    }

    private Map<String, User> createPeople(Instant now) {
        String hash = passwordEncoder.encode(DemoData.PASSWORD);
        Map<String, User> people = new HashMap<>();
        for (Person person : DemoData.PEOPLE) {
            User user = new User();
            user.setFirstName(person.firstName());
            user.setLastName(person.lastName());
            user.setEmail(person.email());
            user.setPasswordHash(hash);
            user.setDateOfBirth(person.dateOfBirth());
            user.setCreatedAt(daysAgo(now, 50));
            people.put(person.handle(), users.insert(user));
        }
        return people;
    }

    private Project createProject(ProjectSeed seed, Map<String, User> people, Instant now) {
        Project project = new Project();
        project.setKey(seed.key());
        project.setName(seed.name());
        project.setDescription(seed.description());
        project.setCreatedAt(daysAgo(now, seed.createdDaysAgo()));
        List<ProjectMember> members = new ArrayList<>();
        seed.members().forEach((handle, role) -> {
            ProjectMember member = new ProjectMember();
            member.setUserId(people.get(handle).getId());
            member.setRole(role);
            members.add(member);
        });
        project.setMembers(members);
        project.setLeadId(members.getFirst().getUserId());
        return projects.insert(project);
    }

    private int createIssues(ProjectSeed seed, Project project, Map<String, User> people, Instant now) {
        List<Sprint> projectSprints = createSprints(seed, project, now);
        User lead = people.get(seed.members().keySet().iterator().next());
        List<Issue> created = new ArrayList<>();

        for (int i = 0; i < seed.issues().size(); i++) {
            IssueSeed s = seed.issues().get(i);
            Instant createdAt = daysAgo(now, s.createdDaysAgo()).plus(Duration.ofHours(9 + i % 8));
            User reporter = i % 3 == 0 ? lead : memberAt(seed, people, i);
            User assignee = s.assignee() == null ? null : people.get(s.assignee());

            Issue issue = new Issue();
            issue.setKey(project.getKey() + "-" + (i + 1));
            issue.setProjectId(project.getId());
            issue.setTitle(s.title());
            issue.setDescription(s.description());
            issue.setStatus(s.status());
            issue.setReporterId(reporter.getId());
            issue.setAssigneeId(assignee == null ? null : assignee.getId());
            issue.setSprintId(s.sprint() == 0 ? null : projectSprints.get(s.sprint() - 1).getId());
            issue.setCreatedAt(createdAt);
            issue = issues.insert(issue);
            created.add(issue);

            writeHistory(issue, s, reporter, assignee, lead, i, now);
            if (assignee != null) {
                notifyUser(assignee, lead, issue, NotificationType.ASSIGNED, null, createdAt.plus(Duration.ofHours(1)));
            }
            if (s.status() != IssueStatus.TODO && assignee != null) {
                logWork(issue, assignee, i, createdAt, now);
            }
        }

        for (CommentSeed c : seed.comments()) {
            createComment(c, created.get(c.issue() - 1), people, now);
        }
        redis.opsForValue().set("tracker:issue-counter:" + project.getKey(), String.valueOf(created.size()));
        return created.size();
    }

    private List<Sprint> createSprints(ProjectSeed seed, Project project, Instant now) {
        List<Sprint> created = new ArrayList<>();
        for (int n = 1; n <= seed.sprintNames().size(); n++) {
            Sprint sprint = new Sprint();
            sprint.setProjectId(project.getId());
            sprint.setName(seed.sprintNames().get(n - 1));
            switch (n) {
                case 1 -> {
                    sprint.setStatus(SprintStatus.COMPLETED);
                    sprint.setCreatedAt(daysAgo(now, seed.createdDaysAgo() - 1));
                    sprint.setStartedAt(daysAgo(now, seed.createdDaysAgo() - 2));
                    sprint.setCompletedAt(daysAgo(now, 14));
                }
                case 2 -> {
                    sprint.setStatus(SprintStatus.ACTIVE);
                    sprint.setCreatedAt(daysAgo(now, 16));
                    sprint.setStartedAt(daysAgo(now, 14));
                }
                default -> {
                    sprint.setStatus(SprintStatus.PLANNED);
                    sprint.setCreatedAt(daysAgo(now, 5));
                }
            }
            created.add(sprints.insert(sprint));
        }
        return created;
    }

    /** Created, then assigned, then moved along the workflow to its current status. */
    private void writeHistory(Issue issue, IssueSeed seed, User reporter, User assignee, User lead,
                              int index, Instant now) {
        Instant createdAt = issue.getCreatedAt();
        List<FieldChange> createdChanges = new ArrayList<>();
        createdChanges.add(new FieldChange("title", null, issue.getTitle()));
        if (issue.getDescription() != null) {
            createdChanges.add(new FieldChange("description", null, issue.getDescription()));
        }
        createdChanges.add(new FieldChange("status", null, IssueStatus.TODO.name()));
        addHistory(issue, HistoryAction.CREATED, reporter, createdChanges, createdAt);

        if (assignee != null) {
            addHistory(issue, HistoryAction.UPDATED, lead,
                    List.of(new FieldChange("assignee", null, assignee.getEmail())),
                    createdAt.plus(Duration.ofHours(1)));
        }

        User mover = assignee != null ? assignee : reporter;
        if (seed.status() == IssueStatus.TODO) {
            return;
        }
        Instant started = notAfter(createdAt.plus(Duration.ofDays(1 + index % 3)), now, 3);
        addHistory(issue, HistoryAction.TRANSITIONED, mover,
                List.of(new FieldChange("status", "TODO", "IN_PROGRESS")), started);
        if (seed.status() == IssueStatus.DONE) {
            Instant done = notAfter(started.plus(Duration.ofDays(2 + index % 4)), now, 1);
            addHistory(issue, HistoryAction.TRANSITIONED, mover,
                    List.of(new FieldChange("status", "IN_PROGRESS", "DONE")), done);
        }
    }

    private void addHistory(Issue issue, HistoryAction action, User actor, List<FieldChange> changes, Instant at) {
        IssueHistory entry = new IssueHistory();
        entry.setIssueId(issue.getId());
        entry.setIssueKey(issue.getKey());
        entry.setProjectId(issue.getProjectId());
        entry.setActorId(actor.getId());
        entry.setAction(action);
        entry.setChanges(new ArrayList<>(changes));
        entry.setCreatedAt(at);
        history.insert(entry);
    }

    private void logWork(Issue issue, User assignee, int index, Instant from, Instant now) {
        int entries = 1 + index % 3;
        for (int n = 0; n < entries; n++) {
            Instant started = notAfter(from.plus(Duration.ofDays(1 + n)).plus(Duration.ofHours(1)), now, 2);
            Worklog worklog = new Worklog();
            worklog.setIssueId(issue.getId());
            worklog.setIssueKey(issue.getKey());
            worklog.setProjectId(issue.getProjectId());
            worklog.setUserId(assignee.getId());
            worklog.setMinutes(WORKLOG_MINUTES[(index + n * 3) % WORKLOG_MINUTES.length]);
            worklog.setStartedAt(started);
            worklog.setNote(n == 0 ? "Investigation" : "Implementation");
            worklog.setCreatedAt(started);
            worklogs.insert(worklog);
        }
    }

    private void createComment(CommentSeed seed, Issue issue, Map<String, User> people, Instant now) {
        User author = people.get(seed.author());
        Instant at = notAfter(daysAgo(now, seed.daysAgo()).plus(Duration.ofHours(14)), now, 1);

        List<User> mentioned = new ArrayList<>();
        Matcher matcher = MENTION.matcher(seed.text());
        while (matcher.find()) {
            User user = people.get(matcher.group(1));
            if (user != null && !user.getId().equals(author.getId()) && !mentioned.contains(user)) {
                mentioned.add(user);
            }
        }

        Comment comment = new Comment();
        comment.setIssueId(issue.getId());
        comment.setIssueKey(issue.getKey());
        comment.setProjectId(issue.getProjectId());
        comment.setAuthorId(author.getId());
        comment.setText(seed.text());
        comment.setMentions(new ArrayList<>(mentioned.stream().map(User::getId).toList()));
        comment.setCreatedAt(at);
        comment = comments.insert(comment);

        for (User user : mentioned) {
            notifyUser(user, author, issue, NotificationType.MENTION, comment.getId(), at);
        }
    }

    private void notifyUser(User recipient, User actor, Issue issue, NotificationType type, String commentId,
                            Instant at) {
        if (recipient.getId().equals(actor.getId())) {
            return;
        }
        Notification notification = new Notification();
        notification.setUserId(recipient.getId());
        notification.setType(type);
        notification.setActorId(actor.getId());
        notification.setProjectId(issue.getProjectId());
        notification.setIssueKey(issue.getKey());
        notification.setCommentId(commentId);
        notification.setRead(at.isBefore(clock.instant().minus(Duration.ofDays(7))));
        notification.setCreatedAt(at);
        notifications.insert(notification);
    }

    private void createInvitation(InvitationSeed seed, Project project, Map<String, User> people, Instant now) {
        Invitation invitation = new Invitation();
        invitation.setProjectId(project.getId());
        invitation.setProjectName(project.getName());
        invitation.setInvitedUserId(people.get(seed.invited()).getId());
        invitation.setInvitedBy(people.get(seed.invitedBy()).getId());
        invitation.setRole(seed.role());
        invitation.setStatus(InvitationStatus.PENDING);
        invitation.setCreatedAt(daysAgo(now, 2));
        invitations.insert(invitation);
    }

    /** A project member who can edit issues, picked by position so the result is always the same. */
    private static User memberAt(ProjectSeed seed, Map<String, User> people, int index) {
        List<String> editors = seed.members().entrySet().stream()
                .filter(e -> e.getValue() != ProjectRole.VIEWER)
                .map(Map.Entry::getKey)
                .toList();
        return people.get(editors.get(index % editors.size()));
    }

    private static Instant daysAgo(Instant now, int days) {
        return now.minus(Duration.ofDays(days)).truncatedTo(ChronoUnit.DAYS);
    }

    /** Keeps a generated time in the past: anything later than now becomes the given hours before now. */
    private static Instant notAfter(Instant at, Instant now, int hoursBeforeNow) {
        Instant latest = now.minus(Duration.ofHours(hoursBeforeNow));
        return at.isAfter(latest) ? latest : at;
    }
}
