#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <ctype.h>
#include <limits.h>

typedef struct {
    const char *name;
    int max_number;
    int max_attempts;
} Difficulty;

static const Difficulty DIFFICULTIES[] = {
    {"Easy",   50,  10},
    {"Medium", 100,  7},
    {"Hard",   500,  9}
};

static const int NUM_DIFFICULTIES = (int)(sizeof(DIFFICULTIES) / sizeof(DIFFICULTIES[0]));

/* Reads a single line from stdin and parses an integer safely.
 * Returns 1 on success, 0 on invalid input, -1 on EOF. */
static int read_int(int *out) {
    char buf[128];
    if (fgets(buf, sizeof(buf), stdin) == NULL) {
        return -1;
    }

    char *end = NULL;
    long val = strtol(buf, &end, 10);

    if (end == buf) {
        return 0;
    }
    while (*end != '\0' && isspace((unsigned char)*end)) {
        end++;
    }
    if (*end != '\0') {
        return 0;
    }
    if (val < INT_MIN || val > INT_MAX) {
        return 0;
    }

    *out = (int)val;
    return 1;
}

/* Prompts the user for a yes/no response.
 * Returns 1 for yes, 0 for no, -1 on EOF. */
static int read_yes_no(const char *prompt) {
    char buf[64];
    while (1) {
        printf("%s", prompt);
        fflush(stdout);
        if (fgets(buf, sizeof(buf), stdin) == NULL) {
            return -1;
        }
        for (int i = 0; buf[i] != '\0'; i++) {
            if (!isspace((unsigned char)buf[i])) {
                char ch = (char)tolower((unsigned char)buf[i]);
                if (ch == 'y') return 1;
                if (ch == 'n') return 0;
                break;
            }
        }
        printf("Please enter 'y' or 'n'.\n");
    }
}

static int choose_difficulty(void) {
    printf("\nChoose a difficulty level:\n");
    for (int i = 0; i < NUM_DIFFICULTIES; i++) {
        printf("  %d. %-6s (1-%d, %d attempts)\n",
               i + 1,
               DIFFICULTIES[i].name,
               DIFFICULTIES[i].max_number,
               DIFFICULTIES[i].max_attempts);
    }

    int choice = 0;
    while (1) {
        printf("Enter choice (1-%d): ", NUM_DIFFICULTIES);
        fflush(stdout);
        int status = read_int(&choice);
        if (status == -1) {
            return -1;
        }
        if (status == 1 && choice >= 1 && choice <= NUM_DIFFICULTIES) {
            return choice - 1;
        }
        printf("Invalid choice. Please enter a number between 1 and %d.\n",
               NUM_DIFFICULTIES);
    }
}

/* Plays one round. Returns attempts used on win, 0 on loss, -1 on EOF. */
static int play_round(const Difficulty *diff) {
    int secret = (rand() % diff->max_number) + 1;
    int attempts = 0;
    int guess = 0;

    printf("\n[%s Mode] I'm thinking of a number between 1 and %d.\n",
           diff->name, diff->max_number);
    printf("You have %d attempts to guess it!\n\n", diff->max_attempts);

    while (attempts < diff->max_attempts) {
        int remaining = diff->max_attempts - attempts;
        printf("Attempt %d/%d (%d left) - Enter your guess: ",
               attempts + 1, diff->max_attempts, remaining);
        fflush(stdout);

        int status = read_int(&guess);
        if (status == -1) {
            return -1;
        }
        if (status == 0) {
            printf("Invalid input. Please enter a whole number.\n");
            continue;
        }
        if (guess < 1 || guess > diff->max_number) {
            printf("Out of range! Please guess between 1 and %d.\n",
                   diff->max_number);
            continue;
        }

        attempts++;

        if (guess == secret) {
            printf("\nCorrect! You guessed %d in %d %s!\n",
                   secret, attempts, attempts == 1 ? "attempt" : "attempts");
            return attempts;
        }

        int distance = abs(secret - guess);
        const char *direction = (guess < secret) ? "Too low!" : "Too high!";
        if (distance <= 5) {
            printf("%s Very close!\n", direction);
        } else if (distance <= 15) {
            printf("%s Getting warm.\n", direction);
        } else {
            printf("%s\n", direction);
        }
    }

    printf("\nOut of attempts! The secret number was %d.\n", secret);
    return 0;
}

int main(void) {
    srand((unsigned int)time(NULL));

    printf("====================================\n");
    printf("     Welcome to Number Guessing!    \n");
    printf("====================================\n");

    int best_score = 0;
    int wins = 0;
    int rounds = 0;

    while (1) {
        int diff_idx = choose_difficulty();
        if (diff_idx == -1) {
            break;
        }

        rounds++;
        int result = play_round(&DIFFICULTIES[diff_idx]);
        if (result == -1) {
            break;
        }

        if (result > 0) {
            wins++;
            if (best_score == 0 || result < best_score) {
                best_score = result;
                printf("New best score: %d %s!\n",
                       best_score, best_score == 1 ? "attempt" : "attempts");
            }
        }

        int again = read_yes_no("\nPlay again? (y/n): ");
        if (again != 1) {
            break;
        }
    }

    printf("\nThanks for playing!\n");
    if (rounds > 0) {
        printf("Summary: %d/%d rounds won", wins, rounds);
        if (best_score > 0) {
            printf(" | Best score: %d %s",
                   best_score, best_score == 1 ? "attempt" : "attempts");
        }
        printf("\n");
    }

    return 0;
}