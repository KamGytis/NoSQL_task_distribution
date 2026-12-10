package lt.vu.tracker.seed;

import lt.vu.tracker.model.enums.IssueStatus;
import lt.vu.tracker.model.enums.ProjectRole;

import java.time.LocalDate;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static lt.vu.tracker.model.enums.IssueStatus.DONE;
import static lt.vu.tracker.model.enums.IssueStatus.IN_PROGRESS;
import static lt.vu.tracker.model.enums.IssueStatus.TODO;
import static lt.vu.tracker.model.enums.ProjectRole.ADMIN;
import static lt.vu.tracker.model.enums.ProjectRole.MEMBER;
import static lt.vu.tracker.model.enums.ProjectRole.VIEWER;

/**
 * The demo content written by {@link DataSeeder}: a small team with three projects, sprints in every
 * state, issues spread over the last six weeks, comments with mentions and logged time.
 * People are referred to by the part of their email before the @.
 */
public final class DemoData {
    public static final String PASSWORD = "demo1234";
    public static final String EMAIL_DOMAIN = "@demo.lt";

    private DemoData() {
    }

    public record Person(String handle, String firstName, String lastName, LocalDate dateOfBirth) {
        public String email() {
            return handle + EMAIL_DOMAIN;
        }
    }

    /** Sprint numbers: 0 is the backlog, 1 the completed sprint, 2 the active one and 3 the planned one. */
    public record IssueSeed(String title, String description, IssueStatus status, String assignee,
                            int sprint, int createdDaysAgo) {
    }

    /** A comment on the issue with the given 1-based number. Mentions are written as @handle@demo.lt. */
    public record CommentSeed(int issue, String author, String text, int daysAgo) {
    }

    public record ProjectSeed(String key, String name, String description, int createdDaysAgo,
                              Map<String, ProjectRole> members, List<String> sprintNames,
                              List<IssueSeed> issues, List<CommentSeed> comments) {
    }

    /** An invitation still waiting for an answer, so the invitations panel has something to show. */
    public record InvitationSeed(String project, String invitedBy, String invited, ProjectRole role) {
    }

    public static final List<Person> PEOPLE = List.of(
            new Person("ruta", "Rūta", "Kazlauskienė", LocalDate.of(1990, 3, 14)),
            new Person("mantas", "Mantas", "Petrauskas", LocalDate.of(1996, 7, 2)),
            new Person("egle", "Eglė", "Jankauskaitė", LocalDate.of(1998, 11, 23)),
            new Person("tomas", "Tomas", "Vaitkus", LocalDate.of(1993, 1, 30)),
            new Person("ieva", "Ieva", "Stankevičiūtė", LocalDate.of(2001, 5, 9))
    );

    public static final List<ProjectSeed> PROJECTS = List.of(
            new ProjectSeed(
                    "SHOP", "Web shop",
                    "Customer-facing online store: catalogue, cart and checkout.",
                    45,
                    members("ruta", ADMIN, "mantas", MEMBER, "egle", MEMBER, "ieva", VIEWER),
                    List.of("Sprint 1", "Sprint 2", "Sprint 3"),
                    List.of(
                            new IssueSeed("Set up product catalogue page",
                                    "List products with image, price and stock. 24 per page.",
                                    DONE, "mantas", 1, 44),
                            new IssueSeed("Add to cart button does nothing on Safari",
                                    "Reproducible on Safari 17 on macOS. The click handler never fires.",
                                    DONE, "egle", 1, 41),
                            new IssueSeed("Product search by name",
                                    "A search box in the header that filters the catalogue as you type.",
                                    DONE, "mantas", 1, 40),
                            new IssueSeed("Cart total ignores discount codes",
                                    "Entering SUMMER10 shows the code as applied but the total stays the same.",
                                    DONE, "egle", 1, 36),
                            new IssueSeed("Checkout: card payment form",
                                    "Card number, expiry and CVC with inline validation. Use the payment "
                                            + "provider's test keys in development.",
                                    IN_PROGRESS, "mantas", 2, 27),
                            new IssueSeed("Order confirmation email",
                                    "Send an email with the order number, items and delivery address.",
                                    IN_PROGRESS, "egle", 2, 25),
                            new IssueSeed("Show delivery estimate on product page",
                                    null, TODO, "mantas", 2, 22),
                            new IssueSeed("Images load slowly on mobile",
                                    "Product images are 3-4 MB each. Serve resized versions and lazy-load "
                                            + "images below the fold.",
                                    DONE, "egle", 2, 20),
                            new IssueSeed("Wishlist",
                                    "Logged-in customers can save products for later.",
                                    TODO, null, 2, 18),
                            new IssueSeed("Guest checkout",
                                    "Let customers buy without creating an account.",
                                    TODO, null, 3, 12),
                            new IssueSeed("Product reviews and ratings",
                                    "Five-star rating with an optional comment, shown under the description.",
                                    TODO, null, 3, 9),
                            new IssueSeed("Footer links point to the old domain",
                                    "Privacy policy and terms still link to shop-old.example.",
                                    IN_PROGRESS, "egle", 0, 6),
                            new IssueSeed("Cookie banner covers the checkout button on small screens",
                                    null, TODO, null, 0, 3),
                            new IssueSeed("Export orders to CSV for accounting",
                                    "Monthly export with order number, date, net and VAT amounts.",
                                    TODO, null, 0, 1)
                    ),
                    List.of(
                            new CommentSeed(2, "egle", "Fixed: Safari needed the button to be type=\"button\" "
                                    + "inside the form.", 38),
                            new CommentSeed(4, "ruta", "@egle@demo.lt can you take this one? Customers are "
                                    + "complaining.", 35),
                            new CommentSeed(4, "egle", "On it. The discount was applied after the total was "
                                    + "cached.", 34),
                            new CommentSeed(5, "mantas", "Waiting for the test keys from @ruta@demo.lt.", 10),
                            new CommentSeed(5, "ruta", "Sent them by email.", 9),
                            new CommentSeed(8, "egle", "Images are now resized to 800px and served as WebP. "
                                    + "Page weight went from 41 MB to 3 MB.", 8),
                            new CommentSeed(12, "ieva", "Also the Instagram link in the footer is broken.", 2)
                    )
            ),
            new ProjectSeed(
                    "MOB", "Mobile app",
                    "iOS and Android app for browsing the shop and tracking orders.",
                    30,
                    members("tomas", ADMIN, "ruta", MEMBER, "mantas", MEMBER),
                    List.of("Sprint 1", "Sprint 2", "Sprint 3"),
                    List.of(
                            new IssueSeed("Login with email and password",
                                    "Same accounts as the web shop.", DONE, "tomas", 1, 29),
                            new IssueSeed("Push notifications for order status",
                                    "Notify when an order ships and when it is delivered.",
                                    DONE, "mantas", 1, 27),
                            new IssueSeed("App crashes when rotating on the product page",
                                    "Android only. Stack trace points to the image carousel.",
                                    DONE, "tomas", 1, 24),
                            new IssueSeed("Order history screen",
                                    "List past orders with status and total, newest first.",
                                    IN_PROGRESS, "ruta", 2, 15),
                            new IssueSeed("Dark mode",
                                    "Follow the system setting.", IN_PROGRESS, "mantas", 2, 13),
                            new IssueSeed("Barcode scanner to find products in store",
                                    null, TODO, "tomas", 2, 11),
                            new IssueSeed("Offline mode for the catalogue",
                                    "Cache the last viewed categories so they open without a connection.",
                                    TODO, null, 3, 7),
                            new IssueSeed("Update app store screenshots",
                                    null, TODO, "ruta", 0, 4),
                            new IssueSeed("Font too small on the cart screen",
                                    "Reported by several users over 60. Use the system font size.",
                                    TODO, null, 0, 2)
                    ),
                    List.of(
                            new CommentSeed(3, "mantas", "Could not reproduce on iOS, Android only.", 22),
                            new CommentSeed(4, "tomas", "@ruta@demo.lt the design is in the shared folder.", 12),
                            new CommentSeed(5, "ruta", "Please check the contrast of the price labels "
                                    + "@mantas@demo.lt.", 6)
                    )
            ),
            new ProjectSeed(
                    "OPS", "Infrastructure",
                    "Servers, deployments and monitoring for the shop and the app.",
                    40,
                    members("mantas", ADMIN, "tomas", MEMBER, "ruta", VIEWER),
                    List.of("Sprint 1", "Sprint 2"),
                    List.of(
                            new IssueSeed("Move database backups to object storage",
                                    "Nightly dumps, kept for 30 days.", DONE, "tomas", 1, 39),
                            new IssueSeed("Set up uptime monitoring",
                                    "Alert the on-call phone when the shop is down for 2 minutes.",
                                    DONE, "mantas", 1, 35),
                            new IssueSeed("Renew TLS certificates automatically",
                                    null, IN_PROGRESS, "tomas", 2, 16),
                            new IssueSeed("Staging environment for the mobile API",
                                    null, TODO, "mantas", 2, 10),
                            new IssueSeed("Disk on the build server is 90% full",
                                    "Old Docker images are never cleaned up.", TODO, "tomas", 0, 1)
                    ),
                    List.of(
                            new CommentSeed(2, "tomas", "Test alert received, works.", 30),
                            new CommentSeed(3, "mantas", "@tomas@demo.lt the current certificate expires in "
                                    + "three weeks.", 5)
                    )
            )
    );

    public static final List<InvitationSeed> INVITATIONS = List.of(
            new InvitationSeed("MOB", "tomas", "ieva", VIEWER),
            new InvitationSeed("OPS", "mantas", "egle", MEMBER)
    );

    private static Map<String, ProjectRole> members(Object... handlesAndRoles) {
        var members = new LinkedHashMap<String, ProjectRole>();
        for (int i = 0; i < handlesAndRoles.length; i += 2) {
            members.put((String) handlesAndRoles[i], (ProjectRole) handlesAndRoles[i + 1]);
        }
        return Collections.unmodifiableMap(members);
    }
}
