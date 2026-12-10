package lt.vu.tracker.dto.request;

import jakarta.validation.constraints.*;

import java.time.LocalDate;

public record RegisterRequest(
        @NotBlank String firstName,
        @NotBlank String lastName,
        @NotNull LocalDate dateOfBirth,
        @NotBlank @Email String email,
        @NotBlank @Size(min = 8, max = 72) String password) {}